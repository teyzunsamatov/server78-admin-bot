from __future__ import annotations

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, Message

from bot.access import (
    assignable_levels,
    can_edit_target,
    can_open_staff_panel,
    is_curator,
)
from bot.config import Settings
from bot.keyboards import (
    BTN_CANCEL,
    BTN_MANAGE,
    cancel_kb,
    confirm_kb,
    curators_kb,
    levels_kb,
    manage_root_kb,
    staff_pick_kb,
)
from bot.ranks import level_title, normalize_level
from bot.storage import Admin, Storage

router = Router()


class ManageFSM(StatesGroup):
    add_id = State()
    add_nick = State()
    punish_text = State()
    curator_id = State()


def _actor(storage: Storage, user_id: int):
    return storage.get_admin(user_id)


def _staff_tuples(storage: Storage) -> list[tuple[int, str, str]]:
    return [(a.telegram_id, a.nick, a.level) for a in storage.list_admins()]


async def _deny_panel(event: Message | CallbackQuery) -> None:
    text = "Назначать и снимать админов могут только кураторы бота. Уровни 1, 2, 2.5, 3 и 4 этого не могут."
    if isinstance(event, CallbackQuery):
        await event.answer(text, show_alert=True)
        return
    await event.answer(text)


@router.message(F.text == BTN_MANAGE)
@router.message(Command("manage"))
async def manage_home_msg(
    message: Message, storage: Storage, settings: Settings, state: FSMContext
) -> None:
    await state.clear()
    admin = _actor(storage, message.from_user.id)
    if not can_open_staff_panel(storage, settings, message.from_user.id, admin):
        await _deny_panel(message)
        return
    curator = is_curator(storage, settings, message.from_user.id)
    await message.answer(
        "Управление составом сервера 78.\n"
        "Только кураторы бота: назначить, сменить уровень, снять, наказание.\n"
        "Уровни 1, 2, 2.5, 3 и 4 управлять составом не могут.",
        reply_markup=manage_root_kb(curator),
    )


@router.callback_query(F.data == "mgr:home")
async def manage_home_cb(
    callback: CallbackQuery, storage: Storage, settings: Settings, state: FSMContext
) -> None:
    await state.clear()
    admin = _actor(storage, callback.from_user.id)
    if not can_open_staff_panel(storage, settings, callback.from_user.id, admin):
        await _deny_panel(callback)
        return
    await callback.message.edit_text(
        "Управление составом сервера 78.",
        reply_markup=manage_root_kb(is_curator(storage, settings, callback.from_user.id)),
    )
    await callback.answer()


@router.callback_query(F.data == "mgr:add")
async def manage_add(
    callback: CallbackQuery, storage: Storage, settings: Settings, state: FSMContext
) -> None:
    admin = _actor(storage, callback.from_user.id)
    if not assignable_levels(storage, settings, callback.from_user.id, admin):
        await callback.answer("Недостаточно прав", show_alert=True)
        return
    await state.set_state(ManageFSM.add_id)
    await callback.message.edit_text(
        "Назначение админа.\n"
        "Пришли его Telegram ID цифрами или перешли любое его сообщение боту."
    )
    await callback.answer()


@router.message(ManageFSM.add_id)
async def manage_add_id(message: Message, state: FSMContext) -> None:
    if message.text == BTN_CANCEL:
        return
    target_id: int | None = None
    if message.forward_from:
        target_id = message.forward_from.id
    elif message.text and message.text.strip().isdigit():
        target_id = int(message.text.strip())
    if not target_id:
        await message.answer("Нужен числовой ID или пересланное сообщение. Скрытый профиль не подойдёт.")
        return
    await state.update_data(target_id=target_id)
    await state.set_state(ManageFSM.add_nick)
    await message.answer("Напиши игровой ник этого человека.", reply_markup=cancel_kb())


@router.message(ManageFSM.add_nick, F.text)
async def manage_add_nick(
    message: Message, state: FSMContext, storage: Storage, settings: Settings
) -> None:
    if message.text == BTN_CANCEL:
        return
    nick = message.text.strip()
    await state.update_data(nick=nick)
    actor = _actor(storage, message.from_user.id)
    levels = assignable_levels(storage, settings, message.from_user.id, actor)
    await state.set_state(state=None)
    await message.answer(
        f"Ник: {nick}\nВыбери уровень:",
        reply_markup=levels_kb(levels, "setnew"),
    )


