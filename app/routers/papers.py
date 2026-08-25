"""
Per-question answer upload.

FAST-PATH SCOPE CUT: rather than uploading one full scanned page per
student and running computer-vision segmentation to find each question's
answer within it (a genuinely hard, separate ML problem), instructors
upload one pre-cropped image per question directly. Files are named
"{student_id}_q{question_number}.<ext>", e.g. "2021045_q1.jpg" -- that
naming convention is how we know which student and which question each
image belongs to, without a separate form field to keep in sync.

This still exercises the real OCR + grading pipeline end to end. Auto-
segmentation from a full page is a reasonable thing to add later; it's
a separate, isolable piece of work from "does OCR + grading work,"
which is what actually needed proving first.
"""
import os
import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.dependencies import require_role, get_current_user
from app.models import AnswerSegment, Question, StudentPaper, User, UserRole
from app.schemas import PaperOut, SegmentOut
from app.routers.exams import get_accessible_exam

router = APIRouter(prefix="/exams/{exam_id}/papers", tags=["papers"])

FILENAME_PATTERN = re.compile(r"^(?P<student_id>.+)_q(?P<question_number>\d+)$")


def _save_crop(exam_id: int, file: UploadFile) -> str:
    exam_dir = os.path.join(settings.upload_dir, str(exam_id))
    os.makedirs(exam_dir, exist_ok=True)

    ext = os.path.splitext(file.filename or "")[1] or ".jpg"
    dest_path = os.path.join(exam_dir, f"{uuid.uuid4().hex}{ext}")

    with open(dest_path, "wb") as out:
        out.write(file.file.read())

    return dest_path


def _get_or_create_paper(db: Session, exam_id: int, student_identifier: str) -> StudentPaper:
    paper = (
        db.query(StudentPaper)
        .filter_by(exam_id=exam_id, student_identifier=student_identifier)
        .first()
    )
    if paper is None:
        paper = StudentPaper(exam_id=exam_id, student_identifier=student_identifier)
        db.add(paper)
        db.flush()  # assigns paper.id without a full commit, so segments can reference it
    return paper


@router.post("", response_model=list[SegmentOut], status_code=status.HTTP_201_CREATED)
def upload_answer_crops(
    exam_id: int,
    files: list[UploadFile],
    db: Session = Depends(get_db),
    user: User = Depends(require_role(UserRole.INSTRUCTOR)),
):
    exam = get_accessible_exam(exam_id, db, user)

    if not files:
        raise HTTPException(status_code=400, detail="No files provided")

    questions_by_number = {q.number: q for q in exam.questions}

    created: list[AnswerSegment] = []
    for file in files:
        stem = os.path.splitext(file.filename or "")[0]
        match = FILENAME_PATTERN.match(stem)
        if match is None:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"'{file.filename}' doesn't match the required "
                    "'{student_id}_q{question_number}.ext' naming pattern, "
                    "e.g. '2021045_q1.jpg'"
                ),
            )

        student_identifier = match.group("student_id")
        question_number = int(match.group("question_number"))
        question = questions_by_number.get(question_number)
        if question is None:
            raise HTTPException(
                status_code=400,
                detail=f"Exam has no question numbered {question_number} (from '{file.filename}')",
            )

        paper = _get_or_create_paper(db, exam.id, student_identifier)
        crop_path = _save_crop(exam.id, file)

        segment = AnswerSegment(paper_id=paper.id, question_id=question.id, crop_image_path=crop_path)
        db.add(segment)
        created.append(segment)

    db.commit()
    for segment in created:
        db.refresh(segment)

    return created


@router.get("", response_model=list[PaperOut])
def list_papers(
    exam_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    exam = get_accessible_exam(exam_id, db, user)
    return db.query(StudentPaper).filter(StudentPaper.exam_id == exam.id).all()
