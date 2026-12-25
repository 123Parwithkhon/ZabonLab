import logging
from collections.abc import Sequence
from pathlib import Path
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.analysis import normalize
from app.config import settings
from app.deps import CurrentUser, DbSession, require_role
from app.limits import check_limit
from app.models import DialectWord, Recording, Region, User
from app.schemas import LongText

router = APIRouter(tags=["dialects"])
Uploader = Annotated[User, Depends(require_role("student", "teacher"))]
Expert = Annotated[User, Depends(require_role("expert"))]
AgeGroup = Literal["18-30", "31-50", "51-70", "71+"]
MAX_AUDIO_BYTES = 20_000_000
MEDIA_TYPES = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".webm": "audio/webm",
    ".m4a": "audio/mp4",
}


class RegionOut(BaseModel):
    id: int
    name_tg: str
    name_ru: str
    latitude: float
    longitude: float
    recordings: int


class DialectWordIn(BaseModel):
    word: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    literary_form: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] = ""
    meaning: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""


class DialectWordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    word: str
    literary_form: str | None
    meaning: str | None


class RecordingBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    region_id: int
    speaker_age_group: AgeGroup | None
    status: Literal["draft", "review", "published", "rejected"]


class RecordingDetails(RecordingBrief):
    transcript: str | None
    consent_confirmed: bool
    is_owner: bool
    can_edit_words: bool
    words: list[DialectWordOut]


class RecordingChange(BaseModel):
    region_id: int
    transcript: LongText = ""
    speaker_age_group: AgeGroup | None = None
    consent: bool = False
    submit: bool = False


class RecordingReview(BaseModel):
    publish: bool
    transcript: LongText | None = None


def _audio_extension(head: bytes) -> str:
    """Смотрим на содержимое: названию файла верить нельзя."""
    if head.startswith(b"RIFF") and head[8:12] == b"WAVE":
        return ".wav"
    if head.startswith(b"ID3") or (len(head) > 1 and head[0] == 0xFF and head[1] & 0xE6 in (0xE2, 0xE4, 0xE6)):
        return ".mp3"
    if head.startswith(b"OggS"):
        return ".ogg"
    if head.startswith(b"\x1a\x45\xdf\xa3"):
        return ".webm"
    if head[4:8] == b"ftyp":
        return ".m4a"
    raise HTTPException(415, "unsupported_audio")


def _get_visible(db: Session, user: User, recording_id: int) -> Recording:
    visible = or_(
        Recording.status == "published",
        Recording.uploaded_by == user.id,
        and_(Recording.status == "review", user.role == "expert"),
    )
    recording = db.scalar(select(Recording).where(Recording.id == recording_id, visible))
    if recording is None:
        raise HTTPException(404, "not_found")
    return recording


def _get_own(db: Session, user: User, recording_id: int) -> Recording:
    recording = _get_visible(db, user, recording_id)
    if recording.uploaded_by != user.id:
        raise HTTPException(403, "forbidden")
    return recording


def _can_edit_words(recording: Recording, user: User) -> bool:
    if user.role == "expert":
        return recording.status in ("review", "published")
    return recording.uploaded_by == user.id and recording.status != "published"


def _apply(db: Session, recording: Recording, data: RecordingChange) -> None:
    if data.submit and not data.consent:
        raise HTTPException(422, "consent_required")
    if db.get(Region, data.region_id) is None:
        raise HTTPException(422, "invalid_form")
    recording.region_id = data.region_id
    recording.transcript = data.transcript or None
    recording.speaker_age_group = data.speaker_age_group
    recording.consent_confirmed = data.consent
    recording.status = "review" if data.submit else "draft"


@router.get("/regions")
def list_regions(_: CurrentUser, db: DbSession) -> list[RegionOut]:
    counts = {
        row[0]: row[1]
        for row in db.execute(
            select(Recording.region_id, func.count())
            .where(Recording.status == "published")
            .group_by(Recording.region_id)
        )
    }
    return [
        RegionOut(
            id=r.id,
            name_tg=r.name_tg,
            name_ru=r.name_ru,
            latitude=float(r.latitude),
            longitude=float(r.longitude),
            recordings=counts.get(r.id, 0),
        )
        for r in db.scalars(select(Region).order_by(Region.id))
    ]


@router.get("/recordings", response_model=list[RecordingBrief])
def published_recordings(_: CurrentUser, db: DbSession) -> Sequence[Recording]:
    query = select(Recording).where(Recording.status == "published").order_by(Recording.id.desc()).limit(500)
    return db.scalars(query).all()


@router.get("/recordings/mine", response_model=list[RecordingBrief])
def my_recordings(user: CurrentUser, db: DbSession) -> Sequence[Recording]:
    return db.scalars(select(Recording).where(Recording.uploaded_by == user.id).order_by(Recording.id.desc())).all()


