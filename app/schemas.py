"""
Pydantic schemas -- what the API actually accepts and returns.

Keeping these separate from the SQLAlchemy models (app/models.py) is
deliberate: the DB shape and the API's public contract are allowed to
diverge. For example, `UserOut` below never includes `hashed_password`
even though the ORM model has that column -- there's no risk of
accidentally leaking it because it's simply not part of this schema.
"""
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, ConfigDict

from app.models import UserRole, ExamStatus, PaperStatus, ReviewAction


# ---- Auth ----------------------------------------------------------------

class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: UserRole


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    role: UserRole
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


# ---- Exams / questions -----------------------------------------------------

class QuestionCreate(BaseModel):
    number: int
    max_points: float
    rubric_criteria: str


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    number: int
    max_points: float
    rubric_criteria: str


class ExamCreate(BaseModel):
    title: str
    questions: list[QuestionCreate]


class ExamOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    status: ExamStatus
    instructor_id: int
    created_at: datetime
    questions: list[QuestionOut] = []


class TAAssignmentCreate(BaseModel):
    ta_email: EmailStr


# ---- Student papers ---------------------------------------------------------

class PaperOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    exam_id: int
    student_identifier: str
    scan_path: Optional[str]
    status: PaperStatus
    created_at: datetime


# ---- Answer segments / AI grading / TA review -------------------------------

class AIGradeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    awarded_points: float
    justification: str
    plagiarism_flag: bool


class SegmentOut(BaseModel):
    """One student's answer to one question, with whatever the pipeline
    has produced for it so far -- used both right after upload (empty)
    and in the review queue (transcription + AI grade populated)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    paper_id: int
    question_id: int
    crop_image_path: Optional[str]
    transcribed_text: Optional[str]
    ai_grade: Optional[AIGradeOut] = None


class ReviewQueueItem(BaseModel):
    """A single card the TA sees: the question, the AI's grade, and
    enough context (student id, crop path) to display it next to the
    original image."""

    segment_id: int
    ai_grade_id: int
    student_identifier: str
    question_number: int
    max_points: float
    rubric_criteria: str
    transcribed_text: Optional[str]
    crop_image_path: Optional[str]
    awarded_points: float
    justification: str
    plagiarism_flag: bool


class ReviewSubmit(BaseModel):
    final_points: float
    action: ReviewAction
    comment: Optional[str] = None


class ProcessExamResult(BaseModel):
    """Summary returned after running OCR + grading over an exam's
    ungraded segments -- enough to see at a glance what happened without
    digging through logs."""

    segments_processed: int
    graded: int
    needs_manual_review: int
    errors: list[str] = []


class ResultItem(BaseModel):
    """One already-reviewed segment -- the completed grade history for
    an exam. Separate from ReviewQueueItem: GET /review deliberately
    only shows grades still pending a TA decision, so this is the only
    place a finished grade (AI score + the TA's final call) can be read
    back out."""

    segment_id: int
    student_identifier: str
    question_number: int
    max_points: float
    transcribed_text: Optional[str]
    crop_image_path: Optional[str]
    ai_awarded_points: float
    final_points: float
    action: ReviewAction
    reviewed_at: datetime
    comment: Optional[str] = None
