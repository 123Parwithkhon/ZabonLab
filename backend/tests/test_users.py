import pytest
from fastapi.testclient import TestClient


def test_admin_changes_role_at_once(user_with_role) -> None:  # type: ignore[no-untyped-def]
    admin, _ = user_with_role("admin")
    browser, user = user_with_role("student")
    found = admin.get("/users", params={"q": user.email}).json()
    assert [u["id"] for u in found] == [user.id] and "password" not in str(found)
    assert admin.patch(f"/users/{user.id}", json={"role": "teacher", "is_active": True}).status_code == 204
    assert browser.get("/groups").status_code == 200
    assert admin.patch(f"/users/{user.id}", json={"role": "teacher", "is_active": False}).status_code == 204
    assert browser.get("/me").status_code == 401


@pytest.mark.parametrize("role", ["student", "teacher", "expert"])
def test_others_cannot_manage_users(user_with_role, role: str) -> None:  # type: ignore[no-untyped-def]
    browser: TestClient
    browser, user = user_with_role(role)
    assert browser.get("/users").status_code == 403
    assert browser.patch(f"/users/{user.id}", json={"role": "admin", "is_active": True}).status_code == 403


def test_admin_cannot_lock_himself_out(user_with_role) -> None:  # type: ignore[no-untyped-def]
    admin, user = user_with_role("admin")
    response = admin.patch(f"/users/{user.id}", json={"role": "student", "is_active": True})
    assert (response.status_code, response.json()["detail"]) == (409, "own_account")
