import csv
import io

from fastapi import HTTPException, UploadFile

from app.files import MAX_FILE_BYTES

csv.field_size_limit(MAX_FILE_BYTES)


def read_csv(file: UploadFile, columns: list[str]) -> list[dict[str, str]]:
    """Читает CSV в UTF-8 с первой строкой из названий столбцов. Разделитель: ; или , или табуляция."""
    body = file.file.read(MAX_FILE_BYTES + 1)
    if len(body) > MAX_FILE_BYTES:
        raise HTTPException(413, "file_too_large")
    try:
        text = body.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise HTTPException(422, "bad_encoding") from error
    header = text.split("\n", 1)[0]
    delimiter = max(";,\t", key=header.count)
    try:
        reader = csv.DictReader(io.StringIO(text), delimiter=delimiter, strict=True)
        if [(name or "").strip().lower() for name in reader.fieldnames or []] != columns:
            raise HTTPException(422, "csv_bad_format")
        reader.fieldnames = columns
        rows = list(reader)
    except csv.Error as error:
        raise HTTPException(422, "csv_bad_format") from error
    # None: в строке меньше столбцов, ключ None: больше.
    if not rows or any(None in row or None in row.values() for row in rows):
        raise HTTPException(422, "csv_bad_format")
    return [{name: value.strip() for name, value in row.items()} for row in rows]
