from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, Query, Response, UploadFile
from sqlalchemy import Row, func, select
from sqlalchemy.orm import Session

from app import stats
from app.access import get_own_text, get_ready_text, get_visible_text, my_group_ids, visible_analyses, visible_texts
from app.analysis import has_letters, normalize
from app.csv_export import csv_response
from app.db import get_session_factory
from app.deps import CurrentUser, DbSession
from app.files import MAX_FILE_BYTES, read_text_file
from app.limits import check_limit
from app.models import Analysis, Submission, Text, Token, User
from app.processing import SessionFactory, process_text
from app.schemas import AnalysisBrief, AnalysisIn, AnalysisOut, Locale, TextEdit, TextOut, Visibility

# Меньше 1 МБ в UTF-8: столько фреймворк принимает в одном поле формы.
MAX_CHARS = 400_000
MAX_CSV_LINES = 5000
SAVED_ITEMS = 200

router = APIRouter(tags=["texts"])
Factory = Annotated[SessionFactory, Depends(get_session_factory)]
Search = Annotated[str, Query(max_length=100, pattern=r"[^\s*]")]



def _check_access(
    db: Session, user: User, visibility: str, group_id: int | None, source: str, license: str
) -> int | None:
    """Возвращает группу, которую нужно записать у текста."""
    if visibility == "public" and not (source and license):
        raise HTTPException(422, "public_needs_source")
    if visibility != "group":
        return None
    if group_id is None or group_id not in db.scalars(my_group_ids(user)).all():
        raise HTTPException(422, "group_required")
    return group_id


def _to_out(text: Text, user: User, words: int, sentences: int) -> TextOut:
    return TextOut(
        id=text.id,
        title=text.title,
        author=text.author,
        genre=text.genre,
        year=text.year,
        source=text.source,
        license=text.license,
        visibility=text.visibility,
        group_id=text.group_id if text.owner_id == user.id else None,
        status=text.status,
        is_owner=text.owner_id == user.id,
        word_count=words,
        sentence_count=sentences,
    )


@router.get("/texts")
def list_texts(user: CurrentUser, db: DbSession) -> list[TextOut]:
    texts = db.scalars(select(Text).where(visible_texts(user)).order_by(Text.id.desc()).limit(200)).all()
    counts = {
        row[0]: (row[1] + 1, row[2] + 1)
        for row in db.execute(
            select(Token.text_id, func.max(Token.position), func.max(Token.sentence_index))
            .where(Token.text_id.in_([text.id for text in texts]))
            .group_by(Token.text_id)
        )
    }
    return [_to_out(text, user, *counts.get(text.id, (0, 0))) for text in texts]


@router.post("/texts", status_code=201)
def create_text(
    user: CurrentUser,
    db: DbSession,
    tasks: BackgroundTasks,
    factory: Factory,
    title: Annotated[str, Form(max_length=250, pattern=r"\S")],
    content: Annotated[str, Form()] = "",
    file: UploadFile | None = None,
    visibility: Annotated[Visibility, Form()] = "private",
    group_id: Annotated[int | None, Form()] = None,
    author: Annotated[str, Form(max_length=200)] = "",
    genre: Annotated[str, Form(max_length=80)] = "",
    year: Annotated[int | None, Form(ge=1, le=2100)] = None,
    source: Annotated[str, Form(max_length=500)] = "",
    license: Annotated[str, Form(max_length=200)] = "",
) -> dict[str, int]:
    check_limit(db, "texts", Text.owner_id == user.id)
    if file is not None and file.filename:
        content = read_text_file(file.filename, file.file.read(MAX_FILE_BYTES + 1))
    content = normalize(content.replace("\x00", "")).strip()
    if not has_letters(content):
        raise HTTPException(422, "empty_text")
    if len(content) > MAX_CHARS:
        raise HTTPException(422, "text_too_long")
    source, license = source.strip(), license.strip()
    group_id = _check_access(db, user, visibility, group_id, source, license)
    text = Text(
        owner_id=user.id,
        group_id=group_id,
        title=title.strip(),
        author=author.strip() or None,
        genre=genre.strip() or None,
        year=year,
        source=source or None,
        license=license or None,
        content=content,
        visibility=visibility,
    )
    db.add(text)
    db.commit()
    tasks.add_task(process_text, text.id, factory)
    return {"id": text.id}


@router.get("/texts/{text_id}")
def text_info(text_id: int, user: CurrentUser, db: DbSession) -> TextOut:
    text = get_visible_text(db, user, text_id)
    position, sentence = db.execute(
        select(func.max(Token.position), func.max(Token.sentence_index)).where(Token.text_id == text.id)
    ).one()
    return _to_out(text, user, 0 if position is None else position + 1, 0 if sentence is None else sentence + 1)


@router.put("/texts/{text_id}", status_code=204)
def change_text(text_id: int, data: TextEdit, user: CurrentUser, db: DbSession) -> None:
    text = get_own_text(db, user, text_id)
    text.group_id = _check_access(db, user, data.visibility, data.group_id, data.source, data.license)
    text.visibility = data.visibility
    text.title = data.title
    text.author = data.author or None
    text.genre = data.genre or None
    text.year = data.year
    text.source = data.source or None
    text.license = data.license or None
    db.commit()


@router.get("/texts/{text_id}/content")
def text_content(text_id: int, user: CurrentUser, db: DbSession) -> dict[str, str]:
    return {"content": get_visible_text(db, user, text_id).content}


