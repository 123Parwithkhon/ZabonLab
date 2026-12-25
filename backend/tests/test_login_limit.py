import pytest
from fastapi.testclient import TestClient

from app import login_limit
from tests.conftest import PASSWORD, form


@pytest.fixture(autouse=True)
def clean_counter() -> None:
    login_limit.reset()


def fail(client: TestClient, email: object, times: int) -> list[int]:
    data = {"email": email, "password": "wrong-password"}
    return [client.post("/auth/login", json=data).status_code for _ in range(times)]


def test_guessing_is_stopped_even_with_right_password(client: TestClient) -> None:
    data = form()
    client.post("/auth/register", json=data)
    assert fail(client, data["email"], login_limit.MAX_FAILURES) == [401] * login_limit.MAX_FAILURES
    response = client.post("/auth/login", json={"email": data["email"], "password": PASSWORD})
    assert response.status_code == 429
    assert response.json() == {"detail": "too_many_attempts"}
    assert int(response.headers["retry-after"]) > 0


def test_unknown_email_is_limited_the_same_way(client: TestClient) -> None:
    assert fail(client, form()["email"], login_limit.MAX_FAILURES + 1)[-1] == 429


def test_other_people_are_not_affected(client: TestClient) -> None:
    fail(client, form()["email"], login_limit.MAX_FAILURES + 1)
    data = form()
    client.post("/auth/register", json=data)
    login = {"email": data["email"], "password": PASSWORD}
    assert client.post("/auth/login", json=login).status_code == 200


def test_successful_login_clears_counter(client: TestClient) -> None:
    data = form()
    client.post("/auth/register", json=data)
    login = {"email": data["email"], "password": PASSWORD}
    fail(client, data["email"], login_limit.MAX_FAILURES - 1)
    assert client.post("/auth/login", json=login).status_code == 200
    assert fail(client, data["email"], 2) == [401, 401]


def test_block_ends_after_window(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    email = form()["email"]
    fail(client, email, login_limit.MAX_FAILURES)
    now = login_limit.monotonic()
    monkeypatch.setattr(login_limit, "monotonic", lambda: now + login_limit.WINDOW_SECONDS + 1)
    assert fail(client, email, 1) == [401]
