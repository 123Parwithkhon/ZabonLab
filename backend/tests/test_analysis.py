import unicodedata

from app.analysis import extract_words, tajik_key


def words(text: str) -> list[str]:
    return [w.form for w in extract_words(text)]


def test_function_words_are_kept_and_punctuation_is_not() -> None:
    assert words("Ман ба китобхона рафтам, 2 китоб гирифтам!") == [
        "Ман", "ба", "китобхона", "рафтам", "китоб", "гирифтам",
    ]


def test_tajik_letters_stay_different() -> None:
    lowered = [w.form_lower for w in extract_words("Ӯ ва У, Ӣ ва И, Қ ва К.")]
    assert lowered == ["ӯ", "ва", "у", "ӣ", "ва", "и", "қ", "ва", "к"]


def test_split_letters_are_joined() -> None:
    assert words(unicodedata.normalize("NFD", "зиндагӣ дӯст")) == ["зиндагӣ", "дӯст"]


def test_positions_and_sentences_go_on_across_long_text() -> None:
    result = extract_words("Китоб хуб аст.\n" * 3000)
    assert [w.position for w in result] == list(range(9000))
    assert result[0].sentence_index == 0
    assert result[-1].sentence_index == 2999
    indexes = [w.sentence_index for w in result]
    assert indexes == sorted(indexes)


def test_unknown_part_of_speech_is_not_invented() -> None:
    word = extract_words("Қаламҳои ӯ дар рӯи миз буданд.")[0]
    assert (word.pos, word.lemma) == (None, None)


def test_known_lemma_is_kept() -> None:
    word = extract_words("Мо зиндагӣ мекунем.")[-1]
    assert (word.lemma, word.pos) == ("кардан", "VERB")


def test_tajik_alphabet_order() -> None:
    assert sorted(["ҳаво", "хона", "ғам", "гул", "дил", "қалам", "кор", "лола", "ҷон", "чашм", "шаб"], key=tajik_key) == [
        "гул", "ғам", "дил", "кор", "қалам", "лола", "хона", "ҳаво", "чашм", "ҷон", "шаб",
    ]
