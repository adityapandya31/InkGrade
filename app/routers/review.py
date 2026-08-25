"""
The processing trigger and the TA review queue.

FAST-PATH SCOPE CUT: no Celery/Redis. `process_exam` runs OCR +
grading synchronously, in the request/response cycle. For a class
project's data volume (tens of segments, not thousands) this is
simpler to run, simpler to debug, and just as functional -- a task
queue only starts earning its complexity at a scale this project isn't
operating at. If this grows into something with hundreds of students
per exam, swapping this loop for a Celery task is a contained change:
the OCR/grading calls themselves don't need to change, just how they're
invoked.

There's also no separate frontend here. The review queue and submit
endpoints below are meant to be driven from the same /docs Swagger UI
already used for everything else in this project -- a real dashboard
with cropped-image-next-to-grade and keyboard shortcuts is a good next
step, but a separate build from "does the review workflow work."
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_role
from app.models import AIGrade, AnswerSegment, StudentPaper, TAReview, User, UserRole
from app.schemas import AIGradeOut, ProcessExamResult, ResultItem, ReviewQueueItem, ReviewSubmit
from app.routers.exams import get_accessible_exam
from app.services import grading_service, ocr_service

router = APIRouter(prefix="/exams/{exam_id}", tags=["review"])


@router.post("/process", response_model=ProcessExamResult)
def process_exam(
    exam_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Runs OCR (if not already transcribed) then the grading agent on
    every answer segment for this exam that doesn't have an AI grade
    yet. Safe to call more than once -- already-graded segments are
    skipped, so re-running after a fresh batch of uploads only
    processes the new ones."""
    exam = get_accessible_exam(exam_id, db, user)

    segments = (
        db.query(AnswerSegment)
        .join(StudentPaper)
        .filter(StudentPaper.exam_id == exam.id)
        .filter(~AnswerSegment.ai_grade.has())
        .all()
    )

    graded = 0
    needs_review = 0
    errors: list[str] = []

    for segment in segments:
        try:
            if not segment.transcribed_text:
                if not segment.crop_image_path:
                    errors.append(f"segment {segment.id}: no crop_image_path to transcribe")
                    continue
                segment.transcribed_text = ocr_service.transcribe(segment.crop_image_path)
                db.add(segment)

            result = grading_service.grade(
                rubric_criteria=segment.question.rubric_criteria,
                max_points=segment.question.max_points,
                student_answer=segment.transcribed_text,
            )

            if result["status"] == "graded":
                db.add(
                    AIGrade(
                        segment_id=segment.id,
                        awarded_points=result["total_points"],
                        justification=result["justification"],
                    )
                )
                graded += 1
            else:
                needs_review += 1
                errors.append(f"segment {segment.id}: {result.get('reason', 'needs manual review')}")

        except Exception as exc:  # noqa: BLE001 -- one bad segment shouldn't sink the whole batch
            errors.append(f"segment {segment.id}: {exc}")

    db.commit()

    return ProcessExamResult(
        segments_processed=len(segments),
        graded=graded,
        needs_manual_review=needs_review,
        errors=errors,
    )


@router.get("/review", response_model=list[ReviewQueueItem])
def get_review_queue(
    exam_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Everything with an AI grade that a TA hasn't signed off on yet --
    this is what a real dashboard would render as cards. Each item
    carries the crop_image_path so a frontend can show the original
    handwriting next to the AI's grade."""
    exam = get_accessible_exam(exam_id, db, user)

    pending = (
        db.query(AIGrade)
        .join(AnswerSegment, AIGrade.segment_id == AnswerSegment.id)
        .join(StudentPaper, AnswerSegment.paper_id == StudentPaper.id)
        .filter(StudentPaper.exam_id == exam.id)
        .filter(~AIGrade.review.has())
        .all()
    )

    return [
        ReviewQueueItem(
            segment_id=g.segment.id,
            ai_grade_id=g.id,
            student_identifier=g.segment.paper.student_identifier,
            question_number=g.segment.question.number,
            max_points=g.segment.question.max_points,
            rubric_criteria=g.segment.question.rubric_criteria,
            transcribed_text=g.segment.transcribed_text,
            crop_image_path=g.segment.crop_image_path,
            awarded_points=g.awarded_points,
            justification=g.justification,
            plagiarism_flag=g.plagiarism_flag,
        )
        for g in pending
    ]


@router.post("/review/{ai_grade_id}", response_model=AIGradeOut)
def submit_review(
    exam_id: int,
    ai_grade_id: int,
    payload: ReviewSubmit,
    db: Session = Depends(get_db),
    user: User = Depends(require_role(UserRole.TA, UserRole.INSTRUCTOR)),
):
    """A TA (or instructor, standing in for one) approves the AI's grade
    as-is or overrides it with final_points. Either way this writes a
    TAReview row -- the AIGrade itself is never mutated, preserving what
    the model originally proposed."""
    exam = get_accessible_exam(exam_id, db, user)

    ai_grade = (
        db.query(AIGrade)
        .join(AnswerSegment, AIGrade.segment_id == AnswerSegment.id)
        .join(StudentPaper, AnswerSegment.paper_id == StudentPaper.id)
        .filter(AIGrade.id == ai_grade_id, StudentPaper.exam_id == exam.id)
        .first()
    )
    if ai_grade is None:
        raise HTTPException(status_code=404, detail="AI grade not found for this exam")
    if ai_grade.review is not None:
        raise HTTPException(status_code=400, detail="This grade has already been reviewed")

    db.add(
        TAReview(
            ai_grade_id=ai_grade.id,
            ta_id=user.id,
            final_points=payload.final_points,
            action=payload.action,
            comment=payload.comment,
        )
    )
    db.commit()
    db.refresh(ai_grade)
    return ai_grade


@router.get("/results", response_model=list[ResultItem])
def get_results(
    exam_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Already-reviewed segments for this exam -- the completed grade
    history. Added specifically for a frontend Results History page:
    GET /review excludes anything already reviewed by design (it's the
    pending queue), so without this there was no way to read a
    finished grade back out at all once a TA had acted on it."""
    exam = get_accessible_exam(exam_id, db, user)

    reviews = (
        db.query(TAReview)
        .join(AIGrade, TAReview.ai_grade_id == AIGrade.id)
        .join(AnswerSegment, AIGrade.segment_id == AnswerSegment.id)
        .join(StudentPaper, AnswerSegment.paper_id == StudentPaper.id)
        .filter(StudentPaper.exam_id == exam.id)
        .all()
    )

    return [
        ResultItem(
            segment_id=r.ai_grade.segment.id,
            student_identifier=r.ai_grade.segment.paper.student_identifier,
            question_number=r.ai_grade.segment.question.number,
            max_points=r.ai_grade.segment.question.max_points,
            transcribed_text=r.ai_grade.segment.transcribed_text,
            crop_image_path=r.ai_grade.segment.crop_image_path,
            ai_awarded_points=r.ai_grade.awarded_points,
            final_points=r.final_points,
            action=r.action,
            reviewed_at=r.reviewed_at,
            comment=r.comment,
        )
        for r in reviews
    ]
