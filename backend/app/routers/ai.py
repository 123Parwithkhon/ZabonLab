import hashlib
import hmac
from collections.abc import Sequence
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.csv_export import csv_response
from app.csv_import import read_csv
from app.deps import CurrentUser, DbSession, require_role
from app.models import AiAnswer, AiModel, AiRating, AiTask, User
from app.schemas import LongText

router = APIRouter(tags=["ai"])
Expert = Annotated[User, Depends(require_role("expert"))]
Admin = Annotated[User, Depends(require_role("admin"))]
Staff = Annotated[User, Depends(require_role("expert", "admin"))]
ModelName = Annotated[str, Form(max_length=100, pattern=r"\S")]
Category = Literal["grammar", "translation", "meaning"]


class TaskIn(BaseModel):
    category: Category
    prompt: Annotated[LongText, Field(min_length=1)]
    reference_answer: LongText = ""


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category: Category
    prompt: str
    reference_answer: str | None
    is_approved: bool


class BlindAnswer(BaseModel):
    """Здесь нет ни модели, ни номера ответа: по номеру можно было бы угадать, что ответы из одной загрузки."""

    task_id: int
    token: str
    category: Category
    prompt: str
    reference_answer: str | None
    answer: str


class NextOut(BaseModel):
    left: int
    item: BlindAnswer | None


class RatingIn(BaseModel):
    task_id: int
    token: str = Field(max_length=64)
    score: int = Field(ge=0, le=2)
    comment: LongText = ""


class ModelResult(BaseModel):
    id: int
    name: str
    version: str
    tested_at: date
    answers: int
    ratings: int
    wrong: int
    partial: int
    right: int
    by_category: dict[Category, dict[Literal["wrong", "partial", "right"], int]]


def _token(answer_id: int, expert: User) -> str:
    message = f"ai:{answer_id}:{expert.id}".encode()
    return hmac.new(settings.secret_key.encode(), message, hashlib.sha256).hexdigest()[:32]


@router.get("/ai/tasks", response_model=list[TaskOut])
def list_tasks(_: Staff, db: DbSession) -> Sequence[AiTask]:
    return db.scalars(select(AiTask).order_by(AiTask.is_approved, AiTask.id.desc())).all()


def _add_task(db: Session, data: TaskIn, author: User) -> AiTask:
    task = AiTask(
        category=data.category,
        prompt=data.prompt,
        reference_answer=data.reference_answer or None,
        author_id=author.id,
    )
    db.add(task)
    return task


@router.post("/ai/tasks", status_code=201)
def create_task(data: TaskIn, user: Staff, db: DbSession) -> dict[str, int]:
    task = _add_task(db, data, user)
    db.commit()
    return {"id": task.id}


@router.post("/ai/tasks/import", status_code=201)
def import_tasks(file: UploadFile, user: Staff, db: DbSession) -> dict[str, list[int]]:
    try:
        rows = [
            TaskIn.model_validate(
                {"category": r["category"], "prompt": r["prompt"], "reference_answer": r["reference"]}
            )
            for r in read_csv(file, ["category", "prompt", "reference"])
        ]
    except ValidationError as error:
        raise HTTPException(422, "csv_bad_format") from error
    tasks = [_add_task(db, row, user) for row in rows]
    db.commit()
    return {"ids": [task.id for task in tasks]}


@router.get("/ai/tasks.csv")
def tasks_csv(_: Admin, db: DbSession) -> Response:
    """Задания, которые нужно задать модели. Образцового ответа здесь нет, чтобы он не попал в запрос."""
    rows = db.execute(select(AiTask.id, AiTask.category, AiTask.prompt).where(AiTask.is_approved == 1))
    return csv_response("ai_tasks", "ru", [tuple(row) for row in rows])


@router.post("/ai/tasks/{task_id}/approve", status_code=204)
def approve_task(task_id: int, _: Expert, db: DbSession) -> None:
    task = db.get(AiTask, task_id)
    if task is None:
        raise HTTPException(404, "not_found")
    task.is_approved = True
    db.commit()


@router.delete("/ai/tasks/{task_id}", status_code=204)
def delete_task(task_id: int, _: Staff, db: DbSession) -> None:
    task = db.get(AiTask, task_id)
    if task is None:
        raise HTTPException(404, "not_found")
    if task.is_approved:
        raise HTTPException(409, "task_approved")
    db.delete(task)
    db.commit()


