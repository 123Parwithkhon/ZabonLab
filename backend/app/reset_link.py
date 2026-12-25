"""Ссылка для нового пароля из командной строки, если войти не может сам администратор.

.\\.venv\\Scripts\\python.exe -m app.reset_link почта
"""

import sys

from sqlalchemy import select

from app.db import SessionLocal
from app.models import User
from app.security import reset_link

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Укажите почту: python -m app.reset_link почта")
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == sys.argv[1].strip().lower()))
        if user is None:
            raise SystemExit("Такой почты в базе нет.")
        print(reset_link(user))
