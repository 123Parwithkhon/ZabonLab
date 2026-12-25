from collections.abc import Sequence
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.analysis import normalize, tajik_key
from app.deps import CurrentUser, DbSession, require_role
from app.limits import check_limit
from app.models import Term, User
from app.schemas import LongText

router = APIRouter(tags=["terms"])
Author = Annotated[User, Depends(require_role("student", "teacher"))]
Expert = Annotated[User, Depends(require_role("expert"))]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
PAGE = 50


class TermIn(BaseModel):
    term_tg: Name
    term_ru: Name
    term_en: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    definition_tg: LongText = ""
    field: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    source: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""


class TermOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    term_tg: str
    term_ru: str
    term_en: str | None
    definition_tg: str | None
    field: str
    source: str | None
    status: Literal["proposed", "approved", "returned"]
    review_comment: str | None


class TermPage(BaseModel):
    total: int
    fields: list[str]
    items: list[TermOut]


class TermReview(BaseModel):
    approve: bool
    comment: LongText = ""


def _values(data: TermIn) -> dict[str, str | None]:
    values = {name: value or None for name, value in data.model_dump().items()}
    values["term_tg"] = normalize(data.term_tg)
    return values


def _check_unique(db: Session, data: TermIn, except_id: int | None = None) -> None:
    """Тот же термин в той же отрасли. Сравниваем в Python: MySQL спутал бы ӣ и и."""
    rows = db.execute(select(Term.id, Term.term_tg).where(Term.field == data.field, Term.status != "returned"))
    wanted = normalize(data.term_tg).lower()
    if any(row.id != except_id and row.term_tg.lower() == wanted for row in rows):
        raise HTTPException(409, "term_exists")


@router.get("/terms")
def search_terms(
    _: CurrentUser,
    db: DbSession,
    q: Annotated[str, Query(max_length=200)] = "",
    field: Annotated[str, Query(max_length=120)] = "",
    offset: Annotated[int, Query(ge=0)] = 0,
) -> TermPage:
    rows = db.execute(
        select(Term.id, Term.term_tg, Term.term_ru, Term.term_en, Term.field).where(Term.status == "approved")
    ).all()
    wanted = normalize(q).strip().lower()
    found = [
        row
        for row in rows
        if (not field or row.field == field)
        and any(wanted in (name or "").lower() for name in (row.term_tg, row.term_ru, row.term_en))
    ]
    # Сначала термины, которые начинаются с запроса, потом по таджикскому алфавиту.
    found.sort(key=lambda row: (not row.term_tg.lower().startswith(wanted), tajik_key(row.term_tg)))
    ids = [row.id for row in found[offset : offset + PAGE]]
    terms = {term.id: term for term in db.scalars(select(Term).where(Term.id.in_(ids)))}
    return TermPage(
        total=len(found),
        fields=sorted({row.field for row in rows}, key=tajik_key),
        items=[TermOut.model_validate(terms[i]) for i in ids if i in terms],
    )


@router.get("/terms/mine", response_model=list[TermOut])
def my_terms(user: CurrentUser, db: DbSession) -> Sequence[Term]:
    return db.scalars(select(Term).where(Term.proposed_by == user.id).order_by(Term.id.desc())).all()


@router.get("/terms/review", response_model=list[TermOut])
def terms_to_review(_: Expert, db: DbSession) -> Sequence[Term]:
    return db.scalars(select(Term).where(Term.status == "proposed").order_by(Term.id)).all()


@router.post("/terms", status_code=201)
def propose_term(data: TermIn, user: Author, db: DbSession) -> dict[str, int]:
    check_limit(db, "terms", and_(Term.proposed_by == user.id, Term.status != "approved"))
    _check_unique(db, data)
    term = Term(proposed_by=user.id, status="proposed", **_values(data))
    db.add(term)
    db.commit()
    return {"id": term.id}


@router.get("/terms/{term_id}", response_model=TermOut)
def term_details(term_id: int, user: CurrentUser, db: DbSession) -> Term:
    term = db.scalar(
        select(Term).where(
            Term.id == term_id,
            or_(Term.status == "approved", Term.proposed_by == user.id, user.role == "expert"),
        )
    )
    if term is None:
        raise HTTPException(404, "not_found")
    return term


@router.put("/terms/{term_id}", status_code=204)
def fix_term(term_id: int, data: TermIn, user: Author, db: DbSession) -> None:
    term = db.scalar(select(Term).where(Term.id == term_id, Term.proposed_by == user.id).with_for_update())
    if term is None:
        raise HTTPException(404, "not_found")
    if term.status == "approved":
        raise HTTPException(409, "term_approved")
    _check_unique(db, data, term.id)
    for name, value in _values(data).items():
        setattr(term, name, value)
    term.status = "proposed"
    db.commit()


@router.post("/terms/{term_id}/review", status_code=204)
def review_term(term_id: int, data: TermReview, expert: Expert, db: DbSession) -> None:
    """Утвердить можно предложенный термин, вернуть с комментарием ещё и ошибочно утверждённый."""
    if not data.approve and not data.comment:
        raise HTTPException(422, "comment_required")
    allowed = ["proposed"] if data.approve else ["proposed", "approved"]
    term = db.scalar(select(Term).where(Term.id == term_id).with_for_update())
    if term is None:
        raise HTTPException(404, "not_found")
    if term.status not in allowed:
        raise HTTPException(409, "already_done")
    term.status = "approved" if data.approve else "returned"
    term.review_comment = data.comment or None
    term.reviewed_by = expert.id
    db.commit()
