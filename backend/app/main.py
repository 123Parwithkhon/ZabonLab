import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, OperationalError

from app.config import settings
from app.db import SessionLocal
from app.processing import mark_interrupted
from app.routers import ai, assignments, auth, dialects, groups, lessons, spelling, terms, texts, users


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    mark_interrupted(SessionLocal)
    yield


def no_store(response: Response) -> None:
    """Личные данные не должны оставаться в кеше общего компьютера."""
    response.headers["Cache-Control"] = "private, no-store"


# На опубликованном сайте (COOKIE_SECURE=true) описание сервера закрыто.
app = FastAPI(
    title="ЗабонЛаб",
    lifespan=lifespan,
    dependencies=[Depends(no_store)],
    openapi_url=None if settings.cookie_secure else "/openapi.json",
)
for module in (auth, groups, lessons, assignments, texts, terms, spelling, ai, dialects, users):
    app.include_router(module.router)


@app.exception_handler(OperationalError)
def database_unavailable(_: Request, error: OperationalError) -> JSONResponse:
    logging.getLogger("uvicorn.error").error("Ошибка MySQL: %s", error.orig)
    return JSONResponse({"detail": "db_unavailable"}, status_code=503)


@app.exception_handler(IntegrityError)
def saved_at_the_same_time(_: Request, error: IntegrityError) -> JSONResponse:
    """Два запроса одновременно меняли одно и то же."""
    logging.getLogger("uvicorn.error").warning("Конфликт записи: %s", error.orig)
    return JSONResponse({"detail": "try_again"}, status_code=409)
