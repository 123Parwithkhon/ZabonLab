from datetime import timedelta
from pathlib import Path

from pydantic import Field, ValidationError
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    db_host: str = "127.0.0.1"
    db_port: int = 3306
    db_user: str
    db_password: str
    db_name: str = "zabonlab"

    secret_key: str = Field(min_length=32)
    session_days: int = 7
    cookie_secure: bool = False
    storage_dir: Path = BACKEND_DIR / "storage"

    # Адрес сайта для ссылок в письмах. Из запроса его не берём: заголовок Host можно подделать.
    site_url: str = "http://localhost:3000"
    smtp_host: str = ""
    smtp_port: int = 465
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""

    @property
    def session_lifetime(self) -> timedelta:
        return timedelta(days=self.session_days)


def load_settings() -> Settings:
    try:
        return Settings()
    except ValidationError as error:
        # Значения не печатаем: среди них могут быть пароль и ключ.
        names = ", ".join(sorted({str(item["loc"][0]).upper() for item in error.errors() if item["loc"]}))
        raise SystemExit(
            f"Не заполнены или неверны настройки: {names}. "
            "Проверьте файл backend/.env, образец лежит в backend/.env.example. "
            "SECRET_KEY должен быть не короче 32 символов."
        ) from None


settings = load_settings()
