"""
Exam creation, listing, and TA assignment.

RBAC scoping happens in two layers:
  1. `require_role(...)` gates *which endpoints* a role can call at all.
  2. Query-level filtering (see `list_exams` and `get_exam`) gates *which
     rows* a given user can see -- an instructor only sees exams they
     created; a TA only sees exams they've been assigned to.

Both layers matter: role alone would let any instructor read any other
instructor's exam.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.dependencies import require_role, get_current_user
from app.models import Exam, Question, ExamAssignment, User, UserRole
from app.schemas import ExamCreate, ExamOut, TAAssignmentCreate

router = APIRouter(prefix="/exams", tags=["exams"])


def get_accessible_exam(exam_id: int, db: Session, user: User) -> Exam:
    """Fetch an exam only if the current user is allowed to see it, else 404.

    404 rather than 403 here is deliberate: we don't want to confirm to a
    TA that an exam ID exists at all if they're not assigned to it.
    """
    exam = db.get(Exam, exam_id)
    if exam is None:
        raise HTTPException(status_code=404, detail="Exam not found")

    if user.role == UserRole.INSTRUCTOR:
        allowed = exam.instructor_id == user.id
    else:  # TA
        allowed = db.query(ExamAssignment).filter_by(exam_id=exam_id, ta_id=user.id).first() is not None

    if not allowed:
        raise HTTPException(status_code=404, detail="Exam not found")

    return exam


@router.post("", response_model=ExamOut, status_code=status.HTTP_201_CREATED)
def create_exam(
    payload: ExamCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_role(UserRole.INSTRUCTOR)),
):
    exam = Exam(title=payload.title, instructor_id=user.id)
    exam.questions = [
        Question(
            number=q.number,
            max_points=q.max_points,
            rubric_criteria=q.rubric_criteria,
        )
        for q in payload.questions
    ]
    db.add(exam)
    db.commit()
    db.refresh(exam)
    return exam


@router.get("", response_model=list[ExamOut])
def list_exams(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    query = db.query(Exam).options(selectinload(Exam.questions))

    if user.role == UserRole.INSTRUCTOR:
        query = query.filter(Exam.instructor_id == user.id)
    else:  # TA: only exams they've been assigned to
        query = query.join(ExamAssignment).filter(ExamAssignment.ta_id == user.id)

    return query.all()


@router.get("/{exam_id}", response_model=ExamOut)
def get_exam(exam_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return get_accessible_exam(exam_id, db, user)


@router.post("/{exam_id}/assignments", status_code=status.HTTP_201_CREATED)
def assign_ta(
    exam_id: int,
    payload: TAAssignmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_role(UserRole.INSTRUCTOR)),
):
    exam = get_accessible_exam(exam_id, db, user)

    ta = db.query(User).filter(User.email == payload.ta_email, User.role == UserRole.TA).first()
    if ta is None:
        raise HTTPException(status_code=404, detail="No TA found with that email")

    already_assigned = (
        db.query(ExamAssignment).filter_by(exam_id=exam.id, ta_id=ta.id).first()
    )
    if already_assigned:
        raise HTTPException(status_code=400, detail="TA is already assigned to this exam")

    db.add(ExamAssignment(exam_id=exam.id, ta_id=ta.id))
    db.commit()
    return {"detail": f"{ta.name} assigned to '{exam.title}'"}
