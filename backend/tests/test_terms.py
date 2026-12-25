import pytest
from fastapi.testclient import TestClient

from tests.conftest import TAIL

TERM = {"term_tg": f"Пойгоҳи додаҳо {TAIL}", "term_ru": "База данных", "term_en": "Database", "field": "Пример"}


@pytest.fixture
def people(user_with_role) -> dict[str, TestClient]:  # type: ignore[no-untyped-def]
    return {role: user_with_role(role)[0] for role in ("student", "teacher", "expert", "admin")}


def propose(people: dict[str, TestClient], **extra: object) -> int:
    response = people["teacher"].post("/terms", json={**TERM, **extra})
    assert response.status_code == 201, response.text
    return response.json()["id"]


def found(browser: TestClient, **params: str) -> list[int]:
    return [t["id"] for t in browser.get("/terms", params=params).json()["items"]]


def test_term_is_public_only_after_approval(people: dict[str, TestClient]) -> None:
    term = propose(people)
    assert term not in found(people["student"], q="пойгоҳ")
    assert people["student"].get(f"/terms/{term}").status_code == 404
    assert people["expert"].post(f"/terms/{term}/review", json={"approve": True}).status_code == 204
    assert term in found(people["student"], q="ПОЙГОҲ")
    assert term in found(people["student"], q="данных") and term in found(people["student"], q="database")
    assert term in found(people["student"], field="Пример")
    assert term not in found(people["student"], q="пойгох")


def test_only_expert_reviews(people: dict[str, TestClient]) -> None:
    term = propose(people)
    for role in ("student", "teacher", "admin"):
        assert people[role].post(f"/terms/{term}/review", json={"approve": True}).status_code == 403
        assert people[role].get("/terms/review").status_code == 403
    assert term in [t["id"] for t in people["expert"].get("/terms/review").json()]


def test_returned_term_is_fixed_and_sent_again(people: dict[str, TestClient]) -> None:
    term = propose(people)
    review = f"/terms/{term}/review"
    assert people["expert"].post(review, json={"approve": False}).json()["detail"] == "comment_required"
    assert people["expert"].post(review, json={"approve": False, "comment": "Манбаъ?"}).status_code == 204
    mine = people["teacher"].get(f"/terms/{term}").json()
    assert (mine["status"], mine["review_comment"]) == ("returned", "Манбаъ?")
    assert people["student"].put(f"/terms/{term}", json=TERM).status_code == 404
    assert people["teacher"].put(f"/terms/{term}", json={**TERM, "source": "Луғат"}).status_code == 204
    assert people["teacher"].get(f"/terms/{term}").json()["status"] == "proposed"


def test_approved_term_is_not_changed_by_author(people: dict[str, TestClient]) -> None:
    term = propose(people)
    people["expert"].post(f"/terms/{term}/review", json={"approve": True})
    assert people["teacher"].put(f"/terms/{term}", json=TERM).status_code == 409


def test_author_cannot_approve_through_form(people: dict[str, TestClient]) -> None:
    term = propose(people, status="approved", reviewed_by=1)
    assert people["teacher"].get(f"/terms/{term}").json()["status"] == "proposed"


def test_same_term_is_not_proposed_twice(people: dict[str, TestClient]) -> None:
    propose(people)
    again = people["student"].post("/terms", json={**TERM, "term_tg": f"пойгоҳи додаҳо {TAIL}"})
    assert (again.status_code, again.json()["detail"]) == (409, "term_exists")
