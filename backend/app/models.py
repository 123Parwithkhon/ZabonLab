"""Модели повторяют таблицы из database/zabonlab.sql.

Таблицы создаёт только SQL-файл. Не вызывайте Base.metadata.create_all().
"""

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import FetchedValue, ForeignKey, String, text
from sqlalchemy.dialects.mysql import (
    BIGINT,
    DATE,
    DATETIME,
    DECIMAL,
    ENUM,
    INTEGER,
    JSON,
    MEDIUMTEXT,
    SMALLINT,
    TEXT,
    TIMESTAMP,
    TINYINT,
    VARCHAR,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

UInt = INTEGER(unsigned=True)
# Точное сравнение: ӣ и и, ӯ и у остаются разными буквами.
TajikWord = VARCHAR(100, collation="utf8mb4_bin")
NOW = text("CURRENT_TIMESTAMP")


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    is_admin = False  # не столбец: заполняет app/deps.py при каждом запросе

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    email: Mapped[str] = mapped_column(String(190), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(150))
    role: Mapped[str] = mapped_column(
        ENUM("student", "teacher", "expert", "admin"), server_default="student"
    )
    university: Mapped[str | None] = mapped_column(String(200))
    department: Mapped[str | None] = mapped_column(String(200))
    locale: Mapped[str] = mapped_column(ENUM("tg", "ru"), server_default="tg")
    is_active: Mapped[bool] = mapped_column(TINYINT(1), server_default="1")
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW)


class StudyGroup(Base):
    __tablename__ = "study_groups"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    teacher_id: Mapped[int] = mapped_column(UInt, ForeignKey("users.id"))
    name: Mapped[str] = mapped_column(String(150))
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW)


class GroupMember(Base):
    __tablename__ = "group_members"

    group_id: Mapped[int] = mapped_column(
        UInt, ForeignKey("study_groups.id", ondelete="CASCADE"), primary_key=True
    )
    student_id: Mapped[int] = mapped_column(
        UInt, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    joined_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW)


