# Grading agent (LangGraph)

Takes a rubric + a transcribed student answer, returns a validated score
with a written justification. This is the "agentic LLM pipeline" from
the project spec, and the piece that eventually turns an `AnswerSegment`
into an `AIGrade` in the backend.

**Deliberately testable without the OCR stage** — it takes plain text,
so it can be built and validated on synthetic answers before OCR
transcription quality is even known.

## Files

- `validation.py` — pure logic (state shape, score validation, retry
  routing). No LLM calls, no network. Fully unit tested.
- `agent.py` — the LangGraph graph itself: calls the LLM, wires
  `validation.py`'s logic in as graph nodes/edges, exposes `grade(...)`
  as the function the backend will eventually call, and a CLI for
  trying it out standalone.
- `tests/test_validation.py` — 11 unit tests covering the validation
  rules (missing justification, points that don't sum, exceeding
  max_points, negative points, retry-count bookkeeping). Verified
  passing with `python -m unittest`.

## Why split validation.py out from agent.py

`grade_answer` has to call an LLM — you can't unit test it without
either a real API call or a mock, and mocked LLM tests mostly just test
your mock. `validate_grade` and `route_after_validation`, on the other
hand, are pure functions: given a state dict, they always return the
same result. Splitting them out means the rules that actually decide
"is this grade trustworthy" are tested directly and run in CI without
needing an API key at all.

## Setup

Uses the **Google Gemini API free tier** — genuinely free, no credit
card or billing account required, just a Google account.

```bash
cd grading_agent
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

Get a free key at [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
(sign in with a Google account, no card needed), then:

```bash
export GOOGLE_API_KEY=...
```

**A note on the model name:** Gemini model versions get deprecated for
new API keys over time (this project already hit that once — 2.5 Flash
returned a 404 for new users as of Gemini 3's release). The default
model is set via `GRADING_MODEL_NAME` in `agent.py`, currently
`gemini-3.5-flash-lite`. If you hit a 404 mentioning a model name in
the future, check the current list at
[ai.google.dev/gemini-api/docs/models](https://ai.google.dev/gemini-api/docs/models)
and either update that one line or override it without touching code:
`export GRADING_MODEL_NAME=gemini-whatever-is-current`.

One thing worth knowing: Google's free-tier terms allow them to use
free-tier prompts to improve their models (the paid tier doesn't do
this). For real student data you'd want to be mindful of that; for
testing with synthetic rubric/answer text it's a non-issue. Free tier
rate limits are generous for this project (~1,500 requests/day on
Gemini Flash) but not unlimited -- the grading agent's retry loop now
strips markdown code fences before parsing specifically to avoid
burning retries unnecessarily against that limit.

## Running it

```bash
# Built-in physics demo example
python agent.py

# Your own rubric + answer
python agent.py --rubric rubric.txt --answer answer.txt --max-points 10
```

```bash
# Tests -- no API key needed, these are instant
python -m unittest tests.test_validation -v
```

## How the retry loop works

1. `grade_answer` sends the rubric + answer to the model and asks for
   strict JSON output.
2. `validate_grade` checks the response: is it valid JSON, is there a
   justification, does `total_points` actually equal the sum of the
   per-criterion points, does the total stay within `max_points`, are
   any awarded points negative?
3. If something's wrong, the specific error is appended to the prompt
   and the graph loops back to `grade_answer` — up to `MAX_RETRIES`
   times (2, by default).
4. If it's still invalid after retries, the pipeline returns
   `{"status": "needs_manual_review", ...}` instead of a broken score.
   That's a deliberate design choice: a TA reviews every AI grade
   anyway in InkGrade, so failing loud and early here is much better
   than silently writing an inconsistent score to the database.

## What's next

- Wire `grade()` into the backend as a Celery task, called once an
  `AnswerSegment.transcribed_text` is populated by the OCR stage.
- Expand the rubric prompt to handle multi-part questions.
- Add the plagiarism-flagging batch job (separate from this agent — it
  runs per-exam across all submitted answers, not per single answer).
- Add a handful of real (not synthetic) rubric/answer pairs as
  regression tests once you have some — right now the tests only cover
  the validation logic, not "does the LLM actually grade well."
