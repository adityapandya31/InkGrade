"""
Agentic grading pipeline (LangGraph).

Takes a rubric + a transcribed student answer and produces a score with
a written justification -- this is what eventually turns an
AnswerSegment into an AIGrade in the backend.

Deliberately testable WITHOUT the OCR stage: this takes plain text in,
not images, so it can be built and validated on synthetic answers
before OCR transcription quality is even known (see ocr_prototype/).

Graph shape:

    grade_answer -> validate_grade --(invalid, retries left)--> grade_answer
                                    --(valid, or out of retries)--> END

The validate_grade step is what makes this "agentic" rather than a
single LLM call: if the model awards more points than a criterion
allows, or the numbers don't add up, or the justification is missing,
the graph retries with that specific error fed back into the prompt --
instead of a broken score silently reaching the TA review dashboard.

Setup (free -- Google Gemini API, no billing/credit card required):
    pip install -r requirements.txt
    Get a free key at https://aistudio.google.com/app/apikey (sign in
    with a Google account, no card needed)
    export GOOGLE_API_KEY=...

Usage:
    python agent.py                                  # runs the built-in demo
    python agent.py --rubric rubric.txt --answer answer.txt --max-points 10
"""
import argparse
import json
import os

from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.graph import StateGraph, END

from validation import GradingState, validate_grade, route_after_validation

MODEL_NAME = os.environ.get("GRADING_MODEL_NAME", "gemini-3.5-flash-lite")

SYSTEM_PROMPT = """You are grading a single student's answer to one exam question \
against a rubric. Be strict but fair: award partial credit only for \
criteria the answer actually satisfies, and explain your reasoning \
concretely by referencing what the student wrote.

Respond with ONLY a JSON object, no other text, in exactly this shape:
{
  "criteria_breakdown": [
    {"criterion": "<short restatement of the criterion>", "points_awarded": <number>, "points_possible": <number>, "reasoning": "<one sentence>"}
  ],
  "total_points": <number>,
  "justification": "<2-3 sentence overall summary a TA can read at a glance>"
}"""


def _build_user_prompt(state: GradingState) -> str:
    prompt = (
        f"Rubric (worth {state['max_points']} points total):\n{state['rubric_criteria']}\n\n"
        f"Student's answer:\n{state['student_answer']}"
    )
    if state.get("validation_error"):
        prompt += (
            f"\n\nYour previous response was invalid: {state['validation_error']}\n"
            "Fix this and respond again with only the corrected JSON object."
        )
    return prompt


def _extract_json(text: str) -> str:
    """Gemini sometimes wraps JSON responses in a ```json ... ``` code
    fence even when explicitly told not to. Strip that before parsing
    rather than let it burn a retry -- the free tier's rate limit
    (Gemini Flash: ~15 requests/minute) makes every avoidable retry more
    costly here than it would be against a paid, higher-limit API."""
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.startswith("json"):
            text = text[4:]
    return text.strip()


def grade_answer(state: GradingState) -> GradingState:
    """Calls the LLM to produce a rubric-scored grade with justification."""
    llm = ChatGoogleGenerativeAI(model=MODEL_NAME, temperature=0)
    response = llm.invoke(
        [
            SystemMessage(content=SYSTEM_PROMPT),
            HumanMessage(content=_build_user_prompt(state)),
        ]
    )

    try:
        parsed = json.loads(_extract_json(response.content))
    except json.JSONDecodeError:
        return {**state, "parsed_grade": None, "validation_error": "Response was not valid JSON."}

    return {**state, "parsed_grade": parsed, "validation_error": None}


def build_graph():
    graph = StateGraph(GradingState)
    graph.add_node("grade_answer", grade_answer)
    graph.add_node("validate_grade", validate_grade)

    graph.set_entry_point("grade_answer")
    graph.add_edge("grade_answer", "validate_grade")
    graph.add_conditional_edges(
        "validate_grade",
        route_after_validation,
        {"retry": "grade_answer", "done": END, "give_up": END},
    )
    return graph.compile()


def grade(rubric_criteria: str, max_points: float, student_answer: str) -> dict:
    """Public entry point. This is what the backend calls once this
    pipeline is wired into the AnswerSegment -> AIGrade flow -- pass in
    one question's rubric + one student's transcribed answer, get back
    either a validated grade or a manual-review flag."""
    app = build_graph()
    initial_state: GradingState = {
        "rubric_criteria": rubric_criteria,
        "max_points": max_points,
        "student_answer": student_answer,
        "validation_error": None,
        "parsed_grade": None,
        "retry_count": 0,
    }
    final_state = app.invoke(initial_state)

    if final_state["validation_error"] is not None:
        # Out of retries and still invalid -- flag for a human instead of
        # writing a bad score. In the real pipeline this becomes an
        # AnswerSegment left ungraded with a "needs manual grading" flag,
        # surfaced at the top of the TA review queue.
        return {
            "status": "needs_manual_review",
            "reason": final_state["validation_error"],
            "raw_attempt": final_state["parsed_grade"],
        }

    return {"status": "graded", **final_state["parsed_grade"]}


DEMO_RUBRIC = (
    "5 pts: correctly states Newton's second law (F = ma). "
    "3 pts: correctly substitutes the given values. "
    "2 pts: arrives at the correct final numeric answer with units."
)
DEMO_ANSWER = (
    "F = m * a. Given m = 4kg and a = 2.5 m/s^2, so F = 4 * 2.5 = 10. "
    "The force is 10 Newtons."
)


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--rubric", type=argparse.FileType("r"), help="Path to a rubric text file")
    parser.add_argument("--answer", type=argparse.FileType("r"), help="Path to a student answer text file")
    parser.add_argument("--max-points", type=float, default=10.0)
    args = parser.parse_args()

    rubric_criteria = args.rubric.read() if args.rubric else DEMO_RUBRIC
    student_answer = args.answer.read() if args.answer else DEMO_ANSWER

    result = grade(rubric_criteria, args.max_points, student_answer)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
