from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.exc import IntegrityError

from app.deps import CurrentUser, DbSession, require_role
from app.models import Lesson, User
from app.schemas import LessonDetails, LessonIn

router = APIRouter(tags=["lessons"])
Editor = Annotated[User, Depends(require_role("teacher", "admin"))]


def _can_edit(lesson: Lesson, user: User) -> bool:
    """Преподаватель меняет свои уроки, администратор любые (в том числе готовые, без автора)."""
    return user.role == "admin" or (user.role == "teacher" and lesson.author_id == user.id)


def _visible(user: User) -> ColumnElement[bool]:
    published = Lesson.is_published == 1
    if user.role == "admin":
        return Lesson.id > 0
    return or_(published, Lesson.author_id == user.id) if user.role == "teacher" else published


def _to_out(lesson: Lesson, user: User) -> LessonDetails:
    return LessonDetails(
        id=lesson.id,
        title=lesson.title,
        order_index=lesson.order_index,
        language=lesson.language,
        content=lesson.content,
        is_published=bool(lesson.is_published),
        can_edit=_can_edit(lesson, user),
    )


def _get(db: DbSession, user: User, lesson_id: int) -> Lesson:
    lesson = db.scalar(select(Lesson).where(Lesson.id == lesson_id, _visible(user)))
    if lesson is None:
        raise HTTPException(404, "not_found")
    return lesson


@router.get("/lessons")
def list_lessons(user: CurrentUser, db: DbSession) -> list[LessonDetails]:
    lessons = db.scalars(select(Lesson).where(_visible(user)).order_by(Lesson.language, Lesson.order_index))
    # В списке текст уроков не нужен.
    return [_to_out(lesson, user).model_copy(update={"content": ""}) for lesson in lessons]


@router.get("/lessons/{lesson_id}")
def lesson_details(lesson_id: int, user: CurrentUser, db: DbSession) -> LessonDetails:
    return _to_out(_get(db, user, lesson_id), user)


@router.post("/lessons", status_code=201)
def create_lesson(data: LessonIn, user: Editor, db: DbSession) -> dict[str, int]:
    last = db.scalar(select(func.max(Lesson.order_index)).where(Lesson.language == data.language)) or 0
    lesson = Lesson(author_id=user.id, order_index=last + 1, **data.model_dump())
    db.add(lesson)
    _commit(db)
    return {"id": lesson.id}


@router.put("/lessons/{lesson_id}", status_code=204)
def update_lesson(lesson_id: int, data: LessonIn, user: Editor, db: DbSession) -> None:
    lesson = _get(db, user, lesson_id)
    if not _can_edit(lesson, user):
        raise HTTPException(403, "forbidden")
    if lesson.language != data.language:
        last = db.scalar(select(func.max(Lesson.order_index)).where(Lesson.language == data.language)) or 0
        lesson.order_index = last + 1
    for name, value in data.model_dump().items():
        setattr(lesson, name, value)
    _commit(db)


def _commit(db: DbSession) -> None:
    try:
        db.commit()
    except IntegrityError as error:  # два урока одновременно получили один номер
        db.rollback()
        raise HTTPException(409, "try_again") from error
