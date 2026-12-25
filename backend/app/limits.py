"""Сколько записей может быть у одного человека, чтобы никто не занял всё место на диске."""

from fastapi import HTTPException
from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

MAX_ITEMS = {"texts": 300, "recordings": 200, "analyses": 1000, "terms": 100}


def check_limit(db: Session, kind: str, mine: ColumnElement[bool]) -> None:
    if (db.scalar(select(func.count()).where(mine)) or 0) >= MAX_ITEMS[kind]:
        raise HTTPException(409, "limit_reached")
