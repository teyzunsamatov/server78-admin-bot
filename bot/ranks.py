from __future__ import annotations

RANKS: dict[str, str] = {
    "1": "Младший модератор",
    "2": "Модератор",
    "2.5": "Старший модератор",
    "3": "Администратор",
    "4": "Старший администратор",
}

PROMOTION_NEXT: dict[str, str] = {
    "1": "2",
    "2": "2.5",
    "2.5": "3",
    "3": "4",
}

REVIEWER_MIN_LEVEL = 3.0


def normalize_level(value: str | float | int | None) -> str:
    if value is None:
        return "1"
    text = str(value).strip().replace(",", ".")
    if text in RANKS:
        return text
    try:
        number = float(text)
    except ValueError:
        return "1"
    if number == 2.5:
        return "2.5"
    if number in (1, 2, 3, 4):
        return str(int(number))
    return "1"


def level_title(level: str | float | int | None) -> str:
    key = normalize_level(level)
    return RANKS.get(key, "Неизвестно")


def level_number(level: str | float | int | None) -> float:
    return float(normalize_level(level))


def next_level(level: str | float | int | None) -> str | None:
    return PROMOTION_NEXT.get(normalize_level(level))


def can_review(level: str | float | int | None) -> bool:
    return level_number(level) >= REVIEWER_MIN_LEVEL
