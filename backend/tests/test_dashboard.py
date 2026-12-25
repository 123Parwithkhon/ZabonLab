import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import GroupMember, Lesson, StudyGroup

# Большие номера, чтобы не столкнуться с настоящими уроками.
ORDER = 4_000_000_000


def test_lessons_and_groups_need_login(client: TestClient) -> None:
    assert client.get("/lessons").status_code == 401
    assert client.get("/groups").status_code == 401


def test_student_sees_only_published_lessons(user_with_role, db: Session) -> None:  # type: ignore[no-untyped-def]
    db.add_all(
        [
            Lesson(title="Пример: открытый", content="x", order_index=ORDER, language="tg", is_published=True),
            Lesson(title="Пример: черновик", content="x", order_index=ORDER + 1, language="tg"),
        ]
    )
    db.commit()
    browser, _ = user_with_role("student")
    titles = [lesson["title"] for lesson in browser.get("/lessons").json()]
    assert "Пример: открытый" in titles
    assert "Пример: черновик" not in titles


def test_teacher_sees_only_own_groups_with_student_count(user_with_role, db: Session) -> None:  # type: ignore[no-untyped-def]
    browser, teacher = user_with_role("teacher")
    _, other_teacher = user_with_role("teacher")
    _, student = user_with_role("student")
    own = StudyGroup(teacher_id=teacher.id, name="Пример: гурӯҳи 1")
    empty = StudyGroup(teacher_id=teacher.id, name="Пример: гурӯҳи 2")
    db.add_all([own, empty, StudyGroup(teacher_id=other_teacher.id, name="Чужая")])
    db.flush()
    db.add(GroupMember(group_id=own.id, student_id=student.id))
    db.commit()
    groups = browser.get("/groups").json()
    assert {g["name"]: g["student_count"] for g in groups} == {
        "Пример: гурӯҳи 1": 1,
        "Пример: гурӯҳи 2": 0,
    }


@pytest.mark.parametrize("role", ["student", "expert", "admin"])
def test_groups_are_closed_for_other_roles(user_with_role, role: str) -> None:  # type: ignore[no-untyped-def]
    browser, _ = user_with_role(role)
    assert browser.get("/groups").status_code == 403
