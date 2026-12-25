"""Письма. Без SMTP_HOST в .env почта выключена, и ссылку для нового пароля выдаёт администратор."""

import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.config import settings

# [проверить филологу] таджикский текст письма
RESET_LETTER = {
    "tg": (
        "ЗабонЛаб: рамзи нав",
        "Барои гузоштани рамзи нав ин пайвандро кушоед. Он як соат ва танҳо як бор кор мекунад:\n\n{link}\n\n"
        "Агар шумо инро напурсида бошед, ба мактуб аҳамият надиҳед.",
    ),
    "ru": (
        "ЗабонЛаб: новый пароль",
        "Чтобы задать новый пароль, откройте ссылку. Она действует один час и срабатывает один раз:\n\n{link}\n\n"
        "Если вы этого не просили, ничего делать не нужно.",
    ),
}


def send(to: str, subject: str, body: str) -> None:
    message = EmailMessage()
    message["From"] = settings.smtp_from or settings.smtp_user
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    # Пароль почты и ссылка уходят только по шифрованному соединению.
    context = ssl.create_default_context()
    if settings.smtp_port == 465:
        with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=20, context=context) as server:
            _deliver(server, message)
    else:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as server:
            server.starttls(context=context)
            _deliver(server, message)


def _deliver(server: smtplib.SMTP, message: EmailMessage) -> None:
    if settings.smtp_user:
        server.login(settings.smtp_user, settings.smtp_password)
    server.send_message(message)


def send_reset_link(to: str, locale: str, link: str) -> None:
    subject, body = RESET_LETTER[locale]
    try:
        send(to, subject, body.format(link=link))
    except (OSError, smtplib.SMTPException) as error:
        # Адрес и ссылку в журнал не пишем.
        logging.getLogger("uvicorn.error").error("Письмо не отправлено: %s", type(error).__name__)
