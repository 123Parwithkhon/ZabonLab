import pytest
from sqlalchemy.orm import Session

from app.models import User


def act(browser, role: str) -> int:  # type: ignore[no-untyped-def]
    return browser.post("/me/acting-role", json={"role": role}).status_code


def test_admin_works_in_every_role(user_with_role, db: Session) -> None:  # type: ignore[no-untyped-def]
    admin, user = user_with_role("admin")
    assert admin.post("/groups", json={"name": "x"}).status_code == 403
    assert act(admin, "teacher") == 204
    me = admin.get("/me").json()
    assert (me["role"], me["is_admin"]) == ("teacher", True)
    group = admin.post("/groups", json={"name": "Пример"}).json()["id"]
    assert admin.post(f"/groups/{group}/members", json={"email": user.email}).status_code == 201
    task = admin.post(f"/groups/{group}/assignments", json={"title": "Пример", "instructions": "x"}).json()["id"]
    assert admin.get("/users").status_code == 403
    assert act(admin, "student") == 204
    assert admin.put(f"/assignments/{task}/submission", json={"answer": "x", "submit": True}).status_code == 200
    assert act(admin, "expert") == 204 and admin.get("/terms/review").status_code == 200
    # Сохранение профиля в чужой роли не меняет настоящую роль в базе.
    assert admin.patch("/me", json={"full_name": "Номи нав", "locale": "tg"}).json()["role"] == "expert"
    db.expire_all()
    assert db.get_one(User, user.id).role == "admin"
    assert act(admin, "admin") == 204 and admin.get("/users").status_code == 200


@pytest.mark.parametrize("role", ["student", "teacher", "expert"])
def test_others_cannot_take_a_role(user_with_role, role: str) -> None:  # type: ignore[no-untyped-def]
    browser, _ = user_with_role(role)
    assert act(browser, "admin") == 403
    browser.cookies.set("zabonlab_acting", "admin")
    me = browser.get("/me").json()
    assert (me["role"], me["is_admin"]) == (role, False)
    assert browser.get("/users").status_code == 403


def test_former_admin_loses_all_roles(user_with_role, db: Session) -> None:  # type: ignore[no-untyped-def]
    admin, user = user_with_role("admin")
    act(admin, "teacher")
    db.get_one(User, user.id).role = "student"
    db.commit()
    assert admin.get("/me").json()["role"] == "student" and admin.get("/groups").status_code == 403


def test_unknown_role_is_ignored_and_logout_resets(user_with_role) -> None:  # type: ignore[no-untyped-def]
    admin, _ = user_with_role("admin")
    assert act(admin, "root") == 422
    act(admin, "expert")
    admin.post("/auth/logout")
    assert "zabonlab_acting" not in admin.cookies
