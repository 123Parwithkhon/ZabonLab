"""Защита от перебора паролей: не больше MAX_FAILURES неудач на одну почту за WINDOW_SECONDS.

Счётчик лежит в памяти сервера: обнуляется при перезапуске и считается отдельно
в каждом процессе. Если серверных процессов станет несколько, его нужно вынести в общее хранилище.
"""

from threading import Lock
from time import monotonic

MAX_FAILURES = 10
WINDOW_SECONDS = 300

_attempts: dict[str, list[float]] = {}
_lock = Lock()


def start_attempt(email: str, limit: int = MAX_FAILURES) -> int:
    """Записывает попытку до проверки пароля. Возвращает 0 или сколько секунд ждать."""
    with _lock:
        now = monotonic()
        for key in [k for k, times in _attempts.items() if times[-1] <= now - WINDOW_SECONDS]:
            del _attempts[key]
        recent = [t for t in _attempts.get(email, []) if t > now - WINDOW_SECONDS]
        if len(recent) >= limit:
            return int(recent[0] + WINDOW_SECONDS - now) + 1
        _attempts[email] = [*recent, now]
        return 0


def clear(email: str) -> None:
    with _lock:
        _attempts.pop(email, None)


def reset() -> None:
    with _lock:
        _attempts.clear()
