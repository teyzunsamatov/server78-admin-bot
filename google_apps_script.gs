// Google Apps Script — мост между ботом и УЖЕ СУЩЕСТВУЮЩЕЙ Google Таблицей.
//
// ВАЖНО: этот код вставляется ВНУТРИ нужной таблицы:
//   Расширения → Apps Script → удалить всё → вставить → Развернуть → Веб-приложение.
// Новая таблица не создаётся, лист не очищается. Строки обновляются по telegram_id,
// неизвестные ID добавляются в конец. Все остальные столбцы и листы остаются как есть.
//
// Если лист называется иначе — поменяй SHEET_NAME ниже.

const SHEET_NAME = "Админы";

// Имена столбцов в шапке — ищем по совпадениям (регистр не важен).
const HEADERS = {
  telegram_id: ["telegram_id", "id", "tg_id", "id телеграм", "телеграм id"],
  nick: ["ник", "nick", "ник игрока"],
  level: ["уровень", "level", "должность"],
  points: ["балл", "баллы", "points"],
  reports: ["репорты", "репорт", "reports"],
  days: ["дни", "дней", "days"],
  punishment: ["наказание", "punishment"],
  positions: ["должности", "доп. должности", "positions"],
  sphere: ["сфера", "sphere"],
  updated_at: ["обновлено", "updated", "updated_at", "дата обновления"],
};

// Порядок полей, который присылает бот.
const BOT_FIELDS = [
  "telegram_id", "nick", "level", "points", "reports",
  "days", "punishment", "positions", "sphere",
];

function findCol(headers, aliases) {
  for (let i = 0; i < headers.length; i++) {
    const h = String(headers[i] || "").trim().toLowerCase();
    for (let j = 0; j < aliases.length; j++) {
      if (h === aliases[j].toLowerCase()) return i;
    }
  }
  return -1;
}

function doGet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
  const last = sh.getLastRow();
  const values = last > 1
    ? sh.getRange(2, 1, last - 1, Math.max(sh.getLastColumn(), 9)).getValues()
    : [];
  const rows = values.map(function (r) {
    return [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8]];
  });
  return ContentService.createTextOutput(JSON.stringify({ rows: rows }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];

  const lastCol = Math.max(sh.getLastColumn(), 1);
  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  const cols = {};
  Object.keys(HEADERS).forEach(function (k) { cols[k] = findCol(headers, HEADERS[k]); });

  // Если колонки telegram_id нет — допишем её в конец шапки.
  if (cols.telegram_id < 0) {
    sh.getRange(1, lastCol + 1).setValue("telegram_id");
    cols.telegram_id = lastCol;
    headers.push("telegram_id");
  }

  // Индекс существующих строк по ID (только читаем, ничего не удаляем).
  const lastRow = Math.max(sh.getLastRow(), 1);
  const index = {};
  if (lastRow > 1) {
    const values = sh.getRange(2, 1, lastRow - 1, Math.max(sh.getLastColumn(), cols.telegram_id + 1)).getValues();
    values.forEach(function (r, i) {
      const id = String(r[cols.telegram_id] || "").trim();
      if (id) index[id] = i + 2;
    });
  }

  (data.rows || []).forEach(function (row) {
    const id = String(row[0] || "").trim();
    if (!id) return;
    let target = index[id];
    if (!target) {
      target = sh.getLastRow() + 1;
      index[id] = target;
    }

    BOT_FIELDS.forEach(function (key, i) {
      const col = cols[key];
      if (col < 0) return;
      const value = row[i] == null ? "" : row[i];
      sh.getRange(target, col + 1).setValue(value);
    });
    if (cols.updated_at >= 0 && data.updated_at) {
      sh.getRange(target, cols.updated_at + 1).setValue(data.updated_at);
    }
  });

  // История наказаний — отдельный лист.
  if (data.punishments && data.punishments.length) {
    let ph = ss.getSheetByName("Наказания");
    if (!ph) ph = ss.insertSheet("Наказания");
    ph.clear();
    ph.appendRow(["id", "telegram_id", "ник", "тип", "причина", "выдал", "дата"]);
    data.punishments.forEach(function (p) {
      ph.appendRow([
        p.id, p.target_id, p.nick,
        p.type === "pred" ? "Предупреждение" : "Выговор",
        p.reason, p.by, p.date,
      ]);
    });
  }

  return ContentService.createTextOutput("OK");
}
