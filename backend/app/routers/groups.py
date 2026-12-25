from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import Row, delete, func, select, update
from sqlalchemy.exc import IntegrityError

from app.access import get_own_group, my_group_ids
from app.deps import CurrentUser, DbSession, require_role
from app.models import Assignment, GroupMember, StudyGroup, Submission, Text, User
from app.schemas import GroupBrief, GroupDetails, GroupIn, GroupOut, MemberIn, MemberOut

router = APIRouter(tags=["groups"])
Teacher = Annotated[User, Depends(require_role("teacher"))]


@router.get("/groups", response_model=list[GroupOut])
def my_groups(teacher: Teacher, db: DbSession) -> Sequence[Row[tuple[int, str, int]]]:
    return db.execute(
        select(StudyGroup.id, StudyGroup.name, func.count(GroupMember.student_id).label("student_count"))
        .outerjoin(GroupMember, GroupMember.group_id == StudyGroup.id)
        .where(StudyGroup.teacher_id == teacher.id)
        .group_by(StudyGroup.id, StudyGroup.name)
        .order_by(StudyGroup.id)
    ).all()


@router.get("/groups/available", response_model=list[GroupBrief])
def available_groups(user: CurrentUser, db: DbSession) -> Sequence[StudyGroup]:
    return db.scalars(
        select(StudyGroup).where(StudyGroup.id.in_(my_group_ids(user))).order_by(StudyGroup.name)
    ).all()


@router.post("/groups", status_code=201)
def create_group(data: GroupIn, teacher: Teacher, db: DbSession) -> dict[str, int]:
    group = StudyGroup(teacher_id=teacher.id, name=data.name)
    db.add(group)
    db.commit()
    return {"id": group.id}


@router.get("/groups/{group_id}")
def group_details(group_id: int, teacher: Teacher, db: DbSession) -> GroupDetails:
    group = get_own_group(db, teacher, group_id)
    members = db.scalars(
        select(User)
        .join(GroupMember, GroupMember.student_id == User.id)
        .where(GroupMember.group_id == group.id)
        .order_by(User.full_name)
    ).all()
    return GroupDetails(id=group.id, name=group.name, members=[MemberOut.model_validate(m) for m in members])


@router.patch("/groups/{group_id}", status_code=204)
def rename_group(group_id: int, data: GroupIn, teacher: Teacher, db: DbSession) -> None:
    get_own_group(db, teacher, group_id).name = data.name
    db.commit()


@router.delete("/groups/{group_id}", status_code=204)
def delete_group(group_id: int, teacher: Teacher, db: DbSession) -> None:
    """Вместе с группой удаляются задания и черновики, поэтому сданные работы её защищают."""
    group = get_own_group(db, teacher, group_id)
    sent = (
        select(Submission.id)
        .join(Assignment, Assignment.id == Submission.assignment_id)
        .where(Assignment.group_id == group.id, Submission.status != "draft")
    )
    if db.scalar(sent.limit(1)):
        raise HTTPException(409, "group_has_works")
    # Тексты остаются у владельцев, но без группы их видит только сам владелец.
    db.execute(update(Text).where(Text.group_id == group.id).values(visibility="private", group_id=None))
    db.delete(group)
    db.commit()


@router.post("/groups/{group_id}/members", status_code=201)
def add_member(group_id: int, data: MemberIn, teacher: Teacher, db: DbSession) -> None:
    group = get_own_group(db, teacher, group_id)
    student = db.scalar(select(User).where(User.email == data.email, User.role.in_(["student", "admin"]), User.is_active == 1))
    if student is None:
        raise HTTPException(404, "student_not_found")
    db.add(GroupMember(group_id=group.id, student_id=student.id))
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "already_member") from error


@router.delete("/groups/{group_id}/members/{student_id}", status_code=204)
def remove_member(group_id: int, student_id: int, teacher: Teacher, db: DbSession) -> None:
    group = get_own_group(db, teacher, group_id)
    db.execute(delete(GroupMember).where(GroupMember.group_id == group.id, GroupMember.student_id == student_id))
    db.commit()
