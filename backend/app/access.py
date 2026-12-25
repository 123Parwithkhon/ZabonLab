"""Кто какие тексты и группы видит."""

from fastapi import HTTPException
from sqlalchemy import ColumnElement, Select, and_, literal, or_, select
from sqlalchemy.orm import Session

from app.models import Analysis, Assignment, GroupMember, StudyGroup, Submission, Text, User


def my_group_ids(user: User) -> Select[tuple[int]]:
    """Группы, где пользователь студент или преподаватель. У кого роль забрали, тот свои группы больше не видит."""
    member = select(GroupMember.group_id).where(GroupMember.student_id == user.id)
    return select(StudyGroup.id).where(or_(_leads(user), StudyGroup.id.in_(member)))


def _leads(user: User) -> ColumnElement[bool]:
    return and_(StudyGroup.teacher_id == user.id, literal(user.role == "teacher"))


def visible_texts(user: User) -> ColumnElement[bool]:
    return or_(
        Text.owner_id == user.id,
        and_(
            Text.status == "ready",
            or_(
                Text.visibility == "public",
                and_(Text.visibility == "group", Text.group_id.in_(my_group_ids(user))),
            ),
        ),
    )


def get_visible_text(db: Session, user: User, text_id: int) -> Text:
    text = db.scalar(select(Text).where(Text.id == text_id, visible_texts(user)))
    if text is None:
        raise HTTPException(404, "not_found")
    return text


def get_ready_text(db: Session, user: User, text_id: int) -> Text:
    text = get_visible_text(db, user, text_id)
    if text.status != "ready":
        raise HTTPException(409, "text_not_ready")
    return text


def get_own_text(db: Session, user: User, text_id: int) -> Text:
    text = get_visible_text(db, user, text_id)
    if text.owner_id != user.id:
        raise HTTPException(403, "forbidden")
    return text


def get_own_group(db: Session, teacher: User, group_id: int) -> StudyGroup:
    group = db.scalar(select(StudyGroup).where(StudyGroup.id == group_id, StudyGroup.teacher_id == teacher.id))
    if group is None:
        raise HTTPException(404, "not_found")
    return group


def visible_analyses(user: User) -> ColumnElement[bool]:
    """Свой результат, а преподавателю ещё и тот, что студент приложил к сданной работе в его группе."""
    sent_to_me = (
        select(Submission.analysis_id)
        .join(Assignment, Assignment.id == Submission.assignment_id)
        .join(StudyGroup, StudyGroup.id == Assignment.group_id)
        .where(
            _leads(user), Submission.status != "draft", Submission.analysis_id.is_not(None)
        )
    )
    return or_(Analysis.user_id == user.id, Analysis.id.in_(sent_to_me))
