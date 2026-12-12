from __future__ import annotations

import csv
import sqlite3
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from bot.config import Settings
from bot.ranks import normalize_level


ADMIN_FIELDS = ("telegram_id", "nick", "level", "points", "reports", "days", "punishment")


@dataclass
class Admin:
    telegram_id: int
    nick: str
    level: str
    points: str
    reports: str
    days: str
    punishment: str

    def as_row(self) -> dict[str, str]:
        return {
            "telegram_id": str(self.telegram_id),
            "nick": self.nick,
            "level": self.level,
            "points": self.points,
            "reports": self.reports,
            "days": self.days,
            "punishment": self.punishment,
        }


@dataclass
class Application:
    id: int
    kind: str
    telegram_id: int
    nick: str
    level: str
    text: str
    status: str
    created_at: str
    reviewer_id: int | None = None
    review_comment: str = ""


def _row_to_admin(row: dict[str, Any]) -> Admin | None:
    raw_id = str(row.get("telegram_id") or "").strip()
    if not raw_id.isdigit():
        return None
    return Admin(
        telegram_id=int(raw_id),
        nick=str(row.get("nick") or "").strip() or "Без ника",
        level=normalize_level(row.get("level")),
        points=str(row.get("points") or "0").strip(),
        reports=str(row.get("reports") or "0").strip(),
        days=str(row.get("days") or "0").strip(),
        punishment=str(row.get("punishment") or "").strip(),
    )


