"""Подсказки по словарю: слова нет в словаре, но есть похожее с буквами ғ, ӣ, қ, ӯ, ҳ, ҷ.

Это не правило орфографии. Словарь взят из tajiknlp (лицензия MIT) и сам может ошибаться.
"""

import json
from functools import lru_cache
from itertools import product
from math import prod

from tajiknlp import Config

from app.analysis import normalize

PAIRS = dict(zip("гикухч", "ғӣқӯҳҷ", strict=True))
_MAX_VARIANTS = 256


@lru_cache(maxsize=1)
def dictionary() -> frozenset[str]:
    with open(Config.get_data_path("tajik_pos.jsonl"), encoding="utf-8") as lines:
        return frozenset(normalize(json.loads(line)["tajik"]).lower() for line in lines if line.strip())


def dictionary_hints(word: str) -> list[str]:
    known = dictionary()
    if word in known:
        return []
    letters = [(char, PAIRS[char]) if char in PAIRS else (char,) for char in word]
    if prod(len(options) for options in letters) > _MAX_VARIANTS:
        return []
    # «забони» может быть изафетом от «забон», а не ошибкой в «забонӣ»: такое не трогаем.
    izafet = f"{word[:-1]}ӣ" if word.endswith("и") and word[:-1] in known else None
    variants = ("".join(option) for option in product(*letters))
    return sorted(v for v in variants if v != word and v in known and v != izafet)


def same_case(sample: str, word: str) -> str:
    if len(sample) > 1 and sample.isupper():
        return word.upper()
    return word[:1].upper() + word[1:] if sample[:1].isupper() else word
