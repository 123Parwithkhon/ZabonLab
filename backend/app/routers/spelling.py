import re
from typing import Annotated, Self

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, model_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.analysis import normalize
from app.deps import CurrentUser, DbSession, require_role
from app.models import SpellingRule, SpellingWord, User
from app.schemas import LongText
from app.spelling import dictionary_hints, same_case

router = APIRouter(tags=["spelling"])
Expert = Annotated[User, Depends(require_role("expert"))]
WORD = re.compile(r"[^\W\d_]+(?:-[^\W\d_]+)*")
OneWord = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=100, pattern=r"^[^\W\d_]+(-[^\W\d_]+)*$"),
    AfterValidator(lambda word: normalize(word).lower()),
]


class RuleIn(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    explanation_tg: Annotated[LongText, Field(min_length=1)]
    explanation_ru: LongText = ""
    examples: LongText = ""
    source: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    is_active: bool = False


class RuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    explanation_tg: str
    explanation_ru: str | None
    examples: str | None
    source: str
    is_active: bool


class WordIn(BaseModel):
    wrong_form: OneWord
    correct_form: OneWord

    @model_validator(mode="after")
    def forms_differ(self) -> Self:
        if self.wrong_form == self.correct_form:
            raise ValueError("forms are the same")
        return self


class WordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    wrong_form: str
    correct_form: str


class RuleWithWords(RuleOut):
    words: list[WordOut]


class CheckIn(BaseModel):
    text: Annotated[str, Field(max_length=20_000)]


class Issue(BaseModel):
    suggestions: list[str]
    # Нет правила: подсказка только по словарю.
    rule: RuleOut | None


class Segment(BaseModel):
    text: str
    issue: Issue | None


class CheckOut(BaseModel):
    segments: list[Segment]


@router.post("/spelling/check")
def check_text(data: CheckIn, _: CurrentUser, db: DbSession) -> CheckOut:
    """Возвращает текст по частям. Сам текст на сервере не сохраняется и не исправляется."""
    text = normalize(data.text)
    matches = list(WORD.finditer(text))
    forms = {match.group().lower() for match in matches}
    checked: dict[str, tuple[list[str], SpellingRule]] = {}
    for word, rule in db.execute(
        select(SpellingWord, SpellingRule)
        .join(SpellingRule, SpellingRule.id == SpellingWord.rule_id)
        .where(SpellingWord.wrong_form.in_(forms), SpellingRule.is_active == 1, SpellingWord.checked_by.is_not(None))
        .order_by(SpellingWord.id)
    ):
        checked.setdefault(word.wrong_form, ([], rule))[0].append(word.correct_form)

    segments: list[Segment] = []
    end = 0
    for match in matches:
        form = match.group()
        suggestions, rule = checked.get(form.lower(), (dictionary_hints(form.lower()), None))
        if not suggestions:
            continue
        if match.start() > end:
            segments.append(Segment(text=text[end : match.start()], issue=None))
        issue = Issue(
            suggestions=[same_case(form, word) for word in suggestions],
            rule=RuleOut.model_validate(rule) if rule else None,
        )
        segments.append(Segment(text=form, issue=issue))
        end = match.end()
    if end < len(text):
        segments.append(Segment(text=text[end:], issue=None))
    return CheckOut(segments=segments)


@router.get("/spelling/rules")
def list_rules(user: CurrentUser, db: DbSession) -> list[RuleWithWords]:
    query = select(SpellingRule).order_by(SpellingRule.id)
    if user.role != "expert":
        query = query.where(SpellingRule.is_active == 1)
    rules = db.scalars(query).all()
    words: dict[int | None, list[WordOut]] = {}
    for word in db.scalars(select(SpellingWord).order_by(SpellingWord.id)):
        words.setdefault(word.rule_id, []).append(WordOut.model_validate(word))
    return [
        RuleWithWords(**RuleOut.model_validate(rule).model_dump(), words=words.get(rule.id, [])) for rule in rules
    ]


def _values(data: RuleIn) -> dict[str, object]:
    return {**data.model_dump(), "explanation_ru": data.explanation_ru or None, "examples": data.examples or None}


def _get_rule(db: DbSession, rule_id: int) -> SpellingRule:
    rule = db.get(SpellingRule, rule_id)
    if rule is None:
        raise HTTPException(404, "not_found")
    return rule


@router.post("/spelling/rules", status_code=201)
def create_rule(data: RuleIn, _: Expert, db: DbSession) -> dict[str, int]:
    rule = SpellingRule(**_values(data))
    db.add(rule)
    db.commit()
    return {"id": rule.id}


@router.put("/spelling/rules/{rule_id}", status_code=204)
def update_rule(rule_id: int, data: RuleIn, _: Expert, db: DbSession) -> None:
    rule = _get_rule(db, rule_id)
    for name, value in _values(data).items():
        setattr(rule, name, value)
    db.commit()


@router.post("/spelling/rules/{rule_id}/words", status_code=201)
def add_word(rule_id: int, data: WordIn, expert: Expert, db: DbSession) -> dict[str, int]:
    word = SpellingWord(rule_id=_get_rule(db, rule_id).id, checked_by=expert.id, **data.model_dump())
    db.add(word)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "word_exists") from error
    return {"id": word.id}


@router.delete("/spelling/words/{word_id}", status_code=204)
def delete_word(word_id: int, _: Expert, db: DbSession) -> None:
    word = db.get(SpellingWord, word_id)
    if word is None:
        raise HTTPException(404, "not_found")
    db.delete(word)
    db.commit()
