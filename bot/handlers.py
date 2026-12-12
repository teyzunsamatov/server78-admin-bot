from __future__ import annotations

from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, Message

from bot.config import Settings
from bot.access import can_open_staff_panel, can_review_apps, is_curator
from bot.keyboards import (
    BTN_CANCEL,
    BTN_MY_APPS,
    BTN_PROFILE,
    BTN_PROMOTE,
    BTN_REVIEW,
    BTN_STAFF,
    BTN_UNPUNISH,
    cancel_kb,
    main_menu,
    review_kb,
)
from bot.ranks import level_title, next_level, normalize_level
from bot.storage import Admin, Storage
from bot.texts import application_card, profile_text, ranks_list, staff_text

router = Router()


class ApplyFSM(StatesGroup):
    waiting_promote = State()
    waiting_unpunish = State()


class BindFSM(StatesGroup):
    waiting_row = State()


def _menu(storage: Storage, settings: Settings, user_id: int, admin: Admin | None):
    return main_menu(
        admin.level if admin else None,
        can_review_apps(storage, settings, user_id, admin),
        can_open_staff_panel(storage, settings, user_id, admin),
    )


@router.message(CommandStart())
async def start(message: Message, storage: Storage, settings: Settings) -> None:
    if storage.curator_count() == 0:
        nick = message.from_user.full_name
        storage.add_curator(message.from_user.id, nick)
        storage.upsert_admin(
            Admin(
                telegram_id=message.from_user.id,
                nick=nick,
                level="4",
                points="0",
                reports="0",
                days="0",
                punishment="",
            )
        )
        admin = storage.get_admin(message.from_user.id)
        await message.answer(
            "Ты первый, кто запустил бота, поэтому стал <b>куратором</b> — не единственный владелец.\n"
            "Через «Управление составом» назначь других админов и ещё кураторов, чтобы бот не зависел от одного человека.",
            reply_markup=_menu(storage, settings, message.from_user.id, admin),
        )
        return

    admin = storage.get_admin(message.from_user.id)
    text = (
        "Бот администрации <b>сервера 78</b>.\n"
        "Состав назначают только кураторы бота. Уровни 1–4 сами никого не ставят.\n\n"
        f"{ranks_list()}\n\n"
    )
    if is_curator(storage, settings, message.from_user.id):
        text += "Ты куратор бота. Можешь назначать админов и других кураторов."
    elif admin:
        text += "Ты в составе. Профиль и заявки — кнопками ниже."
    else:
        text += "Тебя ещё нет в составе. Попроси куратора бота назначить тебя."
    await message.answer(text, reply_markup=_menu(storage, settings, message.from_user.id, admin))


@router.message(F.text == BTN_CANCEL)
@router.message(Command("cancel"))
async def cancel(message: Message, state: FSMContext, storage: Storage, settings: Settings) -> None:
    await state.clear()
    admin = storage.get_admin(message.from_user.id)
    await message.answer("Отменено.", reply_markup=_menu(storage, settings, message.from_user.id, admin))


@router.message(F.text == BTN_PROFILE)
@router.message(Command("profile"))
async def profile(message: Message, storage: Storage) -> None:
    admin = storage.get_admin(message.from_user.id)
    if not admin:
        await message.answer("Тебя нет в таблице администрации. Нужна привязка через /bind.")
        return
    await message.answer(profile_text(admin))


@router.message(F.text == BTN_STAFF)
@router.message(Command("staff"))
async def staff(message: Message, storage: Storage) -> None:
    await message.answer(staff_text(storage.list_admins()))


@router.message(F.text == BTN_PROMOTE)
async def promote_start(message: Message, state: FSMContext, storage: Storage) -> None:
    admin = storage.get_admin(message.from_user.id)
    if not admin:
        await message.answer("Сначала тебя должны добавить в таблицу.")
        return
    nxt = next_level(admin.level)
    if not nxt:
        await message.answer("Ты уже старший администратор — повышать некуда.")
        return
    await state.set_state(ApplyFSM.waiting_promote)
    await message.answer(
        "Заявка на повышение\n"
        f"Сейчас: {admin.level} — {level_title(admin.level)}\n"
        f"Следующий: {nxt} — {level_title(nxt)}\n\n"
        "Напиши обоснование: активность, репорты, срок, почему готов к повышению.",
        reply_markup=cancel_kb(),
    )


@router.message(ApplyFSM.waiting_promote, F.text)
async def promote_save(
    message: Message, state: FSMContext, storage: Storage, settings: Settings
) -> None:
    if message.text == BTN_CANCEL:
        return
    admin = storage.get_admin(message.from_user.id)
    if not admin:
        await state.clear()
        await message.answer("Профиль не найден.")
        return
    nxt = next_level(admin.level)
    text = (
        f"Запрос: {admin.level} → {nxt} ({level_title(nxt)})\n\n{message.text.strip()}"
    )
    app = storage.add_application(admin, "promote", text)
    await state.clear()
    await message.answer(
        f"Заявка #{app.id} отправлена старшим.",
        reply_markup=_menu(storage, settings, message.from_user.id, admin),
    )
    await _notify_reviewers(message, settings, storage, app.id)


@router.message(F.text == BTN_UNPUNISH)
async def unpunish_start(message: Message, state: FSMContext, storage: Storage) -> None:
    admin = storage.get_admin(message.from_user.id)
    if not admin:
        await message.answer("Сначала тебя должны добавить в таблицу.")
        return
    current = admin.punishment or "в таблице наказание не указано"
    await state.set_state(ApplyFSM.waiting_unpunish)
    await message.answer(
        "Заявка на снятие наказания\n"
        f"Сейчас в таблице: {current}\n\n"
        "Напиши, какое наказание снять и почему.",
        reply_markup=cancel_kb(),
    )


