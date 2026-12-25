import re

import pytest
from fastapi.testclient import TestClient

from app import login_limit, mail
from app.config import settings
from tests.conftest import PASSWORD, form

NEW = "Nav-2026-parol"


@pytest.fixture(autouse=True)
def clean_counter() -> None:
    login_limit.reset()


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> list[tuple[str, str]]:
    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(settings, "smtp_host", "smtp.example.com")
    monkeypatch.setattr(mail, "send", lambda to, subject, body: sent.append((to, body)))
    return sent


def login(browser: TestClient, email: str, password: str) -> int:
    return browser.post("/auth/login", json={"email": email, "password": password}).status_code


# --- профиль ---


def test_profile_changes_name_but_not_role(user_with_role) -> None:  # type: ignore[no-untyped-def]
    browser, _ = user_with_role("student")
    data = {"full_name": " Номи нав ", "locale": "ru", "role": "admin", "email": "x@example.com"}
    assert browser.patch("/me", json=data).status_code == 200
    me = browser.get("/me").json()
    assert (me["full_name"], me["locale"], me["role"]) == ("Номи нав", "ru", "student")
    assert me["email"] != "x@example.com"


def test_new_password_closes_other_sessions(new_client) -> None:  # type: ignore[no-untyped-def]
    here, there, data = new_client(), new_client(), form()
    here.post("/auth/register", json=data)
    assert login(there, data["email"], PASSWORD) == 200
    wrong = here.post("/me/password", json={"old_password": "wrong-one", "password": NEW})
    assert (wrong.status_code, wrong.json()["detail"]) == (422, "wrong_password")
    assert here.post("/me/password", json={"old_password": PASSWORD, "password": NEW}).status_code == 204
    assert here.get("/me").status_code == 200 and there.get("/me").status_code == 401
    assert login(there, data["email"], PASSWORD) == 401 and login(there, data["email"], NEW) == 200


def test_old_password_cannot_be_guessed_in_profile(user_with_role) -> None:  # type: ignore[no-untyped-def]
    browser, _ = user_with_role("student")
    data = {"old_password": "wrong-one", "password": NEW}
    codes = [browser.post("/me/password", json=data).status_code for _ in range(login_limit.MAX_FAILURES + 1)]
    assert codes[-2:] == [422, 429]


# --- забытый пароль ---


def test_link_from_letter_works_once(new_client, outbox) -> None:  # type: ignore[no-untyped-def]
    browser, data = new_client(), form()
    browser.post("/auth/register", json=data)
    guest = new_client()
    assert guest.post("/auth/forgot", json={"email": data["email"]}).status_code == 204
    to, body = outbox[0]
    assert to == data["email"] and f"{settings.site_url}/tg/reset#token=" in body
    found = re.search(r"#token=(\S+)", body)
    assert found
    reset = {"token": found[1], "password": NEW}
    assert guest.post("/auth/reset", json=reset).status_code == 204
    again = guest.post("/auth/reset", json=reset)
    assert (again.status_code, again.json()["detail"]) == (422, "reset_link_bad")
    assert browser.get("/me").status_code == 401 and login(guest, data["email"], NEW) == 200


def test_unknown_email_looks_the_same(client: TestClient, outbox: list[tuple[str, str]]) -> None:
    assert client.post("/auth/forgot", json={"email": form()["email"]}).status_code == 204
    assert outbox == []


def test_letters_are_limited(client: TestClient, outbox: list[tuple[str, str]]) -> None:
    data = form()
    client.post("/auth/register", json=data)
    codes = [client.post("/auth/forgot", json={"email": data["email"]}).status_code for _ in range(4)]
    assert codes == [204, 204, 204, 429] and len(outbox) == 3


def test_without_mail_site_says_so(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "smtp_host", "")
    response = client.post("/auth/forgot", json={"email": form()["email"]})
    assert (response.status_code, response.json()["detail"]) == (409, "mail_not_set")


def test_admin_gives_link(user_with_role, new_client) -> None:  # type: ignore[no-untyped-def]
    admin, _ = user_with_role("admin")
    browser, user = user_with_role("student")
    assert browser.post(f"/users/{user.id}/reset-link").status_code == 403
    token = admin.post(f"/users/{user.id}/reset-link").json()["token"]
    assert new_client().post("/auth/reset", json={"token": token, "password": NEW}).status_code == 204
    assert login(new_client(), user.email, NEW) == 200


def test_expired_and_foreign_tokens_fail(user_with_role, monkeypatch: pytest.MonkeyPatch) -> None:  # type: ignore[no-untyped-def]
    from app import security

    admin, _ = user_with_role("admin")
    browser, user = user_with_role("student")
    session = browser.cookies[security.SESSION_COOKIE]
    token = admin.post(f"/users/{user.id}/reset-link").json()["token"]
    monkeypatch.setattr(security, "RESET_SECONDS", -1)
    for bad in (token, session, "x"):
        assert browser.post("/auth/reset", json={"token": bad, "password": NEW}).json()["detail"] == "reset_link_bad"


def test_closed_account_is_not_opened_by_link(user_with_role, new_client) -> None:  # type: ignore[no-untyped-def]
    admin, _ = user_with_role("admin")
    _, user = user_with_role("student")
    token = admin.post(f"/users/{user.id}/reset-link").json()["token"]
    admin.patch(f"/users/{user.id}", json={"role": "student", "is_active": False})
    assert new_client().post("/auth/reset", json={"token": token, "password": NEW}).status_code == 422


def test_letter_goes_only_through_encrypted_connection(monkeypatch: pytest.MonkeyPatch) -> None:
    log: list[object] = []

    class Server:
        def __init__(self, host: str, port: int, **_: object) -> None:
            log.append((host, port))

        def __enter__(self) -> "Server":
            return self

        def __exit__(self, *_: object) -> None: ...

        def starttls(self, context: object) -> None:
            log.append("tls")

        def login(self, *_: str) -> None:
            log.append("login")

        def send_message(self, message) -> None:  # type: ignore[no-untyped-def]
            log.append((message["To"], message.get_content().strip()))

    monkeypatch.setattr(mail.smtplib, "SMTP", Server)
    for name, value in {"smtp_host": "h", "smtp_port": 587, "smtp_user": "u", "smtp_from": "a@example.com"}.items():
        monkeypatch.setattr(settings, name, value)
    mail.send("b@example.com", "Мавзӯъ", "Матни ӯ")
    assert log == [("h", 587), "tls", "login", ("b@example.com", "Матни ӯ")]
