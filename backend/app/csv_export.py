import csv
import io
from collections.abc import Iterable, Sequence

from fastapi import Response

from app.schemas import Locale

HEADERS: dict[str, dict[Locale, list[str]]] = {
    "ai_tasks": {"ru": ["id", "category", "prompt"], "tg": ["id", "category", "prompt"]},
    "frequency": {
        "ru": ["Место", "Слово", "Сколько раз", "На 1000 слов"],
        "tg": ["Ҷой", "Калима", "Чанд маротиба", "Дар 1000 калима"],
    },
    "concordance": {
        "ru": ["Слева", "Слово", "Справа", "Номер слова в тексте"],
        "tg": ["Аз чап", "Калима", "Аз рост", "Рақами калима дар матн"],
    },
    "pos": {
        "ru": ["Часть речи (автоматически)", "Сколько слов", "Процент"],
        "tg": ["Ҳиссаи нутқ (худкор)", "Шумораи калимаҳо", "Фоиз"],
    },
}


def _safe(value: object) -> object:
    """Excel выполняет ячейки, которые начинаются с этих знаков, как формулы."""
    return f"'{value}" if isinstance(value, str) and value.startswith(("=", "+", "-", "@", "\t")) else value


def csv_response(kind: str, locale: Locale, rows: Iterable[Sequence[object]]) -> Response:
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";")
    writer.writerow(HEADERS[kind][locale])
    writer.writerows([_safe(value) for value in row] for row in rows)
    return Response(
        buffer.getvalue().encode("utf-8-sig"),  # с меткой BOM Excel верно открывает таджикские буквы
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{kind}.csv"', "Cache-Control": "private, no-store"},
    )