@router.message(ApplyFSM.waiting_unpunish, F.text)
async def unpunish_save(
    message: Message, state: FSMContext, storage: Storage, settings: Settings
) -> None:
    if message.text == BTN_CANCEL:
        return
    admin = storage.get_admin(message.from_user.id)
    if not admin:
        await state.clear()
        await message.answer("Профиль не найден.")
        return
    app = storage.add_application(admin, "unpunish", message.text.strip())
    await state.clear()
    await message.answer(
        f"Заявка #{app.id} отправлена старшим.",
        reply_markup=_menu(storage, settings, message.from_user.id, admin),
    )
    await _notify_reviewers(message, settings, storage, app.id)


@router.message(F.text == BTN_MY_APPS)
async def my_apps(message: Message, storage: Storage) -> None:
    apps = storage.my_applications(message.from_user.id)
    if not apps:
        await message.answer("У тебя пока нет заявок.")
        return
    chunks = [application_card(app) for app in apps]
    await message.answer("\n\n————\n\n".join(chunks))


@router.message(F.text == BTN_REVIEW)
@router.message(Command("review"))
async def review_list(message: Message, storage: Storage, settings: Settings) -> None:
    admin = storage.get_admin(message.from_user.id)
    if not can_review_apps(storage, settings, message.from_user.id, admin):
        await message.answer("Рассматривать заявки могут только кураторы бота.")
        return
    pending = storage.pending_applications()
    if not pending:
        await message.answer("Открытых заявок нет.")
        return
    for app in pending:
        await message.answer(application_card(app), reply_markup=review_kb(app.id))


@router.callback_query(F.data.startswith("app:"))
async def review_action(
    callback: CallbackQuery, storage: Storage, settings: Settings
) -> None:
    admin = storage.get_admin(callback.from_user.id)
    if not can_review_apps(storage, settings, callback.from_user.id, admin):
        await callback.answer("Нет прав", show_alert=True)
        return
    _, action, raw_id = callback.data.split(":")
    app = storage.get_application(int(raw_id))
    if not app or app.status != "pending":
        await callback.answer("Заявка уже обработана")
        return

    status = "approved" if action == "ok" else "rejected"
    updated = storage.set_application_status(app.id, status, callback.from_user.id)
    if updated and status == "approved":
        _apply_decision(storage, updated)

    result = "одобрена" if status == "approved" else "отклонена"
    await callback.message.edit_text(
        f"{application_card(updated)}\n\nРешение: {result}"
    )
    try:
        await callback.bot.send_message(
            app.telegram_id,
            f"Твоя заявка #{app.id} {result}.",
        )
    except Exception:
        pass
    await callback.answer("Готово")


@router.message(Command("bind"))
async def bind_start(
    message: Message, state: FSMContext, storage: Storage, settings: Settings
) -> None:
    admin = storage.get_admin(message.from_user.id)
    if not can_open_staff_panel(storage, settings, message.from_user.id, admin):
        await message.answer("Назначать людей можно через «Управление составом».")
        return
    await state.set_state(BindFSM.waiting_row)
    await message.answer(
        "Пришли строку:\n"
        "<code>telegram_id;ник;уровень;балл;репорты;дни;наказание</code>\n\n"
        "Пример:\n"
        "<code>123456789;Carl_Johnson;2;85;12;40;</code>\n"
        "Уровень: 1 / 2 / 2.5 / 3 / 4",
        reply_markup=cancel_kb(),
    )


@router.message(BindFSM.waiting_row, F.text)
async def bind_save(
    message: Message, state: FSMContext, storage: Storage, settings: Settings
) -> None:
    if message.text == BTN_CANCEL:
        return
    parts = [p.strip() for p in message.text.replace(",", ";").split(";")]
    if len(parts) < 3 or not parts[0].isdigit():
        await message.answer("Нужен формат: id;ник;уровень;балл;репорты;дни;наказание")
        return
    while len(parts) < 7:
        parts.append("")
    new_admin = Admin(
        telegram_id=int(parts[0]),
        nick=parts[1],
        level=normalize_level(parts[2]),
        points=parts[3] or "0",
        reports=parts[4] or "0",
        days=parts[5] or "0",
        punishment=parts[6],
    )
    storage.upsert_admin(new_admin)
    await state.clear()
    reviewer = storage.get_admin(message.from_user.id)
    await message.answer(
        f"Сохранено: {new_admin.nick} — ур. {new_admin.level} ({level_title(new_admin.level)})",
        reply_markup=_menu(storage, settings, message.from_user.id, reviewer),
    )


def _apply_decision(storage: Storage, app) -> None:
    admin = storage.get_admin(app.telegram_id)
    if not admin:
        return
    if app.kind == "promote":
        nxt = next_level(admin.level)
        if nxt:
            admin.level = nxt
            storage.upsert_admin(admin)
    elif app.kind == "unpunish":
        admin.punishment = ""
        storage.upsert_admin(admin)


async def _notify_reviewers(message: Message, settings: Settings, storage: Storage, app_id: int) -> None:
    app = storage.get_application(app_id)
    if not app:
        return
    targets: set[int] = {uid for uid, _ in storage.list_curators()}
    targets.update(settings.chief_ids)
    for admin in storage.list_admins():
        if can_review_apps(storage, settings, admin.telegram_id, admin):
            targets.add(admin.telegram_id)
    targets.discard(message.from_user.id)
    for user_id in targets:
        try:
            await message.bot.send_message(
                user_id, application_card(app), reply_markup=review_kb(app.id)
            )
        except Exception:
            continue
