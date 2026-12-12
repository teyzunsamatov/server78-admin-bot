from aiogram.types import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    ReplyKeyboardMarkup,
)

from bot.ranks import RANKS, level_title

BTN_PROFILE = "👤 Мой профиль"
BTN_PROMOTE = "⬆️ Заявка на повышение"
BTN_UNPUNISH = "⚖️ Снятие наказания"
BTN_MY_APPS = "📄 Мои заявки"
BTN_REVIEW = "🛡 Заявки на рассмотрение"
BTN_STAFF = "📋 Состав администрации"
BTN_MANAGE = "👑 Управление составом"
BTN_CANCEL = "❌ Отмена"


def main_menu(level: str | None, can_review_apps: bool, can_manage: bool) -> ReplyKeyboardMarkup:
    rows = [
        [KeyboardButton(text=BTN_PROFILE)],
        [KeyboardButton(text=BTN_PROMOTE), KeyboardButton(text=BTN_UNPUNISH)],
        [KeyboardButton(text=BTN_MY_APPS), KeyboardButton(text=BTN_STAFF)],
    ]
    extra: list[KeyboardButton] = []
    if can_review_apps:
        extra.append(KeyboardButton(text=BTN_REVIEW))
    if can_manage:
        extra.append(KeyboardButton(text=BTN_MANAGE))
    if extra:
        rows.append(extra)
    return ReplyKeyboardMarkup(keyboard=rows, resize_keyboard=True)


def cancel_kb() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[[KeyboardButton(text=BTN_CANCEL)]], resize_keyboard=True
    )


def review_kb(app_id: int) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="✅ Одобрить", callback_data=f"app:ok:{app_id}"
                ),
                InlineKeyboardButton(
                    text="🚫 Отклонить", callback_data=f"app:no:{app_id}"
                ),
            ]
        ]
    )


def manage_root_kb(is_curator: bool) -> InlineKeyboardMarkup:
    rows = [
        [InlineKeyboardButton(text="➕ Назначить админа", callback_data="mgr:add")],
        [InlineKeyboardButton(text="⬆️ Сменить уровень", callback_data="mgr:lvl")],
        [InlineKeyboardButton(text="🚫 Снять с должности", callback_data="mgr:rm")],
        [InlineKeyboardButton(text="⚠️ Выдать наказание", callback_data="mgr:pun")],
        [InlineKeyboardButton(text="✅ Снять наказание", callback_data="mgr:clr")],
    ]
    if is_curator:
        rows.append(
            [InlineKeyboardButton(text="👥 Кураторы бота", callback_data="mgr:cur")]
        )
    return InlineKeyboardMarkup(inline_keyboard=rows)


def levels_kb(levels: list[str], prefix: str) -> InlineKeyboardMarkup:
    rows: list[list[InlineKeyboardButton]] = []
    row: list[InlineKeyboardButton] = []
    for key in levels:
        row.append(
            InlineKeyboardButton(
                text=f"{key} {RANKS[key]}",
                callback_data=f"{prefix}:{key}",
            )
        )
        if len(row) == 1:
            rows.append(row)
            row = []
    if row:
        rows.append(row)
    rows.append([InlineKeyboardButton(text="↩️ Назад", callback_data="mgr:home")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def staff_pick_kb(items: list[tuple[int, str, str]], action: str, page: int = 0) -> InlineKeyboardMarkup:
    per_page = 8
    chunk = items[page * per_page : (page + 1) * per_page]
    rows = [
        [
            InlineKeyboardButton(
                text=f"{level} | {nick}",
                callback_data=f"pick:{action}:{telegram_id}",
            )
        ]
        for telegram_id, nick, level in chunk
    ]
    nav: list[InlineKeyboardButton] = []
    if page > 0:
        nav.append(InlineKeyboardButton(text="⬅️", callback_data=f"page:{action}:{page - 1}"))
    if (page + 1) * per_page < len(items):
        nav.append(InlineKeyboardButton(text="➡️", callback_data=f"page:{action}:{page + 1}"))
    if nav:
        rows.append(nav)
    rows.append([InlineKeyboardButton(text="↩️ Назад", callback_data="mgr:home")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def confirm_kb(action: str, telegram_id: int) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="Да", callback_data=f"ok:{action}:{telegram_id}"),
                InlineKeyboardButton(text="Нет", callback_data="mgr:home"),
            ]
        ]
    )


def curators_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="➕ Добавить куратора", callback_data="mgr:curadd")],
            [InlineKeyboardButton(text="➖ Убрать куратора", callback_data="mgr:currm")],
            [InlineKeyboardButton(text="↩️ Назад", callback_data="mgr:home")],
        ]
    )


def level_title_btn(level: str) -> str:
    return f"{level} — {level_title(level)}"