@router.callback_query(F.data.startswith("setnew:"))
async def manage_set_new(
    callback: CallbackQuery, state: FSMContext, storage: Storage, settings: Settings
) -> None:
    actor = _actor(storage, callback.from_user.id)
    levels = assignable_levels(storage, settings, callback.from_user.id, actor)
    level = normalize_level(callback.data.split(":", 1)[1])
    if level not in levels:
        await callback.answer("Этот уровень тебе нельзя ставить", show_alert=True)
        return
    data = await state.get_data()
    target_id = data.get("target_id")
    nick = data.get("nick")
    if not target_id or not nick:
        await callback.answer("Начни назначение заново", show_alert=True)
        await callback.message.edit_text("Сессия сброшена.", reply_markup=manage_root_kb(is_curator(storage, settings, callback.from_user.id)))
        return
    existing = storage.get_admin(int(target_id))
    if existing and not can_edit_target(storage, settings, callback.from_user.id, actor, existing):
        await callback.answer("Этого человека менять нельзя", show_alert=True)
        return
    admin = existing or Admin(
        telegram_id=int(target_id),
        nick=nick,
        level=level,
        points="0",
        reports="0",
        days="0",
        punishment="",
    )
    admin.nick = nick
    admin.level = level
    storage.upsert_admin(admin)
    await state.clear()
    await callback.message.edit_text(
        f"Назначен: {admin.nick}\nУровень {admin.level} — {level_title(admin.level)}",
        reply_markup=manage_root_kb(is_curator(storage, settings, callback.from_user.id)),
    )
    try:
        await callback.bot.send_message(
            admin.telegram_id,
            f"Тебя назначили в администрацию сервера 78: {admin.level} — {level_title(admin.level)}.\nНажми /start",
        )
    except Exception:
        pass
    await callback.answer("Готово")


def _need_panel(callback: CallbackQuery, storage: Storage, settings: Settings) -> Admin | None:
    actor = _actor(storage, callback.from_user.id)
    if not can_open_staff_panel(storage, settings, callback.from_user.id, actor):
        return None
    return actor


@router.callback_query(F.data == "mgr:lvl")
async def manage_lvl(callback: CallbackQuery, storage: Storage, settings: Settings) -> None:
    if _need_panel(callback, storage, settings) is None:
        await _deny_panel(callback)
        return
    items = _staff_tuples(storage)
    if not items:
        await callback.answer("Состав пустой", show_alert=True)
        return
    await callback.message.edit_text(
        "Кого повысить или понизить?",
        reply_markup=staff_pick_kb(items, "lvl"),
    )
    await callback.answer()


@router.callback_query(F.data == "mgr:rm")
async def manage_rm(callback: CallbackQuery, storage: Storage, settings: Settings) -> None:
    if _need_panel(callback, storage, settings) is None:
        await _deny_panel(callback)
        return
    items = _staff_tuples(storage)
    if not items:
        await callback.answer("Состав пустой", show_alert=True)
        return
    await callback.message.edit_text("Кого снять с должности?", reply_markup=staff_pick_kb(items, "rm"))
    await callback.answer()


@router.callback_query(F.data == "mgr:pun")
async def manage_pun(callback: CallbackQuery, storage: Storage, settings: Settings) -> None:
    if _need_panel(callback, storage, settings) is None:
        await _deny_panel(callback)
        return
    items = _staff_tuples(storage)
    if not items:
        await callback.answer("Состав пустой", show_alert=True)
        return
    await callback.message.edit_text("Кому выдать наказание?", reply_markup=staff_pick_kb(items, "pun"))
    await callback.answer()


@router.callback_query(F.data == "mgr:clr")
async def manage_clr(callback: CallbackQuery, storage: Storage, settings: Settings) -> None:
    if _need_panel(callback, storage, settings) is None:
        await _deny_panel(callback)
        return
    items = _staff_tuples(storage)
    if not items:
        await callback.answer("Состав пустой", show_alert=True)
        return
    await callback.message.edit_text("С кого снять наказание?", reply_markup=staff_pick_kb(items, "clr"))
    await callback.answer()


@router.callback_query(F.data.startswith("page:"))
async def manage_page(callback: CallbackQuery, storage: Storage, settings: Settings) -> None:
    if _need_panel(callback, storage, settings) is None:
        await _deny_panel(callback)
        return
    _, action, page_s = callback.data.split(":")
    await callback.message.edit_reply_markup(
        reply_markup=staff_pick_kb(_staff_tuples(storage), action, int(page_s))
    )
    await callback.answer()


