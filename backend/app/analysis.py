"""Разбор таджикского текста библиотекой tajiknlp."""

import unicodedata
from bisect import bisect_right
from collections.abc import Iterator
from dataclasses import dataclass
from functools import lru_cache
from threading import Lock

from tajiknlp import TajikPipeline, load_pipeline, make_pipeline

ALPHABET = "абвгғдеёжзиӣйкқлмнопрстуӯфхҳчҷшъэюя"
_ORDER = {letter: index for index, letter in enumerate(ALPHABET)}

# Так библиотека помечает слова, часть речи которых не смогла определить.
_UNKNOWN_POS = {"X", "WORD", ""}
_MAX_WORD = 100
_CHUNK = 20_000
_lock = Lock()


@dataclass(frozen=True, slots=True)
class Word:
    position: int
    sentence_index: int
    form: str
    form_lower: str
    lemma: str | None
    pos: str | None


def normalize(text: str) -> str:
    """Собирает буквы из двух знаков (и + черта) в одну: ӣ, ӯ, й, ё."""
    return unicodedata.normalize("NFC", text)


def has_letters(text: str) -> bool:
    return any(char.isalpha() for char in text)


def tajik_key(word: str) -> list[int]:
    return [_ORDER.get(char, 1000 + ord(char)) for char in word.lower()]


@lru_cache(maxsize=1)
def _pipeline() -> TajikPipeline:
    # Стандартный набор выбрасывает служебные слова (ба, дар, ман), а для частотности нужны все.
    components = load_pipeline("default").components
    return make_pipeline(*[c for c in components if type(c).__name__ != "StopWordsFilter"])


def _chunks(text: str) -> Iterator[str]:
    """Делит длинный текст по концам строк, чтобы не держать весь разбор в памяти."""
    part: list[str] = []
    size = 0
    for line in text.splitlines(keepends=True):
        part.append(line)
        size += len(line)
        if size >= _CHUNK:
            yield "".join(part)
            part, size = [], 0
    if part:
        yield "".join(part)


def extract_words(text: str) -> list[Word]:
    words: list[Word] = []
    first_sentence = 0
    for chunk in _chunks(normalize(text)):
        if not has_letters(chunk):
            continue
        with _lock:
            doc = _pipeline()(chunk, safe=False)
        starts = [sentence["start"] for sentence in doc.sentences]
        last = first_sentence
        for token in doc.tokens:
            if not has_letters(token.text):
                continue
            form = token.text[:_MAX_WORD]
            form_lower = form.lower()[:_MAX_WORD]
            pos = None if (token.pos or "") in _UNKNOWN_POS else token.pos
            lemma = normalize(token.lemma).lower()[:_MAX_WORD] if token.lemma else None
            if pos is None and lemma == form_lower:
                lemma = None
            last = first_sentence + max(bisect_right(starts, token.start) - 1, 0)
            words.append(Word(len(words), last, form, form_lower, lemma, pos))
        first_sentence = last + 1
    return words
