import io
import zipfile

import docx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import GroupMember, StudyGroup, Text

CONTENT = "Китоб дӯсти мост. Ман китобро дӯст медорам. Дар китобхона китоб бисёр аст."


def add(browser: TestClient, **extra: object):  # type: ignore[no-untyped-def]
    data = {"title": "Пример", "content": CONTENT, **extra}
    return browser.post("/texts", data={k: v for k, v in data.items() if v is not None})


def upload(browser: TestClient, name: str, body: bytes):  # type: ignore[no-untyped-def]
    return browser.post("/texts", data={"title": "Пример"}, files={"file": (name, body)})


@pytest.fixture
def student(user_with_role) -> TestClient:  # type: ignore[no-untyped-def]
    return user_with_role("student")[0]


@pytest.fixture
def text_id(student: TestClient) -> int:
    response = add(student)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_text_is_processed(student: TestClient, text_id: int) -> None:
    text = student.get(f"/texts/{text_id}").json()
    assert (text["status"], text["word_count"], text["sentence_count"]) == ("ready", 12, 3)
    assert text["visibility"] == "private" and text["is_owner"] is True
    assert student.get(f"/texts/{text_id}/content").json() == {"content": CONTENT}


def test_frequency_counts_exact_forms(student: TestClient, text_id: int) -> None:
    result = student.get(f"/texts/{text_id}/frequency").json()
    assert result["total_words"] == 12
    assert result["items"][0] == {"rank": 1, "word": "китоб", "count": 2, "per_thousand": 166.67, "lemma_known": True}
    assert {i["word"] for i in result["items"]} >= {"дӯст", "дӯсти", "китобро", "дар"}


def test_similar_letters_are_counted_separately(student: TestClient) -> None:
    new = add(student, content="ӯ ӯ у ӣ и и и").json()["id"]
    items = student.get(f"/texts/{new}/frequency").json()["items"]
    assert {i["word"]: i["count"] for i in items} == {"и": 3, "ӯ": 2, "у": 1, "ӣ": 1}


def test_concordance_shows_word_in_context(student: TestClient, text_id: int) -> None:
    result = student.get(f"/texts/{text_id}/concordance", params={"q": "КИТОБРО", "window": 2}).json()
    assert result["total"] == 1
    assert result["items"] == [{"position": 4, "left": "мост Ман", "word": "китобро", "right": "дӯст медорам"}]


def test_concordance_star_finds_all_endings_and_percent_is_plain_text(student: TestClient, text_id: int) -> None:
    def total(q: str) -> int:
        return student.get(f"/texts/{text_id}/concordance", params={"q": q}).json()["total"]

    assert total("китоб") == 2
    assert total("китоб*") == 4
    assert total("%") == total("_итоб") == total("китоб%") == 0
    assert student.get(f"/texts/{text_id}/concordance", params={"q": " * "}).status_code == 422


def test_parts_of_speech_add_up(student: TestClient, text_id: int) -> None:
    result = student.get(f"/texts/{text_id}/pos").json()
    assert sum(i["count"] for i in result["items"]) == result["total_words"] == 12
    assert all(i["pos"] not in ("X", "WORD", "PUNCT") for i in result["items"])


@pytest.mark.parametrize("kind", ["frequency", "concordance", "pos"])
def test_csv_opens_in_excel_with_tajik_letters(student: TestClient, text_id: int, kind: str) -> None:
    response = student.get(f"/texts/{text_id}/{kind}.csv", params={"q": "дӯст*", "locale": "ru"})
    assert response.status_code == 200
    assert response.content.startswith(b"\xef\xbb\xbf")
    assert "attachment" in response.headers["content-disposition"]
    if kind != "pos":
        assert "дӯсти" in response.text


def test_txt_and_docx_upload(student: TestClient) -> None:
    document = docx.Document()
    document.add_paragraph("Ғафур китоб хонд.")
    document.add_table(1, 1).cell(0, 0).text = "Ҷадвал"
    buffer = io.BytesIO()
    document.save(buffer)
    for name, body, word in (
        ("a.docx", buffer.getvalue(), "ҷадвал"),
        ("a.txt", "\ufeffҚалам".encode(), "қалам"),
        ("b.TXT", "Қалам".encode("utf-16"), "қалам"),
    ):
        response = upload(student, name, body)
        assert response.status_code == 201, response.text
        items = student.get(f"/texts/{response.json()['id']}/frequency").json()["items"]
        assert word in [i["word"] for i in items]


