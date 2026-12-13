// Google Apps Script — мост между ботом и Google Таблицей.
// 1. Создай Google Таблицу.
// 2. Расширения → Apps Script, удали всё и вставь этот код.
// 3. Разверни → Новое развёртывание → Веб-приложение.
//    Исполнять от лица: «Я». Доступ: «Все». Скопируй ссылку .../exec.
// 4. В боте: «👑 Управление составом» → «📊 Привязать Google таблицу» → пришли ссылку.

const SHEET_NAME = "Админы";

function doGet() {
  return ContentService.createTextOutput("Google Sheets bridge is alive");
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  sh.clear();
  sh.appendRow([
    "telegram_id", "ник", "уровень", "балл", "репорты", "дни",
    "наказание", "должности", "сфера", "обновлено"
  ]);
  (data.rows || []).forEach(function (row) {
    sh.appendRow(row.concat([data.updated_at || ""]));
  });
  return ContentService.createTextOutput("OK").setMimeType(ContentService.MimeType.TEXT);
}
