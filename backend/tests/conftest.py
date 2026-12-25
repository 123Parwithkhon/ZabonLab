"""Тесты работают с настоящей MySQL из .env.

Каждый тест идёт внутри транзакции, которая в конце отменяется,
поэтому в базе после тестов ничего не остаётся.
"""

from collections.abc import Callable, Iterator
from contextlib import nullcontext
from random import choices
from uuid import uuid4

import pytest
from argon2 import PasswordHasher
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app import login_limit, security
from app.db import engine, get_db, get_session_factory
from app.main import app
from app.models import User

# Случайный хвост: в базе уже могут быть настоящие термины и слова, тесты не должны с ними совпасть.
TAIL = "".join(choices("бвдлмн", k=12))

PASSWORD = "Sinov-2026-parol"

# Argon2 нарочно медленный. В тестах десятки регистраций, поэтому здесь он облегчён, на сайте нет.
security._hasher = PasswordHasher(time_cost=1, memory_cost=64, parallelism=1)


@pytest.fixture(autouse=True)
def clean_counters() -> None:
    """Все тесты приходят с одного адреса, поэтому счётчики попыток начинаются заново."""
    login_limit.reset()


@pytest.fixture
def db() -> Iterator[Session]:
    with engine.connect() as connection:
        transaction = connection.begin()
        session = Session(bind=connection, join_transaction_mode="create_savepoint")
        try:
            yield session
        finally:
            session.close()
            transaction.rollback()


@pytest.fixture
def new_client(db: Session) -> Iterator[Callable[[], TestClient]]:
    """Каждый вызов даёт отдельный «браузер» со своими cookie."""
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_session_factory] = lambda: lambda: nullcontext(db)
    yield lambda: TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def client(new_client: Callable[[], TestClient]) -> TestClient:
    return new_client()


def form(**extra: object) -> dict[str, object]:
    return {
        "email": f"{uuid4().hex}@example.com",
        "password": PASSWORD,
        "full_name": "Пример Ҷӯраева",
        "locale": "tg",
        **extra,
    }


@pytest.fixture
def user_with_role(
    db: Session, new_client: Callable[[], TestClient]
) -> Callable[[str], tuple[TestClient, User]]:
    """Регистрирует пользователя и меняет роль в базе, как это делает администратор."""

    def make(role: str) -> tuple[TestClient, User]:
        browser = new_client()
        response = browser.post("/auth/register", json=form())
        assert response.status_code == 201, response.text
        user = db.get_one(User, response.json()["id"])
        user.role = role
        db.commit()
        return browser, user

    return make
