"""Чтение загруженных TXT и DOCX. Сам файл не сохраняется, в базу идёт только текст."""

import io
import zipfile

import docx
from docx.table import Table
from fastapi import HTTPException

MAX_FILE_BYTES = 2_000_000
MAX_UNPACKED_BYTES = 30_000_000


def read_text_file(name: str, body: bytes) -> str:
    if len(body) > MAX_FILE_BYTES:
        raise HTTPException(413, "file_too_large")
    extension = name.lower().rsplit(".", 1)[-1]
    if extension == "txt":
        return _read_txt(body)
    if extension == "docx":
        return _read_docx(body)
    raise HTTPException(415, "unsupported_file")


def _read_txt(body: bytes) -> str:
    encoding = "utf-16" if body.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
    try:
        return body.decode(encoding)
    except UnicodeDecodeError as error:
        # Не угадываем: в старых кодировках нет таджикских букв, и они бы молча исказились.
        raise HTTPException(422, "bad_encoding") from error


def _read_docx(body: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(body)) as archive:
            if sum(item.file_size for item in archive.infolist()) > MAX_UNPACKED_BYTES:
                raise HTTPException(413, "file_too_large")
        document = docx.Document(io.BytesIO(body))
        lines: list[str] = []
        for block in document.iter_inner_content():
            if isinstance(block, Table):
                lines.extend(cell.text for row in block.rows for cell in row.cells)
            else:
                lines.append(block.text)
    except HTTPException:
        raise
    except Exception as error:  # python-docx бросает разные ошибки на повреждённых файлах
        raise HTTPException(422, "broken_docx") from error
    return "\n".join(lines)
