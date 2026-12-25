from collections.abc import Callable
from dataclasses import dataclass

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Lesson, User

Make = Callable[[str], tuple[TestClient, User]]
TASK = {"title": "Пример: вазифа", "instructions": "Калимаи «китоб»-ро ёбед."}
LESSON = {"title": "Пример", "content": "## Матн", "language": "tg", "is_published": False}


@dataclass
class Room:
    teacher: TestClient
    student: TestClient
    student_user: User
    group_id: int


@pytest.fixture
def room(user_with_role: Make) -> Room:
    teacher, _ = user_with_role("teacher")
    student, student_user = user_with_role("student")
    created = teacher.post("/groups", json={"name": "Пример: гурӯҳ"})
    assert created.status_code == 201, created.text
    group_id = created.json()["id"]
    assert teacher.post(f"/groups/{group_id}/members", json={"email": student_user.email}).status_code == 201
    return Room(teacher, student, student_user, group_id)


@pytest.fixture
def task_id(room: Room) -> int:
    response = room.teacher.post(f"/groups/{room.group_id}/assignments", json=TASK)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def make_analysis(browser: TestClient) -> tuple[int, int]:
    text_id = browser.post("/texts", data={"title": "Пример", "content": "Китоб хуб аст."}).json()["id"]
    return text_id, browser.post(f"/texts/{text_id}/analyses", json={"type": "frequency"}).json()["id"]


def submit(browser: TestClient, task_id: int, **data: object):  # type: ignore[no-untyped-def]
    return browser.put(f"/assignments/{task_id}/submission", json={"answer": "Ҷавоб", "submit": True, **data})


# --- группы ---


def test_only_teacher_creates_groups(user_with_role: Make) -> None:
    for role in ("student", "expert", "admin"):
        assert user_with_role(role)[0].post("/groups", json={"name": "x"}).status_code == 403


def test_group_members(room: Room, user_with_role: Make) -> None:
    path = f"/groups/{room.group_id}"
    assert [m["email"] for m in room.teacher.get(path).json()["members"]] == [room.student_user.email]
    again = room.teacher.post(f"{path}/members", json={"email": room.student_user.email})
    assert (again.status_code, again.json()["detail"]) == (409, "already_member")
    for email in ("nobody@example.com", user_with_role("teacher")[1].email):
        assert room.teacher.post(f"{path}/members", json={"email": email}).json()["detail"] == "student_not_found"
    assert room.teacher.delete(f"{path}/members/{room.student_user.id}").status_code == 204
    assert room.teacher.get(path).json()["members"] == []


def test_foreign_group_is_closed(room: Room, user_with_role: Make) -> None:
    other = user_with_role("teacher")[0]
    path = f"/groups/{room.group_id}"
    assert other.get(path).status_code == 404
    assert other.post(f"{path}/members", json={"email": room.student_user.email}).status_code == 404
    assert other.delete(f"{path}/members/{room.student_user.id}").status_code == 404
    assert other.post(f"{path}/assignments", json=TASK).status_code == 404
    assert room.student.get(path).status_code == 403


# --- уроки ---


def test_draft_lesson_is_seen_only_by_author_until_published(room: Room, user_with_role: Make) -> None:
    lesson_id = room.teacher.post("/lessons", json=LESSON).json()["id"]
    other = user_with_role("teacher")[0]
    assert room.teacher.get(f"/lessons/{lesson_id}").json()["can_edit"] is True
    assert room.student.get(f"/lessons/{lesson_id}").status_code == 404
    assert other.get(f"/lessons/{lesson_id}").status_code == 404
    published = {**LESSON, "is_published": True}
    assert room.teacher.put(f"/lessons/{lesson_id}", json=published).status_code == 204
    assert room.student.get(f"/lessons/{lesson_id}").json()["content"] == "## Матн"
    assert other.put(f"/lessons/{lesson_id}", json=LESSON).status_code == 403


def test_student_cannot_write_lessons(room: Room) -> None:
    assert room.student.post("/lessons", json=LESSON).status_code == 403


def test_new_lessons_go_to_the_end(room: Room, db: Session) -> None:
    ids = [room.teacher.post("/lessons", json=LESSON).json()["id"] for _ in range(2)]
    first, second = (db.get_one(Lesson, i).order_index for i in ids)
    assert second == first + 1


# --- задания ---


def test_assignment_is_seen_only_by_group(room: Room, task_id: int, user_with_role: Make) -> None:
    assert [a["id"] for a in room.student.get("/assignments").json()] == [task_id]
    assert room.student.get(f"/assignments/{task_id}").json()["title"] == TASK["title"]
    for role in ("student", "teacher", "admin"):
        other = user_with_role(role)[0]
        assert other.get("/assignments").json() == []
        assert other.get(f"/assignments/{task_id}").status_code == 404
        assert submit(other, task_id).status_code in (403, 404)


def test_assignment_text_must_be_open_for_group(room: Room) -> None:
    private = room.teacher.post("/texts", data={"title": "x", "content": "Китоб"}).json()["id"]
    path = f"/groups/{room.group_id}/assignments"
    assert room.teacher.post(path, json={**TASK, "text_id": private}).json()["detail"] == "text_not_shared"
    shared = room.teacher.post(
        "/texts", data={"title": "x", "content": "Китоб", "visibility": "group", "group_id": room.group_id}
    ).json()["id"]
    new = room.teacher.post(path, json={**TASK, "text_id": shared}).json()["id"]
    assert room.student.get(f"/assignments/{new}").json()["text_id"] == shared


def test_due_time_keeps_its_moment(room: Room) -> None:
    data = {**TASK, "due_at": "2030-01-10T18:00:00+05:00"}
    new = room.teacher.post(f"/groups/{room.group_id}/assignments", json=data).json()["id"]
    assert room.student.get(f"/assignments/{new}").json()["due_at"] == "2030-01-10T13:00:00Z"


