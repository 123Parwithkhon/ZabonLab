from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import settings

WAV = b"RIFF\x24\x00\x00\x00WAVEfmt " + b"\x00" * 100


@pytest.fixture(autouse=True)
def storage(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setattr(settings, "storage_dir", tmp_path)
    return tmp_path


@pytest.fixture
def student(user_with_role) -> TestClient:  # type: ignore[no-untyped-def]
    return user_with_role("student")[0]


@pytest.fixture
def expert(user_with_role) -> TestClient:  # type: ignore[no-untyped-def]
    return user_with_role("expert")[0]


def add(browser: TestClient, body: bytes = WAV, consent: bool = True, submit: bool = True):  # type: ignore[no-untyped-def]
    region = browser.get("/regions").json()[0]["id"]
    data = {"region_id": region, "transcript": "Матн", "consent": consent, "submit": submit}
    return browser.post("/recordings", data=data, files={"file": ("../../evil.wav", body)})


def test_published_only_after_review(student: TestClient, expert: TestClient, user_with_role) -> None:  # type: ignore[no-untyped-def]
    recording = add(student).json()["id"]
    other = user_with_role("student")[0]
    for path in ("", "/audio"):
        assert other.get(f"/recordings/{recording}{path}").status_code == 404
        assert student.get(f"/recordings/{recording}{path}").status_code == 200
    assert student.post(f"/recordings/{recording}/review", json={"publish": True}).status_code == 403
    assert expert.post(f"/recordings/{recording}/review", json={"publish": True}).status_code == 204
    assert other.get(f"/recordings/{recording}/audio").content == WAV
    assert recording in [r["id"] for r in other.get("/recordings").json()]
    assert "uploaded_by" not in other.get(f"/recordings/{recording}").json()


def test_audio_needs_login(new_client, student: TestClient, expert: TestClient) -> None:  # type: ignore[no-untyped-def]
    recording = add(student).json()["id"]
    expert.post(f"/recordings/{recording}/review", json={"publish": True})
    assert new_client().get(f"/recordings/{recording}/audio").status_code == 401


def test_no_consent_no_review(student: TestClient, expert: TestClient) -> None:
    assert add(student, consent=False).json()["detail"] == "consent_required"
    draft = add(student, consent=False, submit=False).json()["id"]
    assert expert.get(f"/recordings/{draft}").status_code == 404
    assert expert.post(f"/recordings/{draft}/review", json={"publish": True}).status_code == 404
    region = student.get("/regions").json()[0]["id"]
    change = {"region_id": region, "consent": False, "submit": True}
    assert student.put(f"/recordings/{draft}", json=change).json()["detail"] == "consent_required"
    assert student.put(f"/recordings/{draft}", json={**change, "consent": True}).status_code == 204
    assert draft in [r["id"] for r in expert.get("/recordings/review").json()]


def test_only_audio_is_stored_under_safe_name(student: TestClient, storage: Path) -> None:
    assert add(student, b"<html>").json()["detail"] == "unsupported_audio"
    assert list(storage.rglob("*.*")) == []
    add(student)
    files = [p for p in storage.rglob("*") if p.is_file()]
    assert len(files) == 1 and files[0].suffix == ".wav" and "evil" not in files[0].name


def test_owner_can_withdraw_even_published(student: TestClient, expert: TestClient, storage: Path) -> None:
    recording = add(student).json()["id"]
    expert.post(f"/recordings/{recording}/review", json={"publish": True})
    assert expert.delete(f"/recordings/{recording}").status_code == 403
    assert student.delete(f"/recordings/{recording}").status_code == 204
    assert [p for p in storage.rglob("*") if p.is_file()] == []


def test_dialect_words(student: TestClient, expert: TestClient, user_with_role) -> None:  # type: ignore[no-untyped-def]
    recording = add(student).json()["id"]
    path = f"/recordings/{recording}/words"
    word = {"word": "Пример", "literary_form": "намуна"}
    assert user_with_role("student")[0].post(path, json=word).status_code == 404
    assert expert.post(path, json=word).status_code == 201
    words = student.get(f"/recordings/{recording}").json()["words"]
    assert [w["literary_form"] for w in words] == ["намуна"]
    expert.post(f"/recordings/{recording}/review", json={"publish": True})
    assert student.post(path, json=word).status_code == 403
    assert expert.delete(f"{path}/{words[0]['id']}").status_code == 204


def test_map_counts_only_published(student: TestClient, expert: TestClient) -> None:
    def count() -> int:
        return sum(r["recordings"] for r in student.get("/regions").json())

    before = count()
    recording = add(student).json()["id"]
    assert count() == before
    expert.post(f"/recordings/{recording}/review", json={"publish": True})
    assert count() == before + 1
