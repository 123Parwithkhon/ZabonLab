from datetime import UTC, datetime
from typing import Annotated, Literal, Self

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    StringConstraints,
    model_validator,
)

Locale = Literal["tg", "ru"]
Email = Annotated[EmailStr, Field(max_length=190), AfterValidator(str.lower)]

FullName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=150)]
NewPassword = Annotated[str, Field(min_length=8, max_length=128)]


class RegisterIn(BaseModel):
    """Поля role здесь нет намеренно: лишние поля запроса отбрасываются."""

    email: Email
    password: NewPassword
    full_name: FullName
    locale: Locale = "tg"


class LoginIn(BaseModel):
    email: Email
    password: str = Field(max_length=128)


class ProfileIn(BaseModel):
    """Роль и почту здесь поменять нельзя: таких полей нет, лишние отбрасываются."""

    full_name: FullName
    locale: Locale


class PasswordChange(BaseModel):
    old_password: str = Field(max_length=128)
    password: NewPassword


class ForgotIn(BaseModel):
    email: Email


class ResetIn(BaseModel):
    token: str = Field(max_length=500)
    password: NewPassword


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: Literal["student", "teacher", "expert", "admin"]
    locale: Locale


class MeOut(UserOut):
    """role: в какой роли человек работает сейчас. is_admin: настоящая роль администратор."""

    is_admin: bool


class ActingRole(BaseModel):
    role: Literal["student", "teacher", "expert", "admin"]


class LessonOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    order_index: int
    language: Locale


class GroupOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    student_count: int


class GroupBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


Visibility = Literal["private", "group", "public"]


class TextOut(BaseModel):
    id: int
    title: str
    author: str | None
    genre: str | None
    year: int | None
    source: str | None
    license: str | None
    visibility: Visibility
    group_id: int | None
    status: Literal["new", "processing", "ready", "error"]
    is_owner: bool
    word_count: int
    sentence_count: int


class TextEdit(BaseModel):
    """Сам текст не меняется: по нему уже посчитаны слова и сохранены результаты."""

    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=250)]
    visibility: Visibility
    group_id: int | None = None
    author: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    genre: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    year: int | None = Field(None, ge=1, le=2100)
    source: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""
    license: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""


class AnalysisIn(BaseModel):
    type: Literal["frequency", "concordance", "pos"]
    by: Literal["form", "lemma"] = "form"
    q: str = Field("", max_length=100)

    @model_validator(mode="after")
    def query_is_needed_for_concordance(self) -> Self:
        if self.type == "concordance" and not self.q.strip(" *"):
            raise ValueError("q is required")
        return self


class AnalysisBrief(BaseModel):
    id: int
    text_id: int
    text_title: str
    type: Literal["frequency", "concordance", "pos"]
    params: dict[str, object] | None
    created_at: datetime


class AnalysisOut(AnalysisBrief):
    result: dict[str, object] | None


ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=250)]
# Столбец TEXT вмещает 65 535 байт, таджикская буква занимает 2 байта.
LongText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=20_000)]


def _to_utc(value: datetime) -> datetime:
    """В базе время хранится в UTC без пометки пояса."""
    return value.astimezone(UTC).replace(tzinfo=None)


UtcIn = Annotated[AwareDatetime, AfterValidator(_to_utc)]
UtcOut = Annotated[datetime, PlainSerializer(lambda value: f"{value.isoformat()}Z", return_type=str)]


class GroupIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]


class MemberIn(BaseModel):
    email: Email


class MemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str


class GroupDetails(GroupBrief):
    members: list[MemberOut]


class LessonIn(BaseModel):
    title: ShortText
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100_000)]
    language: Locale
    is_published: bool


class LessonDetails(LessonOut):
    content: str
    is_published: bool
    can_edit: bool


class AssignmentIn(BaseModel):
    title: ShortText
    instructions: Annotated[LongText, Field(min_length=1)]
    lesson_id: int | None = None
    text_id: int | None = None
    due_at: UtcIn | None = None


class SubmissionIn(BaseModel):
    answer: LongText = ""
    analysis_id: int | None = None
    submit: bool


class SubmissionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    analysis_id: int | None
    answer: str | None
    status: Literal["draft", "submitted", "reviewed"]
    score: int | None
    teacher_comment: str | None
    submitted_at: UtcOut | None


class StudentWork(SubmissionOut):
    student_name: str


class AssignmentBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    group_id: int
    group_name: str
    due_at: UtcOut | None
    # Студенту: состояние его работы. Преподавателю: сколько работ ждут проверки.
    my_status: Literal["draft", "submitted", "reviewed"] | None
    waiting: int


class AssignmentDetails(BaseModel):
    id: int
    title: str
    instructions: str
    group_name: str
    lesson_id: int | None
    lesson_title: str | None
    text_id: int | None
    text_title: str | None
    due_at: UtcOut | None
    is_teacher: bool
    submission: SubmissionOut | None


class ReviewIn(BaseModel):
    score: int = Field(ge=0, le=100)
    comment: LongText = ""
