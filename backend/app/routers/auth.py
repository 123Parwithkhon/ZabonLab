from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app import login_limit, mail
from app.config import settings
from app.deps import CurrentUser, DbSession
from app.models import User
from app.schemas import (
    ActingRole,
    ForgotIn,
    LoginIn,
    MeOut,
    PasswordChange,
    ProfileIn,
    RegisterIn,
    ResetIn,
    UserOut,
)
from app.security import (
    ACTING_COOKIE,
    SESSION_COOKIE,
    create_session_token,
    hash_password,
    read_reset_token,
    reset_link,
    session_matches_user,
    verify_password,
)

router = APIRouter(tags=["auth"])
MAX_LETTERS = 3
# С одного адреса за 5 минут. Запас большой: целая аудитория выходит в интернет под одним адресом.
MAX_REGISTRATIONS = 60
MAX_LOGINS = 150


def _open_session(response: Response, user: User) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        create_session_token(user),
        max_age=int(settings.session_lifetime.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )


def _limit(key: str, attempts: int = login_limit.MAX_FAILURES) -> None:
    wait = login_limit.start_attempt(key, attempts)
    if wait:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "too_many_attempts", headers={"Retry-After": str(wait)}
        )


def _address(request: Request) -> str:
    return request.client.host if request.client else ""


@router.post("/auth/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(data: RegisterIn, request: Request, response: Response, db: DbSession) -> User:
    _limit(f"register:{_address(request)}", MAX_REGISTRATIONS)
    user = User(
        email=data.email,
        password_hash=hash_password(data.password),
        full_name=data.full_name,
        role="student",
        locale=data.locale,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "email_taken") from error
    _open_session(response, user)
    return user


@router.post("/auth/login", response_model=UserOut)
def login(data: LoginIn, request: Request, response: Response, db: DbSession) -> User:
    _limit(f"login:{_address(request)}", MAX_LOGINS)
    _limit(data.email)
    user = db.scalar(select(User).where(User.email == data.email))
    password_ok = verify_password(data.password, user.password_hash if user else None)
    if user is None or not password_ok or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "bad_credentials")
    login_limit.clear(data.email)
    _open_session(response, user)
    return user


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response) -> None:
    for name in (SESSION_COOKIE, ACTING_COOKIE):
        response.delete_cookie(name, httponly=True, samesite="lax", secure=settings.cookie_secure)


@router.get("/me", response_model=MeOut)
def me(user: CurrentUser) -> User:
    return user


@router.post("/me/acting-role", status_code=204)
def choose_role(data: ActingRole, user: CurrentUser, response: Response) -> None:
    """Только для администратора: в какой роли работать сейчас. Роль в базе не меняется."""
    if not user.is_admin:
        raise HTTPException(403, "forbidden")
    response.set_cookie(ACTING_COOKIE, data.role, httponly=True, samesite="lax", secure=settings.cookie_secure)


@router.patch("/me", response_model=MeOut)
def change_profile(data: ProfileIn, user: CurrentUser, db: DbSession) -> MeOut:
    user.full_name = data.full_name
    user.locale = data.locale
    # Ответ готовим до записи: после неё из базы снова придёт настоящая роль.
    changed = MeOut.model_validate(user)
    db.commit()
    return changed


@router.post("/me/password", status_code=204)
def change_password(data: PasswordChange, user: CurrentUser, response: Response, db: DbSession) -> None:
    """Все другие входы закрываются, в этом браузере вход остаётся."""
    _limit(user.email)
    if not verify_password(data.old_password, user.password_hash):
        raise HTTPException(422, "wrong_password")
    login_limit.clear(user.email)
    user.password_hash = hash_password(data.password)
    db.commit()
    _open_session(response, user)


@router.post("/auth/forgot", status_code=204)
def forgot_password(data: ForgotIn, db: DbSession, tasks: BackgroundTasks) -> None:
    """Ответ одинаковый, есть такая почта или нет, а письмо уходит уже после ответа."""
    if not settings.smtp_host:
        raise HTTPException(409, "mail_not_set")
    _limit(f"letter:{data.email}", MAX_LETTERS)
    user = db.scalar(select(User).where(User.email == data.email, User.is_active == 1))
    if user is not None:
        tasks.add_task(mail.send_reset_link, user.email, user.locale, reset_link(user))


@router.post("/auth/reset", status_code=204)
def reset_password(data: ResetIn, db: DbSession) -> None:
    link = read_reset_token(data.token)
    user = db.get(User, link[0], with_for_update=True) if link else None
    if link is None or user is None or not user.is_active or not session_matches_user(link[1], user):
        raise HTTPException(422, "reset_link_bad")
    user.password_hash = hash_password(data.password)
    db.commit()
    login_limit.clear(user.email)