class Storage:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._ensure_csv()
        self._db = sqlite3.connect(settings.db_path, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        self._init_db()
        self._sheets = None
        if settings.use_google_sheets:
            self._connect_sheets()

    def _ensure_csv(self) -> None:
        path = self.settings.csv_path
        if not path.exists():
            with path.open("w", encoding="utf-8", newline="") as fh:
                writer = csv.DictWriter(fh, fieldnames=ADMIN_FIELDS)
                writer.writeheader()

    def _init_db(self) -> None:
        self._db.execute(
            """
            CREATE TABLE IF NOT EXISTS applications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                kind TEXT NOT NULL,
                telegram_id INTEGER NOT NULL,
                nick TEXT NOT NULL,
                level TEXT NOT NULL,
                text TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                reviewer_id INTEGER,
                review_comment TEXT DEFAULT ''
            )
            """
        )
        self._db.execute(
            """
            CREATE TABLE IF NOT EXISTS curators (
                telegram_id INTEGER PRIMARY KEY,
                nick TEXT NOT NULL,
                added_at TEXT NOT NULL
            )
            """
        )
        self._db.commit()
        self._seed_curators()

    def _connect_sheets(self) -> None:
        import gspread
        from google.oauth2.service_account import Credentials

        scopes = [
            "https://www.googleapis.com/auth/spreadsheets",
            "https://www.googleapis.com/auth/drive",
        ]
        creds = Credentials.from_service_account_file(
            self.settings.service_account_file, scopes=scopes
        )
        client = gspread.authorize(creds)
        self._sheets = client.open_by_key(self.settings.sheets_id)
        self._ensure_sheet(self.settings.admins_sheet, list(ADMIN_FIELDS))
        self._ensure_sheet(
            self.settings.apps_sheet,
            [
                "id",
                "kind",
                "telegram_id",
                "nick",
                "level",
                "text",
                "status",
                "created_at",
            ],
        )

    def _ensure_sheet(self, title: str, headers: list[str]) -> None:
        assert self._sheets is not None
        try:
            ws = self._sheets.worksheet(title)
        except Exception:
            ws = self._sheets.add_worksheet(title=title, rows=200, cols=len(headers) + 2)
            ws.append_row(headers)
            return
        existing = ws.row_values(1)
        if not existing:
            ws.append_row(headers)

    def _read_csv_admins(self) -> list[Admin]:
        admins: list[Admin] = []
        with self.settings.csv_path.open(encoding="utf-8", newline="") as fh:
            for row in csv.DictReader(fh):
                admin = _row_to_admin(row)
                if admin:
                    admins.append(admin)
        return admins

    def _write_csv_admins(self, admins: list[Admin]) -> None:
        with self.settings.csv_path.open("w", encoding="utf-8", newline="") as fh:
            writer = csv.DictWriter(fh, fieldnames=ADMIN_FIELDS)
            writer.writeheader()
            for admin in admins:
                writer.writerow(admin.as_row())

    def _read_sheet_admins(self) -> list[Admin]:
        assert self._sheets is not None
        ws = self._sheets.worksheet(self.settings.admins_sheet)
        admins: list[Admin] = []
        for row in ws.get_all_records():
            admin = _row_to_admin(row)
            if admin:
                admins.append(admin)
        return admins

    def list_admins(self) -> list[Admin]:
        if self._sheets is not None:
            try:
                return self._read_sheet_admins()
            except Exception:
                return self._read_csv_admins()
        return self._read_csv_admins()

    def get_admin(self, telegram_id: int) -> Admin | None:
        for admin in self.list_admins():
            if admin.telegram_id == telegram_id:
                return admin
        return None

    def upsert_admin(self, admin: Admin) -> None:
        admins = self.list_admins()
        replaced = False
        for i, item in enumerate(admins):
            if item.telegram_id == admin.telegram_id:
                admins[i] = admin
                replaced = True
                break
        if not replaced:
            admins.append(admin)
        self._write_csv_admins(admins)
        if self._sheets is not None:
            self._rewrite_sheet_admins(admins)

    def delete_admin(self, telegram_id: int) -> Admin | None:
        admins = self.list_admins()
        remaining: list[Admin] = []
        removed: Admin | None = None
        for item in admins:
            if item.telegram_id == telegram_id:
                removed = item
            else:
                remaining.append(item)
        if removed is None:
            return None
        self._write_csv_admins(remaining)
        if self._sheets is not None:
            self._rewrite_sheet_admins(remaining)
        return removed

    def _seed_curators(self) -> None:
        for user_id in self.settings.chief_ids:
            self._db.execute(
                """
                INSERT OR IGNORE INTO curators (telegram_id, nick, added_at)
                VALUES (?, ?, ?)
                """,
                (user_id, f"id:{user_id}", datetime.now().strftime("%Y-%m-%d %H:%M")),
            )
        self._db.commit()

    def is_curator(self, telegram_id: int) -> bool:
        row = self._db.execute(
            "SELECT 1 FROM curators WHERE telegram_id = ?", (telegram_id,)
        ).fetchone()
        return row is not None

    def list_curators(self) -> list[tuple[int, str]]:
        rows = self._db.execute(
            "SELECT telegram_id, nick FROM curators ORDER BY telegram_id"
        ).fetchall()
        return [(int(r["telegram_id"]), str(r["nick"])) for r in rows]

    def curator_count(self) -> int:
        row = self._db.execute("SELECT COUNT(*) AS n FROM curators").fetchone()
        return int(row["n"]) if row else 0

    def add_curator(self, telegram_id: int, nick: str) -> None:
        self._db.execute(
            """
            INSERT INTO curators (telegram_id, nick, added_at)
            VALUES (?, ?, ?)
            ON CONFLICT(telegram_id) DO UPDATE SET nick = excluded.nick
            """,
            (telegram_id, nick, datetime.now().strftime("%Y-%m-%d %H:%M")),
        )
        self._db.commit()

    def remove_curator(self, telegram_id: int) -> bool:
        if self.curator_count() <= 1 and self.is_curator(telegram_id):
            return False
        cur = self._db.execute(
            "DELETE FROM curators WHERE telegram_id = ?", (telegram_id,)
        )
        self._db.commit()
        return cur.rowcount > 0

    def _rewrite_sheet_admins(self, admins: list[Admin]) -> None:
        assert self._sheets is not None
        ws = self._sheets.worksheet(self.settings.admins_sheet)
        values = [list(ADMIN_FIELDS)] + [
            [admin.as_row()[field] for field in ADMIN_FIELDS] for admin in admins
        ]
        ws.clear()
        ws.update("A1", values)

    def add_application(self, admin: Admin, kind: str, text: str) -> Application:
        created = datetime.now().strftime("%Y-%m-%d %H:%M")
        cur = self._db.execute(
            """
            INSERT INTO applications (kind, telegram_id, nick, level, text, status, created_at)
            VALUES (?, ?, ?, ?, ?, 'pending', ?)
            """,
            (kind, admin.telegram_id, admin.nick, admin.level, text, created),
        )
        self._db.commit()
        app = Application(
            id=int(cur.lastrowid),
            kind=kind,
            telegram_id=admin.telegram_id,
            nick=admin.nick,
            level=admin.level,
            text=text,
            status="pending",
            created_at=created,
        )
        if self._sheets is not None:
            try:
                ws = self._sheets.worksheet(self.settings.apps_sheet)
                ws.append_row(
                    [
                        app.id,
                        kind,
                        admin.telegram_id,
                        admin.nick,
                        admin.level,
                        text,
                        "pending",
                        created,
                    ]
                )
            except Exception:
                pass
        return app

    def get_application(self, app_id: int) -> Application | None:
        row = self._db.execute(
            "SELECT * FROM applications WHERE id = ?", (app_id,)
        ).fetchone()
        return self._app_from_row(row) if row else None

    def pending_applications(self) -> list[Application]:
        rows = self._db.execute(
            "SELECT * FROM applications WHERE status = 'pending' ORDER BY id DESC"
        ).fetchall()
        return [self._app_from_row(r) for r in rows]

    def my_applications(self, telegram_id: int) -> list[Application]:
        rows = self._db.execute(
            "SELECT * FROM applications WHERE telegram_id = ? ORDER BY id DESC LIMIT 10",
            (telegram_id,),
        ).fetchall()
        return [self._app_from_row(r) for r in rows]

    def set_application_status(
        self, app_id: int, status: str, reviewer_id: int, comment: str = ""
    ) -> Application | None:
        self._db.execute(
            """
            UPDATE applications
            SET status = ?, reviewer_id = ?, review_comment = ?
            WHERE id = ?
            """,
            (status, reviewer_id, comment, app_id),
        )
        self._db.commit()
        return self.get_application(app_id)

    @staticmethod
    def _app_from_row(row: sqlite3.Row) -> Application:
        return Application(
            id=row["id"],
            kind=row["kind"],
            telegram_id=row["telegram_id"],
            nick=row["nick"],
            level=row["level"],
            text=row["text"],
            status=row["status"],
            created_at=row["created_at"],
            reviewer_id=row["reviewer_id"],
            review_comment=row["review_comment"] or "",
        )


def copy_example_if_needed(example: Path, dest: Path) -> None:
    if not dest.exists() and example.exists():
        dest.write_text(example.read_text(encoding="utf-8"), encoding="utf-8")
