from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import User
from tests.conftest import PASSWORD, form


def test_register_ignores_admin_role(client: TestClient, db: Session) -> None:
    data = form(role="admin")
    response = client.post("/auth/register", json=data)
    assert response.status_code == 201
    assert response.json()["role"] == "student"
    assert db.scalar(select(User.role).where(User.email == data["email"])) == "student"


def test_password_is_stored_only_as_argon2_hash(client: TestClient, db: Session) -> None:
    data = form()
    response = client.post("/auth/register", json=data)
    stored = db.scalar(select(User.password_hash).where(User.email == data["email"]))
    assert stored is not None and stored.startswith("$argon2id$")
    assert PASSWORD not in response.text and "password" not in response.text


def test_register_opens_session_with_safe_cookie(client: TestClient) -> None:
    response = client.post("/auth/register", json=form())
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie
    assert client.get("/me").status_code == 200


def test_tajik_letters_survive_database(client: TestClient) -> None:
    name = "Ғафур Қӯрғонӣ Ҳоҷиев"
    client.post("/auth/register", json=form(full_name=name))
    assert client.get("/me").json()["full_name"] == name


def test_same_email_in_other_case_is_rejected(client: TestClient) -> None:
    data = form()
    assert client.post("/auth/register", json=data).status_code == 201
    response = client.post("/auth/register", json={**data, "email": str(data["email"]).upper()})
    assert response.status_code == 409
    assert response.json()["detail"] == "email_taken"


def test_bad_registration_is_rejected(client: TestClient) -> None:
    for bad in ({"email": "не почта"}, {"password": "short"}, {"full_name": "   "}):
        assert client.post("/auth/register", json=form(**bad)).status_code == 422


def test_login_and_logout(new_client) -> None:  # type: ignore[no-untyped-def]
    data = form()
    new_client().post("/auth/register", json=data)
    browser = new_client()
    assert browser.get("/me").status_code == 401
    login = {"email": data["email"], "password": PASSWORD}
    assert browser.post("/auth/login", json=login).status_code == 200
    assert browser.get("/me").json()["email"] == data["email"]
    assert browser.post("/auth/logout").status_code == 204
    assert browser.get("/me").status_code == 401


def test_wrong_password_and_unknown_email_look_the_same(client: TestClient) -> None:
    data = form()
    client.post("/auth/register", json=data)
    wrong = client.post("/auth/login", json={"email": data["email"], "password": "wrong-password"})
    unknown = client.post("/auth/login", json={"email": form()["email"], "password": PASSWORD})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"detail": "bad_credentials"}


def test_forged_cookie_is_rejected(client: TestClient) -> None:
    client.cookies.set("zabonlab_session", "forged.value.here")
    assert client.get("/me").status_code == 401


def test_expired_session_is_rejected(client: TestClient, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    client.post("/auth/register", json=form())
    monkeypatch.setattr(settings, "session_days", -1)
    assert settings.session_lifetime == timedelta(days=-1)
    assert client.get("/me").status_code == 401


def test_disabled_user_loses_access(user_with_role, db: Session) -> None:  # type: ignore[no-untyped-def]
    browser, user = user_with_role("student")
    user.is_active = False
    db.commit()
    assert browser.get("/me").status_code == 401
    login = {"email": user.email, "password": PASSWORD}
    assert browser.post("/auth/login", json=login).status_code == 401


def test_password_change_closes_old_sessions(user_with_role, db: Session) -> None:  # type: ignore[no-untyped-def]
    browser, user = user_with_role("student")
    user.password_hash = "$argon2id$changed"
    db.commit()
    assert browser.get("/me").status_code == 401
