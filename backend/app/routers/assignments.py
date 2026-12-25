from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session

from app.access import get_own_group, get_ready_text, my_group_ids
from app.deps import CurrentUser, DbSession, require_role
from app.models import Analysis, Assignment, Lesson, StudyGroup, Submission, Text, User
from app.schemas import (
    AssignmentBrief,
    AssignmentDetails,
    AssignmentIn,
    ReviewIn,
    StudentWork,
    SubmissionIn,
    SubmissionOut,
)

router = APIRouter(tags=["assignments"])
Teacher = Annotated[User, Depends(require_role("teacher"))]
Student = Annotated[User, Depends(require_role("student"))]


def _get(db: Session, user: User, assignment_id: int, own: bool = False) -> tuple[Assignment, StudyGroup]:
    """own=True: только задание в группе, которую ведёт пользователь."""
    where = StudyGroup.teacher_id == user.id if own else StudyGroup.id.in_(my_group_ids(user))
    row = db.execute(
        select(Assignment, StudyGroup)
        .join(StudyGroup, StudyGroup.id == Assignment.group_id)
        .where(Assignment.id == assignment_id, where)
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "not_found")
    return row[0], row[1]


def _my_submission(db: Session, user: User, assignment_id: int, lock: bool = False) -> Submission | None:
    query = select(Submission).where(Submission.assignment_id == assignment_id, Submission.student_id == user.id)
    return db.scalar(query.with_for_update() if lock else query)


@router.get("/assignments", response_model=list[AssignmentBrief])
def list_assignments(user: CurrentUser, db: DbSession) -> object:
    mine = Submission.student_id == user.id
    waiting = and_(StudyGroup.teacher_id == user.id, Submission.status == "submitted")
    return db.execute(
        select(
            Assignment.id,
            Assignment.title,
            Assignment.group_id,
            StudyGroup.name.label("group_name"),
            Assignment.due_at,
            func.max(case((mine, Submission.status))).label("my_status"),
            func.count(case((waiting, 1))).label("waiting"),
        )
        .join(StudyGroup, StudyGroup.id == Assignment.group_id)
        .outerjoin(Submission, Submission.assignment_id == Assignment.id)
        .where(StudyGroup.id.in_(my_group_ids(user)))
        .group_by(Assignment.id, StudyGroup.name)
        .order_by(Assignment.id.desc())
    ).all()


@router.post("/groups/{group_id}/assignments", status_code=201)
def create_assignment(group_id: int, data: AssignmentIn, teacher: Teacher, db: DbSession) -> dict[str, int]:
    group = get_own_group(db, teacher, group_id)
    if data.text_id is not None:
        text = get_ready_text(db, teacher, data.text_id)
        if text.visibility != "public" and not (text.visibility == "group" and text.group_id == group.id):
            raise HTTPException(422, "text_not_shared")
    if data.lesson_id is not None:
        lesson = db.get(Lesson, data.lesson_id)
        if lesson is None or not lesson.is_published:
            raise HTTPException(422, "lesson_not_published")
    assignment = Assignment(group_id=group.id, created_by=teacher.id, **data.model_dump())
    db.add(assignment)
    db.commit()
    return {"id": assignment.id}


@router.get("/assignments/{assignment_id}")
def assignment_details(assignment_id: int, user: CurrentUser, db: DbSession) -> AssignmentDetails:
    assignment, group = _get(db, user, assignment_id)
    submission = _my_submission(db, user, assignment.id)
    lesson = db.get(Lesson, assignment.lesson_id) if assignment.lesson_id else None
    text = db.get(Text, assignment.text_id) if assignment.text_id else None
    return AssignmentDetails(
        id=assignment.id,
        title=assignment.title,
        instructions=assignment.instructions,
        group_name=group.name,
        lesson_id=lesson.id if lesson else None,
        lesson_title=lesson.title if lesson else None,
        text_id=text.id if text else None,
        text_title=text.title if text else None,
        due_at=assignment.due_at,
        is_teacher=group.teacher_id == user.id,
        submission=SubmissionOut.model_validate(submission) if submission else None,
    )


@router.delete("/assignments/{assignment_id}", status_code=204)
def delete_assignment(assignment_id: int, teacher: Teacher, db: DbSession) -> None:
    assignment, _ = _get(db, teacher, assignment_id, own=True)
    sent = select(Submission.id).where(Submission.assignment_id == assignment.id, Submission.status != "draft")
    if db.scalar(sent.limit(1)):
        raise HTTPException(409, "assignment_has_works")
    db.delete(assignment)
    db.commit()


@router.put("/assignments/{assignment_id}/submission")
def save_submission(assignment_id: int, data: SubmissionIn, student: Student, db: DbSession) -> SubmissionOut:
    assignment, _ = _get(db, student, assignment_id)
    submission = _my_submission(db, student, assignment.id, lock=True)
    if submission is None:
        submission = Submission(assignment_id=assignment.id, student_id=student.id, status="draft")
        db.add(submission)
    elif submission.status == "reviewed":
        raise HTTPException(409, "already_reviewed")
    elif submission.status == "submitted" and not data.submit:
        raise HTTPException(409, "already_submitted")
    if data.analysis_id is not None:
        analysis = db.get(Analysis, data.analysis_id)
        if analysis is None or analysis.user_id != student.id:
            raise HTTPException(422, "analysis_not_found")
    if data.submit and not data.answer and data.analysis_id is None:
        raise HTTPException(422, "empty_answer")
    submission.answer = data.answer or None
    submission.analysis_id = data.analysis_id
    if data.submit:
        submission.status = "submitted"
        submission.submitted_at = datetime.now(UTC).replace(tzinfo=None, microsecond=0)
    db.commit()
    return SubmissionOut.model_validate(submission)


@router.get("/assignments/{assignment_id}/submissions")
def list_submissions(assignment_id: int, teacher: Teacher, db: DbSession) -> list[StudentWork]:
    assignment, _ = _get(db, teacher, assignment_id, own=True)
    rows = db.execute(
        select(Submission, User.full_name)
        .join(User, User.id == Submission.student_id)
        .where(Submission.assignment_id == assignment.id, Submission.status != "draft")
        .order_by(Submission.status, Submission.submitted_at)
    ).all()
    return [
        StudentWork(**SubmissionOut.model_validate(work).model_dump(exclude={"submitted_at"}),
                    submitted_at=work.submitted_at, student_name=name)
        for work, name in rows
    ]


@router.post("/submissions/{submission_id}/review", status_code=204)
def review(submission_id: int, data: ReviewIn, teacher: Teacher, db: DbSession) -> None:
    submission = db.scalar(
        select(Submission)
        .join(Assignment, Assignment.id == Submission.assignment_id)
        .join(StudyGroup, StudyGroup.id == Assignment.group_id)
        .where(
            Submission.id == submission_id,
            StudyGroup.teacher_id == teacher.id,
            or_(Submission.status == "submitted", Submission.status == "reviewed"),
        )
        .with_for_update(of=Submission)
    )
    if submission is None:
        raise HTTPException(404, "not_found")
    submission.score = data.score
    submission.teacher_comment = data.comment or None
    submission.status = "reviewed"
    db.commit()
