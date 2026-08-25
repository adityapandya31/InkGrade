"""
Unit tests for validation.py -- deliberately importable and runnable
with no API key, no network, and no mocking, because validate_grade and
route_after_validation are pure functions of their input.

Run with:
    python -m unittest tests/test_validation.py -v
or, if pytest is installed:
    pytest tests/
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from validation import validate_grade, route_after_validation, MAX_RETRIES


def make_state(parsed_grade=None, max_points=10.0, retry_count=0):
    return {
        "rubric_criteria": "irrelevant for these tests",
        "max_points": max_points,
        "student_answer": "irrelevant for these tests",
        "validation_error": None,
        "parsed_grade": parsed_grade,
        "retry_count": retry_count,
    }


VALID_GRADE = {
    "criteria_breakdown": [
        {"criterion": "States F=ma", "points_awarded": 5, "points_possible": 5, "reasoning": "..."},
        {"criterion": "Correct substitution", "points_awarded": 3, "points_possible": 3, "reasoning": "..."},
    ],
    "total_points": 8,
    "justification": "The student correctly stated and applied the formula.",
}


class TestValidateGrade(unittest.TestCase):
    def test_accepts_a_well_formed_grade(self):
        state = make_state(parsed_grade=VALID_GRADE)
        result = validate_grade(state)
        self.assertIsNone(result["validation_error"])
        self.assertEqual(result["retry_count"], 0)

    def test_rejects_missing_grade(self):
        state = make_state(parsed_grade=None)
        result = validate_grade(state)
        self.assertIn("Missing or unparseable", result["validation_error"])
        self.assertEqual(result["retry_count"], 1)

    def test_rejects_missing_justification(self):
        grade = {**VALID_GRADE, "justification": "  "}
        result = validate_grade(make_state(parsed_grade=grade))
        self.assertIn("justification", result["validation_error"])

    def test_rejects_empty_criteria_breakdown(self):
        grade = {**VALID_GRADE, "criteria_breakdown": []}
        result = validate_grade(make_state(parsed_grade=grade))
        self.assertIn("criteria_breakdown", result["validation_error"])

    def test_rejects_total_that_does_not_match_sum(self):
        grade = {**VALID_GRADE, "total_points": 999}
        result = validate_grade(make_state(parsed_grade=grade))
        self.assertIn("doesn't match the sum", result["validation_error"])

    def test_rejects_total_exceeding_max_points(self):
        # 8 awarded, but max_points for the question is only 5.
        result = validate_grade(make_state(parsed_grade=VALID_GRADE, max_points=5.0))
        self.assertIn("exceeds max_points", result["validation_error"])

    def test_rejects_negative_points_on_a_criterion(self):
        grade = {
            "criteria_breakdown": [
                {"criterion": "x", "points_awarded": -1, "points_possible": 5, "reasoning": "..."},
            ],
            "total_points": -1,
            "justification": "non-empty",
        }
        result = validate_grade(make_state(parsed_grade=grade))
        self.assertIn("negative points", result["validation_error"])

    def test_increments_retry_count_only_on_failure(self):
        valid = validate_grade(make_state(parsed_grade=VALID_GRADE, retry_count=1))
        self.assertEqual(valid["retry_count"], 1)  # unchanged

        invalid = validate_grade(make_state(parsed_grade=None, retry_count=1))
        self.assertEqual(invalid["retry_count"], 2)  # incremented


class TestRouteAfterValidation(unittest.TestCase):
    def test_routes_to_done_when_valid(self):
        state = make_state(parsed_grade=VALID_GRADE)
        state["validation_error"] = None
        self.assertEqual(route_after_validation(state), "done")

    def test_routes_to_retry_when_invalid_and_retries_remain(self):
        state = make_state(retry_count=0)
        state["validation_error"] = "some error"
        self.assertEqual(route_after_validation(state), "retry")

    def test_routes_to_give_up_when_retries_exhausted(self):
        state = make_state(retry_count=MAX_RETRIES)
        state["validation_error"] = "still failing"
        self.assertEqual(route_after_validation(state), "give_up")


if __name__ == "__main__":
    unittest.main()