@router.callback_query(F.data.startswith("pick:"))
async def manage_pick(
    callback: CallbackQuery, storage: Storage, settings: Settings, state: FSMContext
) -> None:
    actor = _need_panel(callback, storage, settings)
    if actor is None and not is_curator(storage, settings, callback.from_user.id):
        await _deny_panel(callback)
        return
    _, action, raw_id = callback.data.split(":")
    target_id = int(raw_id)
    if action == "currm":
        if not is_curator(storage, settings, callback.from_user.id):
            await callback.answer("Только куратор", show_alert=True)
            return
        nick = next((n for uid, n in storage.list_curators() if uid == target_id), str(target_id))
        ok = storage.remove_curator(target_id)
        text = (
            f"{nick} больше не куратор бота."
            if ok
            else "Нельзя убрать последнего куратора."
        )
        await callback.message.edit_text(
            text,
            reply_markup=manage_root_kb(is_curator(storage, settings, callback.from_user.id)),
        )
        await callback.answer()
        return
    target = storage.get_admin(target_id)
    if not target:
        await callback.answer("Человек не найден", show_alert=True)
        return
    actor = _actor(storage, callback.from_user.id)
    if not can_edit_target(storage, settings, callback.from_user.id, actor, target):
        await callback.answer("Этого человека тебе менять нельзя", show_alert=True)
        return

    if action == "lvl":
        levels = assignable_levels(storage, settings, callback.from_user.id, actor)
        await state.update_data(target_id=target_id)
        await callback.message.edit_text(
            f"{target.nick} сейчас {target.level} — {level_title(target.level)}\nНовый уровень:",
            reply_markup=levels_kb(levels, "setlvl"),
        )
    elif action == "rm":
        await callback.message.edit_text(
            f"Снять {target.nick} ({target.level} — {level_title(target.level)})?",
            reply_markup=confirm_kb("rm", target_id),
        )
    elif action == "pun":
        await state.set_state(ManageFSM.punish_text)
        await state.update_data(target_id=target_id)
        await callback.message.edit_text(
            f"Напиши наказание для {target.nick} (например: выговор 7 дней)."
        )
    elif action == "clr":
        target.punishment = ""
        storage.upsert_admin(target)
        await callback.message.edit_text(
            f"С {target.nick} снято наказание.",
            reply_markup=manage_root_kb(is_curator(storage, settings, callback.from_user.id)),
        )
    await callback.answer()


@router.callback_query(F.data.startswith("setlvl:"))
async def manage_set_lvl(
    callback: CallbackQuery, state: FSMContext, storage: Storage, settings: Settings
) -> None:
    actor = _actor(storage, callback.from_user.id)
    levels = assignable_levels(storage, settings, callback.from_user.id, actor)
    level = normalize_level(callback.data.split(":", 1)[1])
    if level not in levels:
        await callback.answer("Этот уровень тебе нельзя ставить", show_alert=True)
        return
    data = await state.get_data()
    target = storage.get_admin(int(data.get("target_id") or 0))
    if not target or not can_edit_target(storage, settings, callback.from_user.id, actor, target):
        await callback.answer("Нельзя", show_alert=True)
        return
    target.level = level
    storage.upsert_admin(target)
    await state.clear()
    await callback.message.edit_text(
        f"{target.nick}: уровень {level} — {level_title(level)}",
        reply_markup=manage_root_kb(is_curator(storage, settings, callback.from_user.id)),
    )
    try:
        await callback.bot.send_message(
            target.telegram_id,
            f"Твой уровень на сервере 78 изменён: {level} — {level_title(level)}",
        )
    except Exception:
        pass
    await callback.answer("Готово")


@router.callback_query(F.data.startswith("ok:rm:"))
async def manage_rm_ok(callback: CallbackQuery, storage: Storage, settings: Settings) -> None:
    actor = _actor(storage, callback.from_user.id)
    target_id = int(callback.data.split(":")[2])
    target = storage.get_admin(target_id)
    if not target or not can_edit_target(storage, settings, callback.from_user.id, actor, target):
        await callback.answer("Нельзя", show_alert=True)
        return
    if is_curator(storage, settings, target_id) and not is_curator(storage, settings, callback.from_user.id):
        await callback.answer("Куратора снимает только другой куратор", show_alert=True)
        return
    storage.delete_admin(target_id)
    await callback.message.edit_text(
        f"{target.nick} снят с администрации.",
        reply_markup=manage_root_kb(is_curator(storage, settings, callback.from_user.id)),
    )
    try:
        await callback.bot.send_message(target_id, "Тебя сняли с администрации сервера 78.")
    except Exception:
        pass
    await callback.answer("Снят")


