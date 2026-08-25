"""
Wraps grading_agent/agent.py so the backend can call the same,
already-tested LangGraph grading pipeline without duplicating it. See
the note in ocr_service.py -- same pragmatic sys.path shortcut, same
reasoning.
"""
import sys
from pathlib import Path

_GRADING_DIR = Path(__file__).resolve().parents[2] / "grading_agent"
if str(_GRADING_DIR) not in sys.path:
    sys.path.insert(0, str(_GRADING_DIR))

_grade_fn = None


def grade(rubric_criteria: str, max_points: float, student_answer: str) -> dict:
    """Same signature as grading_agent.agent.grade -- the import of
    agent.py (and therefore langchain/langgraph) is deferred to first
    call, not module load time, for the same reason as ocr_service:
    the backend should start fine without the ML stack installed unless
    this actually gets called."""
    global _grade_fn
    if _grade_fn is None:
        from agent import grade as _agent_grade
        _grade_fn = _agent_grade
    return _grade_fn(rubric_criteria, max_points, student_answer)