# --- сдача и проверка ---


def test_whole_path_from_draft_to_score(room: Room, task_id: int) -> None:
    _, analysis_id = make_analysis(room.student)
    assert submit(room.student, task_id, submit=False).status_code == 200
    assert room.teacher.get(f"/assignments/{task_id}/submissions").json() == []
    assert room.teacher.get(f"/analyses/{analysis_id}").status_code == 404

    sent = submit(room.student, task_id, analysis_id=analysis_id).json()
    assert sent["status"] == "submitted" and sent["submitted_at"].endswith("Z")
    work = room.teacher.get(f"/assignments/{task_id}/submissions").json()[0]
    assert (work["answer"], work["analysis_id"]) == ("Ҷавоб", analysis_id)
    assert room.teacher.get(f"/analyses/{analysis_id}").status_code == 200

    review = {"score": 90, "comment": "Хуб"}
    assert room.teacher.post(f"/submissions/{work['id']}/review", json=review).status_code == 204
    mine = room.student.get(f"/assignments/{task_id}").json()["submission"]
    assert (mine["status"], mine["score"], mine["teacher_comment"]) == ("reviewed", 90, "Хуб")
    assert submit(room.student, task_id).json()["detail"] == "already_reviewed"


def test_student_cannot_give_himself_a_score(room: Room, task_id: int) -> None:
    result = submit(room.student, task_id, score=100, status="reviewed", teacher_comment="x").json()
    assert (result["status"], result["score"], result["teacher_comment"]) == ("submitted", None, None)
    assert room.student.post(f"/submissions/{result['id']}/review", json={"score": 100}).status_code == 403


def test_foreign_teacher_cannot_see_or_review(room: Room, task_id: int, user_with_role: Make) -> None:
    _, analysis_id = make_analysis(room.student)
    work = submit(room.student, task_id, analysis_id=analysis_id).json()
    other = user_with_role("teacher")[0]
    assert other.get(f"/assignments/{task_id}/submissions").status_code == 404
    assert other.post(f"/submissions/{work['id']}/review", json={"score": 0}).status_code == 404
    assert other.get(f"/analyses/{analysis_id}").status_code == 404


def test_only_own_analysis_can_be_attached(room: Room, task_id: int, user_with_role: Make) -> None:
    _, foreign = make_analysis(user_with_role("student")[0])
    assert submit(room.student, task_id, analysis_id=foreign).json()["detail"] == "analysis_not_found"


def test_empty_work_is_not_accepted(room: Room, task_id: int) -> None:
    assert submit(room.student, task_id, answer="  ").json()["detail"] == "empty_answer"


def test_draft_can_not_be_reviewed_and_score_has_limits(room: Room, task_id: int) -> None:
    draft = submit(room.student, task_id, submit=False).json()
    assert room.teacher.post(f"/submissions/{draft['id']}/review", json={"score": 5}).status_code == 404
    submit(room.student, task_id)
    for score in (-1, 101):
        assert room.teacher.post(f"/submissions/{draft['id']}/review", json={"score": score}).status_code == 422


def test_sent_work_is_not_taken_back_to_draft(room: Room, task_id: int) -> None:
    submit(room.student, task_id)
    assert submit(room.student, task_id, submit=False).json()["detail"] == "already_submitted"


def test_text_with_sent_result_cannot_be_deleted(room: Room, task_id: int) -> None:
    text_id, analysis_id = make_analysis(room.student)
    submit(room.student, task_id, analysis_id=analysis_id)
    response = room.student.delete(f"/texts/{text_id}")
    assert (response.status_code, response.json()["detail"]) == (409, "text_in_use")


def test_assignment_with_sent_works_cannot_be_deleted(room: Room, task_id: int) -> None:
    submit(room.student, task_id)
    assert room.teacher.delete(f"/assignments/{task_id}").json()["detail"] == "assignment_has_works"
    empty = room.teacher.post(f"/groups/{room.group_id}/assignments", json=TASK).json()["id"]
    assert room.teacher.delete(f"/assignments/{empty}").status_code == 204


# --- изменение и удаление группы ---


def test_group_is_renamed_and_deleted_by_its_teacher(room: Room, user_with_role: Make) -> None:
    path = f"/groups/{room.group_id}"
    for other in (user_with_role("teacher")[0], room.student):
        assert other.patch(path, json={"name": "x"}).status_code in (403, 404)
        assert other.delete(path).status_code in (403, 404)
    assert room.teacher.patch(path, json={"name": "Номи нав"}).status_code == 204
    assert room.teacher.get(path).json()["name"] == "Номи нав"
    data = {"title": "Пример", "content": "Китоб хуб аст.", "visibility": "group", "group_id": room.group_id}
    text = room.student.post("/texts", data=data).json()["id"]
    assert room.teacher.get(f"/texts/{text}").status_code == 200
    assert room.teacher.delete(path).status_code == 204
    assert room.teacher.get(path).status_code == 404
    assert room.student.get(f"/texts/{text}").json()["visibility"] == "private"
    assert room.teacher.get(f"/texts/{text}").status_code == 404


def test_group_with_sent_work_is_kept(room: Room, task_id: int) -> None:
    submit(room.student, task_id)
    response = room.teacher.delete(f"/groups/{room.group_id}")
    assert (response.status_code, response.json()["detail"]) == (409, "group_has_works")


def test_draft_does_not_block_group_deletion(room: Room, task_id: int) -> None:
    submit(room.student, task_id, submit=False)
    assert room.teacher.delete(f"/groups/{room.group_id}").status_code == 204
    assert room.student.get("/assignments").json() == []