@router.message(ManageFSM.punish_text, F.text)
async def manage_pun_save(
    message: Message, state: FSMContext, storage: Storage, settings: Settings
) -> None:
    if message.text == BTN_CANCEL:
        return
    data = await state.get_data()
    target = storage.get_admin(int(data.get("target_id") or 0))
    actor = _actor(storage, message.from_user.id)
    await state.clear()
    if not target or not can_edit_target(storage, settings, message.from_user.id, actor, target):
        await message.answer("Нельзя выдать наказание.")
        return
    target.punishment = message.text.strip()
    storage.upsert_admin(target)
    await message.answer(f"{target.nick}: наказание записано — {target.punishment}")
    try:
        await message.bot.send_message(
            target.telegram_id, f"Тебе выдано наказание: {target.punishment}"
        )
    except Exception:
        pass


@router.callback_query(F.data == "mgr:cur")
async def manage_cur(callback: CallbackQuery, storage: Storage, settings: Settings) -> None:
    if not is_curator(storage, settings, callback.from_user.id):
        await callback.answer("Только кураторы бота", show_alert=True)
        return
    lines = ["👥 Кураторы бота (их может быть несколько, не один владелец):", ""]
    for user_id, nick in storage.list_curators():
        lines.append(f"• {nick} — <code>{user_id}</code>")
    await callback.message.edit_text("\n".join(lines), reply_markup=curators_kb())
    await callback.answer()


@router.callback_query(F.data == "mgr:curadd")
async def manage_cur_add(
    callback: CallbackQuery, storage: Storage, settings: Settings, state: FSMContext
) -> None:
    if not is_curator(storage, settings, callback.from_user.id):
        await callback.answer("Только куратор", show_alert=True)
        return
    await state.set_state(ManageFSM.curator_id)
    await callback.message.edit_text(
        "Пришли Telegram ID нового куратора или перешли его сообщение."
    )
    await callback.answer()


@router.message(ManageFSM.curator_id)
async def manage_cur_id(
    message: Message, state: FSMContext, storage: Storage, settings: Settings
) -> None:
    if message.text == BTN_CANCEL:
        return
    if not is_curator(storage, settings, message.from_user.id):
        await state.clear()
        return
    target_id: int | None = None
    nick = "куратор"
    if message.forward_from:
        target_id = message.forward_from.id
        nick = message.forward_from.full_name
    elif message.text and message.text.strip().isdigit():
        target_id = int(message.text.strip())
        existing = storage.get_admin(target_id)
        nick = existing.nick if existing else f"id:{target_id}"
    if not target_id:
        await message.answer("Нужен ID или пересланное сообщение.")
        return
    storage.add_curator(target_id, nick)
    admin = storage.get_admin(target_id)
    if admin and float(admin.level) < 4:
        admin.level = "4"
        storage.upsert_admin(admin)
    await state.clear()
    await message.answer(
        f"Куратор добавлен: {nick} (<code>{target_id}</code>).\n"
        "Он тоже может назначать админов и других кураторов."
    )
    try:
        await message.bot.send_message(
            target_id,
            "Тебя сделали куратором бота администрации сервера 78. Нажми /start",
        )
    except Exception:
        pass


@router.callback_query(F.data == "mgr:currm")
async def manage_cur_rm(callback: CallbackQuery, storage: Storage, settings: Settings) -> None:
    if not is_curator(storage, settings, callback.from_user.id):
        await callback.answer("Только куратор", show_alert=True)
        return
    items: list[tuple[int, str, str]] = []
    for user_id, nick in storage.list_curators():
        admin = storage.get_admin(user_id)
        items.append((user_id, nick, admin.level if admin else "кур."))
    if not items:
        await callback.answer("Кураторов нет", show_alert=True)
        return
    await callback.message.edit_text(
        "Кого убрать из кураторов? Последнего убрать нельзя.",
        reply_markup=staff_pick_kb(items, "currm"),
    )
    await callback.answer()