@router.post("/texts/{text_id}/reprocess", status_code=202)
def reprocess(text_id: int, user: CurrentUser, db: DbSession, tasks: BackgroundTasks, factory: Factory) -> None:
    text = get_own_text(db, user, text_id)
    if text.status != "error":
        raise HTTPException(409, "text_not_failed")
    text.status = "new"
    db.commit()
    tasks.add_task(process_text, text.id, factory)


@router.delete("/texts/{text_id}", status_code=204)
def delete_text(text_id: int, user: CurrentUser, db: DbSession) -> None:
    text = get_own_text(db, user, text_id)
    # Вместе с текстом удалились бы результаты, которые уже сданы преподавателю.
    sent = (
        select(Submission.id)
        .join(Analysis, Analysis.id == Submission.analysis_id)
        .where(Analysis.text_id == text.id, Submission.status != "draft")
    )
    if db.scalar(sent.limit(1)):
        raise HTTPException(409, "text_in_use")
    db.delete(text)
    db.commit()


@router.get("/texts/{text_id}/frequency")
def text_frequency(
    text_id: int,
    user: CurrentUser,
    db: DbSession,
    by: stats.By = "form",
    limit: Annotated[int, Query(ge=1, le=1000)] = 100,
) -> stats.Json:
    return stats.frequency(db, get_ready_text(db, user, text_id).id, by, limit)


@router.get("/texts/{text_id}/concordance")
def text_concordance(
    text_id: int,
    q: Search,
    user: CurrentUser,
    db: DbSession,
    by: stats.By = "form",
    window: Annotated[int, Query(ge=1, le=10)] = 5,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> stats.Json:
    return stats.concordance(db, get_ready_text(db, user, text_id).id, q, by, window, limit, offset)


@router.get("/texts/{text_id}/pos")
def text_pos(text_id: int, user: CurrentUser, db: DbSession) -> stats.Json:
    return stats.parts_of_speech(db, get_ready_text(db, user, text_id).id)


@router.get("/texts/{text_id}/frequency.csv")
def frequency_csv(
    text_id: int, user: CurrentUser, db: DbSession, by: stats.By = "form", locale: Locale = "tg"
) -> Response:
    result = stats.frequency(db, get_ready_text(db, user, text_id).id, by, None)
    return csv_response(
        "frequency", locale, ([i["rank"], i["word"], i["count"], i["per_thousand"]] for i in result["items"])
    )


@router.get("/texts/{text_id}/concordance.csv")
def concordance_csv(
    text_id: int, q: Search, user: CurrentUser, db: DbSession, by: stats.By = "form", locale: Locale = "tg"
) -> Response:
    result = stats.concordance(db, get_ready_text(db, user, text_id).id, q, by, limit=MAX_CSV_LINES)
    return csv_response(
        "concordance", locale, ([i["left"], i["word"], i["right"], i["position"] + 1] for i in result["items"])
    )


@router.get("/texts/{text_id}/pos.csv")
def pos_csv(text_id: int, user: CurrentUser, db: DbSession, locale: Locale = "tg") -> Response:
    result = stats.parts_of_speech(db, get_ready_text(db, user, text_id).id)
    return csv_response("pos", locale, ([i["pos"] or "?", i["count"], i["percent"]] for i in result["items"]))


@router.post("/texts/{text_id}/analyses", status_code=201)
def save_analysis(text_id: int, data: AnalysisIn, user: CurrentUser, db: DbSession) -> dict[str, int]:
    """Результат считает сервер, поэтому студент не может прислать придуманные числа."""
    text = get_ready_text(db, user, text_id)
    check_limit(db, "analyses", Analysis.user_id == user.id)
    params: stats.Json = {}
    if data.type == "frequency":
        params = {"by": data.by}
        result = stats.frequency(db, text.id, data.by, SAVED_ITEMS)
    elif data.type == "concordance":
        params = {"by": data.by, "q": stats.clean_query(data.q)}
        result = stats.concordance(db, text.id, data.q, data.by, limit=SAVED_ITEMS)
    else:
        result = stats.parts_of_speech(db, text.id)
    analysis = Analysis(text_id=text.id, user_id=user.id, type=data.type, params=params, result=result)
    db.add(analysis)
    db.commit()
    return {"id": analysis.id}


@router.get("/analyses", response_model=list[AnalysisBrief])
def my_analyses(user: CurrentUser, db: DbSession) -> Sequence[Row[tuple[object, ...]]]:
    return db.execute(
        select(
            Analysis.id,
            Analysis.text_id,
            Text.title.label("text_title"),
            Analysis.type,
            Analysis.params,
            Analysis.created_at,
        )
        .join(Text, Text.id == Analysis.text_id)
        .where(Analysis.user_id == user.id)
        .order_by(Analysis.id.desc())
        .limit(100)
    ).mappings().all()


@router.get("/analyses/{analysis_id}")
def analysis_details(analysis_id: int, user: CurrentUser, db: DbSession) -> AnalysisOut:
    row = db.execute(
        select(Analysis, Text.title)
        .join(Text, Text.id == Analysis.text_id)
        .where(Analysis.id == analysis_id, visible_analyses(user))
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "not_found")
    analysis, title = row
    return AnalysisOut(
        id=analysis.id,
        text_id=analysis.text_id,
        text_title=title,
        type=analysis.type,
        params=analysis.params,
        created_at=analysis.created_at,
        result=analysis.result,
    )