def test_unreadable_files_give_clear_errors(student: TestClient) -> None:
    bomb = io.BytesIO()
    with zipfile.ZipFile(bomb, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("word/document.xml", b" " * 60_000_000)
    for name, body, status, code in (
        ("a.pdf", b"%PDF", 415, "unsupported_file"),
        ("a.txt", "Салом".encode("cp1251"), 422, "bad_encoding"),
        ("a.docx", b"not a zip", 422, "broken_docx"),
        ("bomb.docx", bomb.getvalue(), 413, "file_too_large"),
        ("big.txt", b"a" * 2_100_000, 413, "file_too_large"),
        ("empty.txt", b" \n ", 422, "empty_text"),
        ("numbers.txt", b"12 34 !", 422, "empty_text"),
    ):
        response = upload(student, name, body)
        assert (response.status_code, response.json()["detail"]) == (status, code), name
    # Браузер отправляет форму как multipart, поэтому и здесь так же.
    long = {"title": (None, "Пример"), "content": (None, "а " * 200_001)}
    assert student.post("/texts", files=long).json()["detail"] == "text_too_long"


def test_private_text_is_closed_for_others(user_with_role, text_id: int) -> None:  # type: ignore[no-untyped-def]
    for role in ("student", "teacher", "admin"):
        other = user_with_role(role)[0]
        for path in ("", "/content", "/frequency", "/pos", "/concordance?q=a", "/frequency.csv"):
            assert other.get(f"/texts/{text_id}{path}").status_code == 404
        assert other.delete(f"/texts/{text_id}").status_code == 404
        assert other.post(f"/texts/{text_id}/analyses", json={"type": "pos"}).status_code == 404
        assert text_id not in [t["id"] for t in other.get("/texts").json()]


def test_public_text_needs_source_and_license(user_with_role, student: TestClient) -> None:  # type: ignore[no-untyped-def]
    assert add(student, visibility="public").json()["detail"] == "public_needs_source"
    assert add(student, visibility="public", source="  ", license="CC0").json()["detail"] == "public_needs_source"
    new = add(student, visibility="public", source="Пример", license="CC0").json()["id"]
    other = user_with_role("student")[0]
    assert other.get(f"/texts/{new}").json()["is_owner"] is False
    assert other.delete(f"/texts/{new}").status_code == 403


def test_group_text_is_seen_only_by_group(user_with_role, db: Session) -> None:  # type: ignore[no-untyped-def]
    teacher_browser, teacher = user_with_role("teacher")
    member_browser, member = user_with_role("student")
    outsider = user_with_role("student")[0]
    group = StudyGroup(teacher_id=teacher.id, name="Пример")
    db.add(group)
    db.flush()
    db.add(GroupMember(group_id=group.id, student_id=member.id))
    db.commit()
    assert [g["id"] for g in member_browser.get("/groups/available").json()] == [group.id]
    new = add(teacher_browser, visibility="group", group_id=group.id).json()["id"]
    assert member_browser.get(f"/texts/{new}").status_code == 200
    assert outsider.get(f"/texts/{new}").status_code == 404
    assert add(outsider, visibility="group", group_id=group.id).json()["detail"] == "group_required"
    assert add(teacher_browser, visibility="group").json()["detail"] == "group_required"


def test_saved_analysis_belongs_to_its_author(user_with_role, student: TestClient, text_id: int) -> None:  # type: ignore[no-untyped-def]
    saved = student.post(f"/texts/{text_id}/analyses", json={"type": "concordance", "q": "китоб*"})
    assert saved.status_code == 201, saved.text
    analysis = student.get(f"/analyses/{saved.json()['id']}").json()
    assert analysis["result"]["total"] == 4 and analysis["params"]["q"] == "китоб*"
    assert analysis["text_title"] == "Пример"
    assert [a["id"] for a in student.get("/analyses").json()] == [saved.json()["id"]]
    assert user_with_role("student")[0].get(f"/analyses/{saved.json()['id']}").status_code == 404
    assert student.post(f"/texts/{text_id}/analyses", json={"type": "concordance"}).status_code == 422


def test_delete_removes_text(student: TestClient, text_id: int) -> None:
    assert student.delete(f"/texts/{text_id}").status_code == 204
    assert student.get(f"/texts/{text_id}").status_code == 404


def test_failed_processing_is_shown_and_can_be_repeated(
    student: TestClient, monkeypatch: pytest.MonkeyPatch, db: Session
) -> None:
    from app import processing

    def broken(_: str) -> list[object]:
        raise RuntimeError("boom")

    with monkeypatch.context() as patch:
        patch.setattr(processing, "extract_words", broken)
        new = add(student).json()["id"]
    assert student.get(f"/texts/{new}").json()["status"] == "error"
    assert student.get(f"/texts/{new}/frequency").status_code == 409
    assert student.post(f"/texts/{new}/reprocess").status_code == 202
    db.expire_all()
    assert db.get_one(Text, new).status == "ready"


def test_owner_changes_visibility_and_details(student: TestClient, text_id: int, user_with_role) -> None:  # type: ignore[no-untyped-def]
    other = user_with_role("student")[0]
    path, data = f"/texts/{text_id}", {"title": " Номи нав ", "visibility": "public"}
    assert student.put(path, json=data).json()["detail"] == "public_needs_source"
    assert student.put(path, json={"title": "x", "visibility": "group", "group_id": 1}).json()["detail"] == "group_required"
    data |= {"source": "Манбаъ", "license": "Пример", "year": 1950, "author": " "}
    assert other.put(path, json=data).status_code == 404
    assert student.put(path, json=data).status_code == 204
    text = other.get(path).json()
    assert (text["title"], text["year"], text["author"], text["word_count"]) == ("Номи нав", 1950, None, 12)
    assert other.put(path, json=data).status_code == 403
    assert student.put(path, json={"title": "x", "visibility": "private"}).status_code == 204
    assert other.get(path).status_code == 404
