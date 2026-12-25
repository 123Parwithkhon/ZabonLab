"""Подсчёты по словам текста. Все сравнения слов точные (utf8mb4_bin)."""

from typing import Literal

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from app.analysis import normalize, tajik_key
from app.models import Token

By = Literal["form", "lemma"]
Json = dict[str, object]


def total_words(db: Session, text_id: int) -> int:
    return db.scalar(select(func.count()).where(Token.text_id == text_id)) or 0


def frequency(db: Session, text_id: int, by: By = "form", limit: int | None = 100) -> Json:
    total = total_words(db, text_id)
    word = Token.form_lower if by == "form" else func.coalesce(Token.lemma, Token.form_lower)
    rows = db.execute(
        select(word, func.count(), func.count(Token.lemma)).where(Token.text_id == text_id).group_by(word)
    ).all()
    ordered = sorted(rows, key=lambda row: (-row[1], tajik_key(row[0])))
    items = [
        {
            "rank": rank,
            "word": row[0],
            "count": row[1],
            "per_thousand": round(row[1] * 1000 / total, 2),
            "lemma_known": by == "form" or row[2] > 0,
        }
        for rank, row in enumerate(ordered[:limit], 1)
    ]
    return {"total_words": total, "unique_words": len(rows), "items": items}


def parts_of_speech(db: Session, text_id: int) -> Json:
    rows = db.execute(
        select(Token.pos, func.count()).where(Token.text_id == text_id).group_by(Token.pos)
    ).all()
    total = sum(row[1] for row in rows)
    # «Не определено» всегда последним, каким бы большим оно ни было.
    ordered = sorted(rows, key=lambda row: (row[0] is None, -row[1]))
    items = [{"pos": row[0], "count": row[1], "percent": round(row[1] * 100 / total, 1)} for row in ordered]
    return {"total_words": total, "items": items}


def clean_query(query: str) -> str:
    return normalize(query).strip().lower()


def _matches(query: str, by: By) -> ColumnElement[bool]:
    column = Token.form_lower if by == "form" else Token.lemma
    if query.endswith("*"):
        return column.startswith(query.rstrip("*"), autoescape=True)
    return column == query


def concordance(
    db: Session, text_id: int, query: str, by: By = "form", window: int = 5, limit: int = 50, offset: int = 0
) -> Json:
    query = clean_query(query)
    where = (Token.text_id == text_id, _matches(query, by))
    total = db.scalar(select(func.count()).where(*where)) or 0
    hits = db.scalars(
        select(Token.position).where(*where).order_by(Token.position).limit(limit).offset(offset)
    ).all()
    items: list[Json] = []
    for start in range(0, len(hits), 500):
        part = hits[start : start + 500]
        near = {p for hit in part for p in range(max(hit - window, 0), hit + window + 1)}
        rows = db.execute(select(Token.position, Token.form).where(Token.text_id == text_id, Token.position.in_(near)))
        forms = {position: form for position, form in rows}
        for hit in part:
            items.append(
                {
                    "position": hit,
                    "left": " ".join(forms[p] for p in range(max(hit - window, 0), hit)),
                    "word": forms[hit],
                    "right": " ".join(forms[p] for p in range(hit + 1, hit + window + 1) if p in forms),
                }
            )
    return {"total": total, "query": query, "items": items}
