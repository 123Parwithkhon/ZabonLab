import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import limits
from app.routers import auth
from tests.conftest import PASSWORD, form


def test_former_teacher_loses_access_to_student_works(user_with_role, db: Session) -> None:  # type: ignore[no-untyped-def]
    teacher, teacher_user = user_with_role("teacher")
    student, student_user = user_with_role("student")
    group = teacher.post("/groups", json={"name": "Пример"}).json()["id"]
    teacher.post(f"/groups/{group}/members", json={"email": student_user.email})
    task = teacher.post(f"/groups/{group}/assignments", json={"title": "Пример", "instructions": "x"}).json()["id"]
    data = {"title": "Пример", "content": "Китоб хуб аст.", "visibility": "group", "group_id": group}
    text = student.post("/texts", data=data).json()["id"]
    analysis = student.post(f"/texts/{text}/analyses", json={"type": "frequency"}).json()["id"]
    student.put(f"/assignments/{task}/submission", json={"analysis_id": analysis, "submit": True})
    paths = [f"/assignments/{task}", f"/texts/{text}", f"/analyses/{analysis}"]
    assert [teacher.get(p).status_code for p in paths] == [200, 200, 200]
    for role in ("student", "expert", "admin"):
        teacher_user.role = role
        db.commit()
        assert [teacher.get(p).status_code for p in paths] == [404, 404, 404], role
        assert teacher.get("/assignments").json() == [] and teacher.get("/groups/available").json() == []


def test_registration_flood_from_one_address_is_stopped(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(auth, "MAX_REGISTRATIONS", 3)
    assert [client.post("/auth/register", json=form()).status_code for _ in range(4)] == [201, 201, 201, 429]


def test_password_guessing_over_many_emails_is_stopped(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(auth, "MAX_LOGINS", 3)
    codes = [client.post("/auth/login", json={"email": form()["email"], "password": PASSWORD}).status_code for _ in range(4)]
    assert codes == [401, 401, 401, 429]


def test_one_person_cannot_fill_the_disk(user_with_role, monkeypatch: pytest.MonkeyPatch, tmp_path) -> None:  # type: ignore[no-untyped-def]
    from app.config import settings

    monkeypatch.setattr(settings, "storage_dir", tmp_path)
    monkeypatch.setattr(limits, "MAX_ITEMS", {name: 1 for name in limits.MAX_ITEMS})
    student, _ = user_with_role("student")
    region = student.get("/regions").json()[0]["id"]

    def text() -> tuple[int, object]:
        r = student.post("/texts", data={"title": "Пример", "content": "Китоб."})
        return r.status_code, r.json().get("detail")

    def record() -> tuple[int, object]:
        r = student.post("/recordings", data={"region_id": region}, files={"file": ("a.mp3", b"ID3" + bytes(40))})
        return r.status_code, r.json().get("detail")

    for add in (text, record):
        assert add() == (201, None)
        assert add() == (409, "limit_reached")
    assert len([p for p in tmp_path.rglob("*") if p.is_file()]) == 1


def test_answers_are_not_cached(user_with_role) -> None:  # type: ignore[no-untyped-def]
    assert "no-store" in user_with_role("student")[0].get("/me").headers["cache-control"]


def test_simultaneous_save_gives_clear_error(user_with_role, monkeypatch: pytest.MonkeyPatch) -> None:  # type: ignore[no-untyped-def]
    teacher, _ = user_with_role("teacher")

    def clash(*_: object) -> None:
        raise IntegrityError("", {}, Exception())

    monkeypatch.setattr(Session, "commit", clash)
    response = teacher.post("/groups", json={"name": "x"})
    assert (response.status_code, response.json()) == (409, {"detail": "try_again"})