class Lesson(Base):
    __tablename__ = "lessons"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    author_id: Mapped[int | None] = mapped_column(UInt, ForeignKey("users.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(250))
    content: Mapped[str] = mapped_column(MEDIUMTEXT)
    order_index: Mapped[int] = mapped_column(UInt)
    language: Mapped[str] = mapped_column(ENUM("tg", "ru"), server_default="tg")
    is_published: Mapped[bool] = mapped_column(TINYINT(1), server_default="0")
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW)


class Text(Base):
    __tablename__ = "texts"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    owner_id: Mapped[int] = mapped_column(UInt, ForeignKey("users.id"))
    group_id: Mapped[int | None] = mapped_column(UInt, ForeignKey("study_groups.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(250))
    author: Mapped[str | None] = mapped_column(String(200))
    genre: Mapped[str | None] = mapped_column(String(80))
    year: Mapped[int | None] = mapped_column(SMALLINT)
    source: Mapped[str | None] = mapped_column(String(500))
    license: Mapped[str | None] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(MEDIUMTEXT, deferred=True)
    visibility: Mapped[str] = mapped_column(ENUM("private", "group", "public"), server_default="private")
    status: Mapped[str] = mapped_column(ENUM("new", "processing", "ready", "error"), server_default="new")
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW)


class Token(Base):
    __tablename__ = "tokens"

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True)
    text_id: Mapped[int] = mapped_column(UInt, ForeignKey("texts.id", ondelete="CASCADE"))
    sentence_index: Mapped[int] = mapped_column(UInt)
    position: Mapped[int] = mapped_column(UInt)
    form: Mapped[str] = mapped_column(TajikWord)
    form_lower: Mapped[str] = mapped_column(TajikWord)
    lemma: Mapped[str | None] = mapped_column(TajikWord)
    pos: Mapped[str | None] = mapped_column(String(30))


class Analysis(Base):
    __tablename__ = "analyses"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    text_id: Mapped[int] = mapped_column(UInt, ForeignKey("texts.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(UInt, ForeignKey("users.id", ondelete="CASCADE"))
    type: Mapped[str] = mapped_column(ENUM("frequency", "concordance", "pos"))
    params: Mapped[dict[str, object] | None] = mapped_column(JSON)
    result: Mapped[dict[str, object] | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW)


class Assignment(Base):
    __tablename__ = "assignments"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    lesson_id: Mapped[int | None] = mapped_column(UInt, ForeignKey("lessons.id", ondelete="SET NULL"))
    group_id: Mapped[int] = mapped_column(UInt, ForeignKey("study_groups.id", ondelete="CASCADE"))
    created_by: Mapped[int] = mapped_column(UInt, ForeignKey("users.id"))
    text_id: Mapped[int | None] = mapped_column(UInt, ForeignKey("texts.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(250))
    instructions: Mapped[str] = mapped_column(TEXT)
    due_at: Mapped[datetime | None] = mapped_column(DATETIME)  # всегда UTC
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW)


class Submission(Base):
    __tablename__ = "submissions"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    assignment_id: Mapped[int] = mapped_column(UInt, ForeignKey("assignments.id", ondelete="CASCADE"))
    student_id: Mapped[int] = mapped_column(UInt, ForeignKey("users.id"))
    analysis_id: Mapped[int | None] = mapped_column(UInt, ForeignKey("analyses.id", ondelete="SET NULL"))
    answer: Mapped[str | None] = mapped_column(TEXT)
    status: Mapped[str] = mapped_column(ENUM("draft", "submitted", "reviewed"), server_default="draft")
    score: Mapped[int | None] = mapped_column(TINYINT(unsigned=True))
    teacher_comment: Mapped[str | None] = mapped_column(TEXT)
    submitted_at: Mapped[datetime | None] = mapped_column(DATETIME)  # всегда UTC


class Term(Base):
    __tablename__ = "terms"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    term_tg: Mapped[str] = mapped_column(VARCHAR(200, collation="utf8mb4_bin"))
    term_ru: Mapped[str] = mapped_column(String(200))
    term_en: Mapped[str | None] = mapped_column(String(200))
    definition_tg: Mapped[str | None] = mapped_column(TEXT)
    field: Mapped[str] = mapped_column(String(120))
    source: Mapped[str | None] = mapped_column(String(500))
    status: Mapped[str] = mapped_column(ENUM("proposed", "approved", "returned"), server_default="proposed")
    proposed_by: Mapped[int] = mapped_column(UInt, ForeignKey("users.id"))
    reviewed_by: Mapped[int | None] = mapped_column(UInt, ForeignKey("users.id"))
    review_comment: Mapped[str | None] = mapped_column(TEXT)
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW)
    updated_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW, server_onupdate=FetchedValue())


class SpellingRule(Base):
    __tablename__ = "spelling_rules"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    explanation_tg: Mapped[str] = mapped_column(TEXT)
    explanation_ru: Mapped[str | None] = mapped_column(TEXT)
    examples: Mapped[str | None] = mapped_column(TEXT)
    source: Mapped[str] = mapped_column(String(500))
    is_active: Mapped[bool] = mapped_column(TINYINT(1), server_default="0")


class SpellingWord(Base):
    __tablename__ = "spelling_words"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    wrong_form: Mapped[str] = mapped_column(TajikWord)
    correct_form: Mapped[str] = mapped_column(TajikWord)
    rule_id: Mapped[int | None] = mapped_column(UInt, ForeignKey("spelling_rules.id", ondelete="SET NULL"))
    checked_by: Mapped[int | None] = mapped_column(UInt, ForeignKey("users.id", ondelete="SET NULL"))


class AiTask(Base):
    __tablename__ = "ai_tasks"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    category: Mapped[str] = mapped_column(ENUM("grammar", "translation", "meaning"))
    prompt: Mapped[str] = mapped_column(TEXT)
    reference_answer: Mapped[str | None] = mapped_column(TEXT)
    author_id: Mapped[int] = mapped_column(UInt, ForeignKey("users.id"))
    is_approved: Mapped[bool] = mapped_column(TINYINT(1), server_default="0")


class AiModel(Base):
    __tablename__ = "ai_models"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    version: Mapped[str] = mapped_column(String(100))
    tested_at: Mapped[date] = mapped_column(DATE)


class AiAnswer(Base):
    __tablename__ = "ai_answers"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    task_id: Mapped[int] = mapped_column(UInt, ForeignKey("ai_tasks.id", ondelete="CASCADE"))
    model_id: Mapped[int] = mapped_column(UInt, ForeignKey("ai_models.id", ondelete="CASCADE"))
    answer: Mapped[str] = mapped_column(TEXT)


class AiRating(Base):
    __tablename__ = "ai_ratings"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    answer_id: Mapped[int] = mapped_column(UInt, ForeignKey("ai_answers.id", ondelete="CASCADE"))
    expert_id: Mapped[int] = mapped_column(UInt, ForeignKey("users.id"))
    score: Mapped[int] = mapped_column(TINYINT(unsigned=True))
    comment: Mapped[str | None] = mapped_column(TEXT)
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW)


class Region(Base):
    __tablename__ = "regions"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    name_tg: Mapped[str] = mapped_column(VARCHAR(120, collation="utf8mb4_bin"))
    name_ru: Mapped[str] = mapped_column(String(120))
    latitude: Mapped[Decimal] = mapped_column(DECIMAL(8, 5))
    longitude: Mapped[Decimal] = mapped_column(DECIMAL(8, 5))


class Recording(Base):
    __tablename__ = "recordings"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    uploaded_by: Mapped[int] = mapped_column(UInt, ForeignKey("users.id"))
    region_id: Mapped[int] = mapped_column(UInt, ForeignKey("regions.id"))
    audio_path: Mapped[str] = mapped_column(String(300))
    transcript: Mapped[str | None] = mapped_column(TEXT)
    speaker_age_group: Mapped[str | None] = mapped_column(ENUM("18-30", "31-50", "51-70", "71+"))
    consent_confirmed: Mapped[bool] = mapped_column(TINYINT(1), server_default="0")
    status: Mapped[str] = mapped_column(
        ENUM("draft", "review", "published", "rejected"), server_default="draft"
    )
    reviewed_by: Mapped[int | None] = mapped_column(UInt, ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=NOW)


class DialectWord(Base):
    __tablename__ = "dialect_words"

    id: Mapped[int] = mapped_column(UInt, primary_key=True)
    recording_id: Mapped[int] = mapped_column(UInt, ForeignKey("recordings.id", ondelete="CASCADE"))
    word: Mapped[str] = mapped_column(TajikWord)
    literary_form: Mapped[str | None] = mapped_column(TajikWord)
    meaning: Mapped[str | None] = mapped_column(String(500))
