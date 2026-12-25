from collections.abc import Callable
from typing import Annotated, Literal, get_args

from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import set_committed_value

from app.db import get_db
from app.models import User
from app.security import ACTING_COOKIE, SESSION_COOKIE, read_session_token, session_matches_user

Role = Literal["student", "teacher", "expert", "admin"]
DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    token: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
    acting: Annotated[str | None, Cookie(alias=ACTING_COOKIE)] = None,
) -> User:
    session = read_session_token(token) if token else None
    user = db.get(User, session[0], populate_existing=True) if session else None
    if session is None or user is None or not user.is_active or not session_matches_user(session[1], user):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not_authenticated")
    user.is_admin = user.role == "admin"
    if user.is_admin and acting in get_args(Role):
        # Администратор может работать в любой роли. Это действует только на текущий запрос:
        # set_committed_value не считается изменением, и в базе роль остаётся прежней.
        set_committed_value(user, "role", acting)
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_role(*roles: Role) -> Callable[[User], User]:
    """Роль берётся из базы при каждом запросе, а не из cookie."""

    def check(user: CurrentUser) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
        return user

    return check
