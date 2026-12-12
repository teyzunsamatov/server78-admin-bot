from bot.ranks import RANKS, level_title, next_level
from bot.storage import Admin, Application

KIND_LABEL = {
    "promote": "повышение",
    "unpunish": "снятие наказания",
}

STATUS_LABEL = {
    "pending": "на рассмотрении",
    "approved": "одобрена",
    "rejected": "отклонена",
}


def ranks_list() -> str:
    lines = ["Уровни администрации сервера 78:", ""]
    for key in ("1", "2", "2.5", "3", "4"):
        lines.append(f"{key} — {RANKS[key]}")
    return "\n".join(lines)


def profile_text(admin: Admin) -> str:
    punishment = admin.punishment or "нет"
    nxt = next_level(admin.level)
    nxt_line = (
        f"Следующий уровень: {nxt} — {level_title(nxt)}"
        if nxt
        else "Вы на максимальном уровне"
    )
    return (
        "👤 <b>Профиль администратора</b>\n"
        "Сервер 78\n\n"
        f"Ник: <b>{admin.nick}</b>\n"
        f"Уровень: <b>{admin.level}</b> — {level_title(admin.level)}\n"
        f"Балл: <b>{admin.points}</b>\n"
        f"Репорты: <b>{admin.reports}</b>\n"
        f"Дней в админке: <b>{admin.days}</b>\n"
        f"Наказание: <b>{punishment}</b>\n\n"
        f"{nxt_line}"
    )


def staff_text(admins: list[Admin]) -> str:
    if not admins:
        return "Состав пустой. Куратор может назначить админов в «Управление составом»."
    grouped: dict[str, list[Admin]] = {k: [] for k in ("4", "3", "2.5", "2", "1")}
    for admin in admins:
        grouped.setdefault(admin.level, []).append(admin)
    lines = ["📋 <b>Администрация сервера 78</b>", ""]
    for level in ("4", "3", "2.5", "2", "1"):
        people = grouped.get(level) or []
        if not people:
            continue
        lines.append(f"<b>{level} — {level_title(level)}</b>")
        for admin in people:
            lines.append(
                f"• {admin.nick} | балл {admin.points} | репорты {admin.reports} | дней {admin.days}"
            )
        lines.append("")
    return "\n".join(lines).strip()


def application_card(app: Application) -> str:
    return (
        f"📄 Заявка #{app.id} ({KIND_LABEL.get(app.kind, app.kind)})\n"
        f"От: {app.nick} (ур. {app.level} — {level_title(app.level)})\n"
        f"Статус: {STATUS_LABEL.get(app.status, app.status)}\n"
        f"Дата: {app.created_at}\n\n"
        f"{app.text}"
    )
