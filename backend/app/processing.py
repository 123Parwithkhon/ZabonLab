import logging
from collections.abc import Callable
from contextlib import AbstractContextManager
from dataclasses import asdict

from sqlalchemy import delete, insert, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.analysis import extract_words
from app.models import Text, Token

SessionFactory = Callable[[], AbstractContextManager[Session]]
log = logging.getLogger("uvicorn.error")
_BATCH = 2000


def process_text(text_id: int, factory: SessionFactory) -> None:
    """Разбирает текст в фоне. Слова сохраняются частями, поэтому сайт видит ход работы."""
    with factory() as db:
        try:
            text = db.get(Text, text_id)
            if text is None:
                return
            text.status = "processing"
            db.execute(delete(Token).where(Token.text_id == text_id))
            db.commit()
            words = extract_words(text.content)
            for start in range(0, len(words), _BATCH):
                rows = [{"text_id": text_id, **asdict(word)} for word in words[start : start + _BATCH]]
                db.execute(insert(Token), rows)
                db.commit()
            text.status = "ready"
            db.commit()
        except Exception:
            log.exception("Текст %s не обработан", text_id)
            db.rollback()
            db.execute(update(Text).where(Text.id == text_id).values(status="error"))
            db.commit()


def mark_interrupted(factory: SessionFactory) -> None:
    """После перезапуска сервера незаконченный разбор сам не продолжится: показываем ошибку и кнопку повтора."""
    try:
        with factory() as db:
            db.execute(update(Text).where(Text.status.in_(["new", "processing"])).values(status="error"))
            db.commit()
    except SQLAlchemyError as error:
        log.error("База данных недоступна: %s", error)
