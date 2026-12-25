import pytest
from fastapi.testclient import TestClient

from tests.conftest import TAIL

RULE = {"title": "Пример", "explanation_tg": "Шарҳ", "explanation_ru": "Объяснение", "source": "Манбаи намунавӣ", "is_active": True}


def check(browser: TestClient, text: str) -> dict[str, list[str]]:
    segments = browser.post("/spelling/check", json={"text": text}).json()["segments"]
    assert "".join(s["text"] for s in segments) == text
    return {s["text"]: s["issue"]["suggestions"] for s in segments if s["issue"]}


@pytest.fixture
def student(user_with_role) -> TestClient:  # type: ignore[no-untyped-def]
    return user_with_role("student")[0]


@pytest.fixture
def expert(user_with_role) -> TestClient:  # type: ignore[no-untyped-def]
    return user_with_role("expert")[0]


def test_dictionary_hints_for_tajik_letters(student: TestClient) -> None:
    assert check(student, "Имруз хаво хуб аст. 🙂 ДОНИШЧУ омад.") == {
        "Имруз": ["Имрӯз"], "хаво": ["ҳаво"], "ДОНИШЧУ": ["ДОНИШҶӮ"],
    }


def test_correct_words_and_izafet_are_left_alone(student: TestClient) -> None:
    assert check(student, "Забони тоҷикӣ, китоб, кор, гул ва имрӯз.") == {}


def test_checked_word_is_explained_by_rule(student: TestClient, expert: TestClient) -> None:
    rule = expert.post("/spelling/rules", json=RULE).json()["id"]
    word = {"wrong_form": f"Калам{TAIL}", "correct_form": f"қалам{TAIL}"}
    assert expert.post(f"/spelling/rules/{rule}/words", json=word).status_code == 201
    segments = student.post("/spelling/check", json={"text": f"калам{TAIL}"}).json()["segments"]
    issue = segments[0]["issue"]
    assert issue["suggestions"] == [f"қалам{TAIL}"] and issue["rule"]["source"] == RULE["source"]
    assert rule in [r["id"] for r in student.get("/spelling/rules").json()]


def test_unchecked_rule_does_not_reach_site(student: TestClient, expert: TestClient) -> None:
    rule = expert.post("/spelling/rules", json={**RULE, "is_active": False}).json()["id"]
    expert.post(f"/spelling/rules/{rule}/words", json={"wrong_form": f"калам{TAIL}", "correct_form": f"қалам{TAIL}"})
    assert check(student, f"калам{TAIL}") == {}
    assert rule not in [r["id"] for r in student.get("/spelling/rules").json()]
    assert rule in [r["id"] for r in expert.get("/spelling/rules").json()]


def test_rule_needs_source_and_expert(student: TestClient, expert: TestClient, user_with_role) -> None:  # type: ignore[no-untyped-def]
    assert expert.post("/spelling/rules", json={**RULE, "source": " "}).status_code == 422
    for browser in (student, user_with_role("teacher")[0], user_with_role("admin")[0]):
        assert browser.post("/spelling/rules", json=RULE).status_code == 403
