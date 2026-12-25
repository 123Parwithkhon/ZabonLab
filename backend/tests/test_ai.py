import pytest
from fastapi.testclient import TestClient

MODEL = {"name": "Пример-модель", "version": "1", "tested_at": "2026-12-01"}


@pytest.fixture
def expert(user_with_role) -> TestClient:  # type: ignore[no-untyped-def]
    return user_with_role("expert")[0]


@pytest.fixture
def admin(user_with_role) -> TestClient:  # type: ignore[no-untyped-def]
    return user_with_role("admin")[0]


@pytest.fixture
def tasks(expert: TestClient) -> list[int]:
    body = "category;prompt;reference\ngrammar;Пример 1;а\ntranslation;Пример 2;\n".encode("utf-8-sig")
    response = expert.post("/ai/tasks/import", files={"file": ("t.csv", body)})
    assert response.status_code == 201, response.text
    ids = response.json()["ids"]
    for task in ids:
        assert expert.post(f"/ai/tasks/{task}/approve").status_code == 204
    return ids


def upload(admin: TestClient, rows: str, **extra: str):  # type: ignore[no-untyped-def]
    return admin.post("/ai/models", data={**MODEL, **extra}, files={"file": ("a.csv", rows.encode())})


def rate_all(expert: TestClient, score: int) -> list[dict[str, object]]:
    seen = []
    while (item := expert.get("/ai/next").json()["item"]) is not None:
        seen.append(item)
        data = {"task_id": item["task_id"], "token": item["token"], "score": score}
        assert expert.post("/ai/ratings", json=data).status_code == 204
    return seen


def test_blind_rating_and_results(expert: TestClient, admin: TestClient, tasks: list[int]) -> None:
    a, b = tasks
    assert upload(admin, f"id;answer\n{a};Ҷавоб\n{b};\"Бо ; аломат\"\n").json()["count"] == 2
    assert upload(admin, f"id;answer\n{a};Дигар\n", version="2").status_code == 201
    seen = rate_all(expert, 1)
    ours = [s for s in seen if s["task_id"] in tasks]
    assert len(ours) == 3 and "Бо ; аломат" in [s["answer"] for s in ours]
    for item in seen:
        assert set(item) == {"task_id", "token", "category", "prompt", "reference_answer", "answer"}
        assert MODEL["name"] not in str(item)
    results = {(r["name"], r["version"]): r for r in expert.get("/ai/results").json()}
    first = results[(MODEL["name"], "1")]
    assert (first["ratings"], first["wrong"], first["partial"], first["right"]) == (2, 0, 2, 0)


def test_only_approved_tasks_are_rated(expert: TestClient, admin: TestClient) -> None:
    task = expert.post("/ai/tasks", json={"category": "meaning", "prompt": "x"}).json()["id"]
    assert upload(admin, f"id;answer\n{task};Ҷавоб\n").json()["detail"] == "answers_bad_ids"
    assert f"{task};" not in admin.get("/ai/tasks.csv").text


def test_rating_needs_valid_token(expert: TestClient, admin: TestClient, tasks: list[int]) -> None:
    upload(admin, f"id;answer\n{tasks[0]};x\n")
    data = {"task_id": tasks[0], "token": "0" * 32, "score": 2}
    assert expert.post("/ai/ratings", json=data).status_code == 404


def test_upload_errors_leave_nothing(admin: TestClient, tasks: list[int]) -> None:
    before = len(admin.get("/ai/results").json())
    assert upload(admin, "id;answer\nabc;x\n").json()["detail"] == "csv_bad_format"
    assert upload(admin, f"id;answer\n{tasks[0]};x\n999999999;x\n").json()["detail"] == "answers_bad_ids"
    assert len(admin.get("/ai/results").json()) == before
    assert upload(admin, f"id;answer\n{tasks[0]};x\n").status_code == 201
    assert upload(admin, f"id;answer\n{tasks[0]};x\n").json()["detail"] == "model_exists"


def test_roles(user_with_role, expert: TestClient, admin: TestClient) -> None:  # type: ignore[no-untyped-def]
    student = user_with_role("student")[0]
    for path in ("/ai/tasks", "/ai/next", "/ai/tasks.csv"):
        assert student.get(path).status_code == 403
    assert student.get("/ai/results").status_code == 200
    assert upload(expert, "id;answer\n1;x\n").status_code == 403
    assert admin.get("/ai/next").status_code == 403


def test_expert_sees_comparison_only_after_all_ratings(expert: TestClient, admin: TestClient, tasks: list[int]) -> None:
    upload(admin, f"id;answer\n{tasks[0]};x\n")
    response = expert.get("/ai/results")
    assert (response.status_code, response.json()["detail"]) == (409, "rating_in_progress")
    assert admin.get("/ai/results").status_code == 200
    rate_all(expert, 2)
    assert expert.get("/ai/results").status_code == 200
