"""
Pure grading-state logic: no LLM calls, no network, no external
dependencies beyond the standard library.

This is split out from agent.py deliberately. `grade_answer` (in
agent.py) has to call an LLM and can't be unit tested without either a
network call or a mock. `validate_grade` and `route_after_validation`
are pure functions of their input -- the exact kind of logic that
should be tested directly, with no mocking required. See tests/.
"""
from typing import Optional, TypedDict

MAX_RETRIES = 2


class GradingState(TypedDict):
    rubric_criteria: str
    max_points: float
    student_answer: str
    validation_error: Optional[str]
    parsed_grade: Optional[dict]
    retry_count: int


def validate_grade(state: GradingState) -> GradingState:
    """Sanity-checks the LLM's own output before it's trusted enough to
    reach the database. A TA reviews every AI grade anyway, but an
    internally-inconsistent score (points that don't sum, negative
    points, a missing justification) shouldn't reach the review
    dashboard in the first place -- that's what this guardrail is for."""
    grade = state.get("parsed_grade")
    error = None

    if grade is None:
        error = "Missing or unparseable grade."
    elif not grade.get("justification", "").strip():
        error = "Missing justification."
    elif not isinstance(grade.get("criteria_breakdown"), list) or not grade["criteria_breakdown"]:
        error = "Missing or empty criteria_breakdown."
    else:
        summed = sum(c.get("points_awarded", 0) for c in grade["criteria_breakdown"])
        total = grade.get("total_points")
        if total is None or abs(summed - total) > 0.01:
            error = f"total_points ({total}) doesn't match the sum of criteria ({summed})."
        elif total > state["max_points"] + 0.01:
            error = f"total_points ({total}) exceeds max_points ({state['max_points']})."
        elif any(c.get("points_awarded", 0) < 0 for c in grade["criteria_breakdown"]):
            error = "A criterion was awarded negative points."

    retry_count = state["retry_count"] + (1 if error else 0)
    return {**state, "validation_error": error, "retry_count": retry_count}


def route_after_validation(state: GradingState) -> str:
    if state["validation_error"] is None:
        return "done"
    if state["retry_count"] >= MAX_RETRIES:
        return "give_up"
    return "retry"
