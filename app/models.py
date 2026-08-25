"""
ORM models.

This mirrors the pipeline in the project spec:

    Exam -> Question           (instructor defines the rubric)
    Exam -> StudentPaper       (bulk-uploaded scans)
    StudentPaper + Question -> AnswerSegment   (one row per question, per
                                                 student, once OCR runs)
    AnswerSegment -> AIGrade   (the agentic grading pipeline's output)
    AIGrade -> TAReview        (a human approving or overriding the AI)

Splitting "AI grade" from "TA review" as two tables (rather than one
mutable row) keeps a clean audit trail: you can always see what the
model proposed versus what a human decided, which matters both for
trust in the system and for evaluating model accuracy later.

`ExamAssignment` is a join table used purely for RBAC scoping -- it's
how we know which TAs are allowed to see which exams.
"""
import enum
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import ForeignKey, String, Text, Boolean, Float, Enum as SAEnum, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UserRole(str, enum.Enum):
    INSTRUCTOR = "instructor"
    TA = "ta"


class ExamStatus(str, enum.Enum):
    DRAFT = "draft"
    ACTIVE = "active"
    CLOSED = "closed"


class PaperStatus(str, enum.Enum):
    UPLOADED = "uploaded"       # file stored, not processed yet
    PROCESSING = "processing"   # OCR / grading pipeline running
    GRADED = "graded"           # AI grades ready, awaiting TA review
    REVIEWED = "reviewed"       # all segments reviewed by a TA


class ReviewAction(str, enum.Enum):
    APPROVED = "approved"
    OVERRIDDEN = "overridden"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255))
    role: Mapped[UserRole] = mapped_column(SAEnum(UserRole))
    created_at: Mapped[datetime] = mapped_column(default=_utcnow)

    exams: Mapped[list["Exam"]] = relationship(back_populates="instructor")
    ta_assignments: Mapped[list["ExamAssignment"]] = relationship(back_populates="ta")


class Exam(Base):
    __tablename__ = "exams"

    id: Mapped[int] = mapped_column(primary_key=True)
    instructor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(255))
    status: Mapped[ExamStatus] = mapped_column(SAEnum(ExamStatus), default=ExamStatus.DRAFT)
    created_at: Mapped[datetime] = mapped_column(default=_utcnow)

    instructor: Mapped["User"] = relationship(back_populates="exams")
    questions: Mapped[list["Question"]] = relationship(
        back_populates="exam", cascade="all, delete-orphan"
    )
    papers: Mapped[list["StudentPaper"]] = relationship(
        back_populates="exam", cascade="all, delete-orphan"
    )
    assignments: Mapped[list["ExamAssignment"]] = relationship(
        back_populates="exam", cascade="all, delete-orphan"
    )


class Question(Base):
    __tablename__ = "questions"

    id: Mapped[int] = mapped_column(primary_key=True)
    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id"))
    number: Mapped[int]
    max_points: Mapped[float] = mapped_column(Float)
    # Free-text rubric criteria for this question (e.g. "2 pts for correct
    # formula, 1 pt for correct substitution, 1 pt for final answer").
    # Stored as text rather than a rigid schema so instructors can phrase
    # rubrics naturally -- the grading agent is what has to parse this.
    rubric_criteria: Mapped[str] = mapped_column(Text)

    exam: Mapped["Exam"] = relationship(back_populates="questions")
    answer_segments: Mapped[list["AnswerSegment"]] = relationship(back_populates="question")


class ExamAssignment(Base):
    """Which TAs are allowed to review which exams. RBAC scoping lives here."""

    __tablename__ = "exam_assignments"
    __table_args__ = (UniqueConstraint("exam_id", "ta_id", name="uq_exam_ta"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id"))
    ta_id: Mapped[int] = mapped_column(ForeignKey("users.id"))

    exam: Mapped["Exam"] = relationship(back_populates="assignments")
    ta: Mapped["User"] = relationship(back_populates="ta_assignments")


class StudentPaper(Base):
    __tablename__ = "student_papers"

    id: Mapped[int] = mapped_column(primary_key=True)
    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id"))
    # Roll number / student ID as written on the scan -- not a User FK,
    # since students aren't authenticated users of this system.
    student_identifier: Mapped[str] = mapped_column(String(255))
    # Nullable: the fast-path upload flow creates a StudentPaper as a
    # grouping record and attaches per-question crops directly to
    # AnswerSegment.crop_image_path, without ever storing one full-page
    # scan. Left in place in case full-page scans + real segmentation
    # get added later.
    scan_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    status: Mapped[PaperStatus] = mapped_column(SAEnum(PaperStatus), default=PaperStatus.UPLOADED)
    created_at: Mapped[datetime] = mapped_column(default=_utcnow)

    exam: Mapped["Exam"] = relationship(back_populates="papers")
    answer_segments: Mapped[list["AnswerSegment"]] = relationship(
        back_populates="paper", cascade="all, delete-orphan"
    )


class AnswerSegment(Base):
    """One student's answer to one question, as a pre-cropped image
    uploaded directly (see app/routers/papers.py) -- populated by the OCR
    stage once processing runs (app/services/ocr_service.py)."""

    __tablename__ = "answer_segments"

    id: Mapped[int] = mapped_column(primary_key=True)
    paper_id: Mapped[int] = mapped_column(ForeignKey("student_papers.id"))
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"))
    crop_image_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    transcribed_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    ocr_confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    paper: Mapped["StudentPaper"] = relationship(back_populates="answer_segments")
    question: Mapped["Question"] = relationship(back_populates="answer_segments")
    ai_grade: Mapped[Optional["AIGrade"]] = relationship(
        back_populates="segment", uselist=False, cascade="all, delete-orphan"
    )


class AIGrade(Base):
    """Output of the agentic grading pipeline (app/services/grading_service.py).
    Kept separate from TAReview so the model's original proposal is never
    overwritten."""

    __tablename__ = "ai_grades"

    id: Mapped[int] = mapped_column(primary_key=True)
    segment_id: Mapped[int] = mapped_column(ForeignKey("answer_segments.id"), unique=True)
    awarded_points: Mapped[float] = mapped_column(Float)
    justification: Mapped[str] = mapped_column(Text)
    plagiarism_flag: Mapped[bool] = mapped_column(Boolean, default=False)
    # Answers whose embeddings clustered together get the same group id,
    # so the review UI can show "3 other papers matched this answer".
    similarity_group_id: Mapped[Optional[int]] = mapped_column(nullable=True)

    segment: Mapped["AnswerSegment"] = relationship(back_populates="ai_grade")
    review: Mapped[Optional["TAReview"]] = relationship(
        back_populates="ai_grade", uselist=False, cascade="all, delete-orphan"
    )


class TAReview(Base):
    """A human decision on top of an AIGrade: approve as-is, or override."""

    __tablename__ = "ta_reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    ai_grade_id: Mapped[int] = mapped_column(ForeignKey("ai_grades.id"), unique=True)
    ta_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    final_points: Mapped[float] = mapped_column(Float)
    action: Mapped[ReviewAction] = mapped_column(SAEnum(ReviewAction))
    # Optional free-text note from the TA explaining an approval or
    # override -- e.g. why a score was changed. Added for the frontend's
    # review workflow; nullable so existing rows (and callers that don't
    # send one) are unaffected.
    comment: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime] = mapped_column(default=_utcnow)

    ai_grade: Mapped["AIGrade"] = relationship(back_populates="review")
