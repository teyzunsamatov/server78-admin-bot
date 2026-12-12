from __future__ import annotations

from bot.config import Settings
from bot.ranks import RANKS
from bot.storage import Admin, Storage


def is_curator(storage: Storage, settings: Settings, user_id: int) -> bool:
    return storage.is_curator(user_id) or user_id in settings.chief_ids


def can_review_apps(storage: Storage, settings: Settings, user_id: int, admin: Admin | None) -> bool:
    return is_curator(storage, settings, user_id)


def can_open_staff_panel(storage: Storage, settings: Settings, user_id: int, admin: Admin | None) -> bool:
    return is_curator(storage, settings, user_id)


def assignable_levels(storage: Storage, settings: Settings, user_id: int, admin: Admin | None) -> list[str]:
    if not is_curator(storage, settings, user_id):
        return []
    return list(RANKS.keys())


def can_edit_target(
    storage: Storage,
    settings: Settings,
    actor_id: int,
    actor: Admin | None,
    target: Admin,
) -> bool:
    return is_curator(storage, settings, actor_id)
