from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")


def _ids(raw: str) -> set[int]:
    result: set[int] = set()
    for part in raw.replace(" ", "").split(","):
        if part.isdigit():
            result.add(int(part))
    return result


@dataclass(frozen=True)
class Settings:
    bot_token: str
    chief_ids: set[int]
    data_dir: Path
    csv_path: Path
    db_path: Path
    sheets_id: str
    service_account_file: Path
    admins_sheet: str
    apps_sheet: str

    @property
    def use_google_sheets(self) -> bool:
        return bool(self.sheets_id) and self.service_account_file.exists()


def load_settings() -> Settings:
    token = os.getenv("BOT_TOKEN", "").strip()
    if not token or token.startswith("123456"):
        raise RuntimeError("Укажи BOT_TOKEN в файле .env")

    data_dir = ROOT / "data"
    data_dir.mkdir(exist_ok=True)
    (ROOT / "credentials").mkdir(exist_ok=True)

    service_account = Path(
        os.getenv("GOOGLE_SERVICE_ACCOUNT_FILE", "credentials/service_account.json")
    )
    if not service_account.is_absolute():
        service_account = ROOT / service_account

    return Settings(
        bot_token=token,
        chief_ids=_ids(os.getenv("CHIEF_IDS", "")),
        data_dir=data_dir,
        csv_path=data_dir / "admins.csv",
        db_path=data_dir / "bot.db",
        sheets_id=os.getenv("GOOGLE_SHEETS_ID", "").strip(),
        service_account_file=service_account,
        admins_sheet=os.getenv("GOOGLE_ADMINS_SHEET", "Админы"),
        apps_sheet=os.getenv("GOOGLE_APPS_SHEET", "Заявки"),
    )
