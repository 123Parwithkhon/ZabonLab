from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import or_, select

from app.deps import DbSession, Role, require_role
from app.models import User
from app.schemas import UserOut
from app.security import create_reset_token

router = APIRouter(tags=["users"])
Admin = Annotated[User, Depends(require_role("admin"))]


class ManagedUser(UserOut):
    is_active: bool


class UserChange(BaseModel):
    role: Role
    is_active: bool


@router.get("/users", response_model=list[ManagedUser])
def find_users(_: Admin, db: DbSession, q: Annotated[str, Query(max_length=190)] = "") -> Sequence[User]:
    """Первые 50 пользователей, новые сверху. Поиск по почте и имени."""
    wanted = q.strip()
    query = select(User).order_by(User.id.desc()).limit(50)
    if wanted:
        query = query.where(
            or_(User.email.contains(wanted, autoescape=True), User.full_name.contains(wanted, autoescape=True))
        )
    return db.scalars(query).all()


@router.patch("/users/{user_id}", status_code=204)
def change_user(user_id: int, data: UserChange, admin: Admin, db: DbSession) -> None:
    if user_id == admin.id:
        raise HTTPException(409, "own_account")
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "not_found")
    user.role = data.role
    user.is_active = data.is_active
    db.commit()


@router.post("/users/{user_id}/reset-link")
def give_reset_link(user_id: int, _: Admin, db: DbSession) -> dict[str, str]:
    """Нового пароля администратор не видит: человек задаёт его сам по ссылке."""
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "not_found")
    return {"token": create_reset_token(user)}