@router.get("/recordings/review", response_model=list[RecordingBrief])
def recordings_to_review(_: Expert, db: DbSession) -> Sequence[Recording]:
    return db.scalars(select(Recording).where(Recording.status == "review").order_by(Recording.id)).all()


@router.post("/recordings", status_code=201)
def add_recording(
    user: Uploader,
    db: DbSession,
    file: UploadFile,
    region_id: Annotated[int, Form()],
    transcript: Annotated[str, Form(max_length=20_000)] = "",
    speaker_age_group: Annotated[AgeGroup | None, Form()] = None,
    consent: Annotated[bool, Form()] = False,
    submit: Annotated[bool, Form()] = False,
) -> dict[str, int]:
    check_limit(db, "recordings", Recording.uploaded_by == user.id)
    recording = Recording(uploaded_by=user.id)
    change = RecordingChange(
        region_id=region_id,
        transcript=transcript,
        speaker_age_group=speaker_age_group,
        consent=consent,
        submit=submit,
    )
    _apply(db, recording, change)
    body = file.file.read(MAX_AUDIO_BYTES + 1)
    if len(body) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "audio_too_large")
    name = f"recordings/{uuid4().hex}{_audio_extension(body[:16])}"
    path = settings.storage_dir / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body)
    recording.audio_path = name
    db.add(recording)
    try:
        db.commit()
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return {"id": recording.id}


@router.get("/recordings/{recording_id}")
def recording_details(recording_id: int, user: CurrentUser, db: DbSession) -> RecordingDetails:
    recording = _get_visible(db, user, recording_id)
    words = db.scalars(select(DialectWord).where(DialectWord.recording_id == recording.id).order_by(DialectWord.id))
    return RecordingDetails(
        **RecordingBrief.model_validate(recording).model_dump(),
        transcript=recording.transcript,
        consent_confirmed=bool(recording.consent_confirmed),
        is_owner=recording.uploaded_by == user.id,
        can_edit_words=_can_edit_words(recording, user),
        words=[DialectWordOut.model_validate(word) for word in words],
    )


@router.get("/recordings/{recording_id}/audio")
def recording_audio(recording_id: int, user: CurrentUser, db: DbSession) -> FileResponse:
    path: Path = settings.storage_dir / _get_visible(db, user, recording_id).audio_path
    if not path.is_file():
        raise HTTPException(404, "not_found")
    headers = {"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"}
    return FileResponse(path, media_type=MEDIA_TYPES[path.suffix], headers=headers)


@router.put("/recordings/{recording_id}", status_code=204)
def change_recording(recording_id: int, data: RecordingChange, user: Uploader, db: DbSession) -> None:
    recording = _get_own(db, user, recording_id)
    if recording.status not in ("draft", "rejected"):
        raise HTTPException(409, "already_submitted")
    _apply(db, recording, data)
    db.commit()


@router.delete("/recordings/{recording_id}", status_code=204)
def delete_recording(recording_id: int, user: CurrentUser, db: DbSession) -> None:
    """Удалить можно и опубликованную запись: говорящий вправе отозвать согласие."""
    recording = _get_own(db, user, recording_id)
    path = settings.storage_dir / recording.audio_path
    db.delete(recording)
    db.commit()
    try:
        path.unlink(missing_ok=True)
    except OSError:
        logging.getLogger("uvicorn.error").exception("Файл записи не удалён, удалите его вручную: %s", path)


@router.post("/recordings/{recording_id}/review", status_code=204)
def review_recording(recording_id: int, data: RecordingReview, expert: Expert, db: DbSession) -> None:
    recording = _get_visible(db, expert, recording_id)
    if data.publish and recording.status != "review":
        raise HTTPException(409, "already_done")
    if data.transcript is not None:
        recording.transcript = data.transcript or None
    recording.status = "published" if data.publish else "rejected"
    recording.reviewed_by = expert.id
    db.commit()


@router.post("/recordings/{recording_id}/words", status_code=201)
def add_word(recording_id: int, data: DialectWordIn, user: CurrentUser, db: DbSession) -> dict[str, int]:
    recording = _get_visible(db, user, recording_id)
    if not _can_edit_words(recording, user):
        raise HTTPException(403, "forbidden")
    word = DialectWord(
        recording_id=recording.id,
        word=normalize(data.word),
        literary_form=normalize(data.literary_form) or None,
        meaning=data.meaning or None,
    )
    db.add(word)
    db.commit()
    return {"id": word.id}


@router.delete("/recordings/{recording_id}/words/{word_id}", status_code=204)
def delete_word(recording_id: int, word_id: int, user: CurrentUser, db: DbSession) -> None:
    recording = _get_visible(db, user, recording_id)
    if not _can_edit_words(recording, user):
        raise HTTPException(403, "forbidden")
    word = db.scalar(select(DialectWord).where(DialectWord.id == word_id, DialectWord.recording_id == recording.id))
    if word is None:
        raise HTTPException(404, "not_found")
    db.delete(word)
    db.commit()