@router.post("/ai/models", status_code=201)
def upload_answers(
    _: Admin,
    db: DbSession,
    name: ModelName,
    version: ModelName,
    tested_at: Annotated[date, Form()],
    file: UploadFile,
) -> dict[str, int]:
    answers: dict[int, str] = {}
    for row in read_csv(file, ["id", "answer"]):
        if not row["id"].isdecimal() or len(row["id"]) > 9 or not row["answer"] or len(row["answer"]) > 20_000 or int(row["id"]) in answers:
            raise HTTPException(422, "csv_bad_format")
        answers[int(row["id"])] = row["answer"]
    known = db.scalars(select(AiTask.id).where(AiTask.id.in_(answers), AiTask.is_approved == 1)).all()
    if len(known) != len(answers):
        raise HTTPException(422, "answers_bad_ids")
    model = AiModel(name=name.strip(), version=version.strip(), tested_at=tested_at)
    db.add(model)
    try:
        db.flush()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "model_exists") from error
    db.add_all(AiAnswer(task_id=task, model_id=model.id, answer=answer) for task, answer in answers.items())
    db.commit()
    return {"id": model.id, "count": len(answers)}


@router.delete("/ai/models/{model_id}", status_code=204)
def delete_model(model_id: int, _: Admin, db: DbSession) -> None:
    """Только ошибочную загрузку: оценённую модель удалить нельзя, иначе пропадёт работа филологов."""
    model = db.get(AiModel, model_id)
    if model is None:
        raise HTTPException(404, "not_found")
    rated = select(AiRating.id).join(AiAnswer, AiAnswer.id == AiRating.answer_id).where(AiAnswer.model_id == model_id)
    if db.scalar(rated.limit(1)):
        raise HTTPException(409, "model_rated")
    db.delete(model)
    db.commit()


def _left(db: Session, expert: User) -> Sequence[int]:
    rated = select(AiRating.answer_id).where(AiRating.expert_id == expert.id)
    return db.scalars(select(AiAnswer.id).where(AiAnswer.id.not_in(rated))).all()


@router.get("/ai/next")
def next_answer(expert: Expert, db: DbSession) -> NextOut:
    left = _left(db, expert)
    if not left:
        return NextOut(left=0, item=None)
    # Порядок у каждого эксперта свой и не связан с моделью.
    chosen = min(left, key=lambda answer_id: _token(answer_id, expert))
    answer, task = db.execute(
        select(AiAnswer, AiTask).join(AiTask, AiTask.id == AiAnswer.task_id).where(AiAnswer.id == chosen)
    ).one()
    item = BlindAnswer(
        task_id=task.id,
        token=_token(answer.id, expert),
        category=task.category,
        prompt=task.prompt,
        reference_answer=task.reference_answer,
        answer=answer.answer,
    )
    return NextOut(left=len(left), item=item)


@router.post("/ai/ratings", status_code=204)
def rate(data: RatingIn, expert: Expert, db: DbSession) -> None:
    answers = db.scalars(select(AiAnswer.id).where(AiAnswer.task_id == data.task_id))
    answer_id = next((i for i in answers if hmac.compare_digest(_token(i, expert).encode(), data.token.encode())), None)
    if answer_id is None:
        raise HTTPException(404, "not_found")
    db.add(AiRating(answer_id=answer_id, expert_id=expert.id, score=data.score, comment=data.comment or None))
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "already_done") from error


@router.get("/ai/results")
def results(user: CurrentUser, db: DbSession) -> list[ModelResult]:
    # По растущим счётчикам эксперт понял бы, чей ответ он только что оценил.
    if user.role == "expert" and _left(db, user):
        raise HTTPException(409, "rating_in_progress")
    counts = {row[0]: row[1] for row in db.execute(select(AiAnswer.model_id, func.count()).group_by(AiAnswer.model_id))}
    scores: dict[int, dict[str, dict[str, int]]] = {}
    for row in db.execute(
        select(
            AiAnswer.model_id,
            AiTask.category,
            func.count(case((AiRating.score == 0, 1))),
            func.count(case((AiRating.score == 1, 1))),
            func.count(case((AiRating.score == 2, 1))),
        )
        .join(AiAnswer, AiAnswer.id == AiRating.answer_id)
        .join(AiTask, AiTask.id == AiAnswer.task_id)
        .group_by(AiAnswer.model_id, AiTask.category)
    ):
        scores.setdefault(row[0], {})[row[1]] = {"wrong": row[2], "partial": row[3], "right": row[4]}
    out = []
    for model in db.scalars(select(AiModel).order_by(AiModel.name, AiModel.version, AiModel.tested_at)):
        by_category = scores.get(model.id, {})
        total = {key: sum(c[key] for c in by_category.values()) for key in ("wrong", "partial", "right")}
        out.append(
            ModelResult(
                id=model.id,
                name=model.name,
                version=model.version,
                tested_at=model.tested_at,
                answers=counts.get(model.id, 0),
                ratings=sum(total.values()),
                by_category=by_category,
                **total,
            )
        )
    return out
