import hashlib
import hmac

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from itsdangerous import BadData, URLSafeTimedSerializer

from app.config import settings
from app.models import User

SESSION_COOKIE = "zabonlab_session"
ACTING_COOKIE = "zabonlab_acting"

_hasher = PasswordHasher()
_serializer = URLSafeTimedSerializer(settings.secret_key, salt="session")
_reset_serializer = URLSafeTimedSerializer(settings.secret_key, salt="password-reset")
RESET_SECONDS = 3600

# С этим хешем сравниваем пароль, если почты нет в базе: так время ответа
# не подсказывает, зарегистрирована ли почта.
_DUMMY_HASH = _hasher.hash("no-such-user")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        _hasher.verify(password_hash or _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return password_hash is not None


def _password_mark(user: User) -> str:
    """Меняется вместе с паролем, поэтому старые сессии перестают работать."""
    key = settings.secret_key.encode()
    return hmac.new(key, user.password_hash.encode(), hashlib.sha256).hexdigest()[:32]


def create_session_token(user: User) -> str:
    return _serializer.dumps([user.id, _password_mark(user)])


def read_session_token(token: str) -> tuple[int, str] | None:
    try:
        user_id, mark = _serializer.loads(token, max_age=int(settings.session_lifetime.total_seconds()))
    except (BadData, TypeError, ValueError):
        return None
    return user_id, mark


def session_matches_user(mark: str, user: User) -> bool:
    return hmac.compare_digest(mark, _password_mark(user))


def create_reset_token(user: User) -> str:
    """Срабатывает один раз: метка пароля внутри устаревает, как только пароль сменили."""
    return _reset_serializer.dumps([user.id, _password_mark(user)])


def read_reset_token(token: str) -> tuple[int, str] | None:
    try:
        user_id, mark = _reset_serializer.loads(token, max_age=RESET_SECONDS)
    except (BadData, TypeError, ValueError):
        return None
    return user_id, mark


def reset_link(user: User) -> str:
    """Токен стоит после #, поэтому не попадает в журналы сервера."""
    return f"{settings.site_url.rstrip('/')}/{user.locale}/reset#token={create_reset_token(user)}"
