// Telegram-бот администрации сервера 78 — Cloudflare Workers (webhook).
// secrets: BOT_TOKEN, WEBHOOK_SECRET; опционально CHIEF_IDS.

/* ================= Данные ================= */

const MAIN = [
  { key: "11", title: "Специальный администратор", power: 11 },
  { key: "10", title: "Заместитель специального администратора", power: 10 },
  { key: "9", title: "Главный администратор", power: 9 },
  { key: "8", title: "Осн. Заместитель ГА", power: 8 },
  { key: "7", title: "Заместитель ГА", power: 7 },
  { key: "6", title: "Куратор сферы", power: 6 },
  { key: "5", title: "Заместитель куратора сферы", power: 5 },
  { key: "4", title: "Старший администратор", power: 4 },
  { key: "3", title: "Администратор", power: 3 },
  { key: "2.5", title: "Старший модератор", power: 2.5 },
  { key: "2", title: "Модератор", power: 2 },
  { key: "1", title: "Младший модератор", power: 1 },
];

const SPHERES = ["Администрация", "Организации", "Агенты поддержки"];

// cat: main | sphere | control | unofficial
const POSITIONS = [
  ...MAIN.map((m) => ({ ...m, cat: "main", req: "" })),
  { key: "cur_a", title: "Куратор администрации", power: 6, cat: "sphere", req: "Старший администратор, доверие и рекомендации руководства, 16 лет", minLevel: 4, age: 16, ageException: true },
  { key: "dep_a", title: "Заместитель КА", power: 5, cat: "sphere", req: "Администратор (чаще Старший администратор), рекомендация ЗГА/ОЗГА/ГА", minLevel: 4 },
  { key: "cur_o", title: "Куратор организаций", power: 6, cat: "sphere", req: "Старший администратор, доверие и рекомендации руководства, 16 лет", minLevel: 4, age: 16, ageException: true },
  { key: "dep_o", title: "Заместитель КО", power: 5, cat: "sphere", req: "Администратор (чаще Старший администратор), рекомендация ЗГА/ОЗГА/ГА", minLevel: 4 },
  { key: "cur_ap", title: "Куратор агентов поддержки", power: 6, cat: "sphere", req: "Старший администратор, доверие и рекомендации руководства, 16 лет", minLevel: 4, age: 16, ageException: true },
  { key: "dep_ap", title: "Заместитель КАП", power: 5, cat: "sphere", req: "Администратор (чаще Старший администратор), рекомендация ЗГА/ОЗГА/ГА", minLevel: 4 },

  { key: "sup_sil", title: "Старший следящий за Сил. Орг.", power: 5, cat: "control", req: "Администратор, ответственный, адекватный, грамотный", minLevel: 3 },
  { key: "sup_sil_1", title: "Следящие за ФСБ/ФСИН/МО/ГИБДД/УМВД", power: 3, cat: "control", req: "Модератор, грамотный, адекватный, ответственный", minLevel: 2 },
  { key: "sup_soc", title: "Старший следящий за Соц. Орг.", power: 5, cat: "control", req: "Администратор, ответственный, адекватный, грамотный", minLevel: 3 },
  { key: "sup_soc_1", title: "Следящие за СМИ/ЦБ/Пра-во", power: 3, cat: "control", req: "Модератор, грамотный, адекватный, ответственный", minLevel: 2 },
  { key: "sup_crim", title: "Старший следящий за Крим. Орг.", power: 5, cat: "control", req: "Администратор, ответственный, адекватный, грамотный", minLevel: 3 },
  { key: "sup_crim_1", title: "Следящие за А-ОПГ/Б-ОПГ/Л-ОПГ", power: 3, cat: "control", req: "Модератор, грамотный, адекватный, ответственный", minLevel: 2 },
  { key: "sup_ap", title: "Старший следящий за АП", power: 5, cat: "control", req: "Администратор, ответственный, адекватный, грамотный", minLevel: 3 },
  { key: "sup_ap_1", title: "Следящие за АП", power: 3, cat: "control", req: "Модератор, грамотный, адекватный, ответственный", minLevel: 2 },

  { key: "forum_head", title: "Главный куратор форума", power: 5, cat: "unofficial", req: "Старший администратор (иногда Администратор), доступ к логам", minLevel: 4, prev: "forum_dep" },
  { key: "forum_dep", title: "Заместитель ГКФ", power: 4.5, cat: "unofficial", req: "Администратор (иногда Старший модератор)", minLevel: 3, prev: "forum_senior" },
  { key: "forum_senior", title: "Старший куратор форума", power: 4, cat: "unofficial", req: "Старший модератор", minLevel: 2.5 },
  { key: "forum_cur", title: "Куратор форума", power: 3, cat: "unofficial", req: "Модератор", minLevel: 2 },

  { key: "bs_head", title: "Главный следящий за БС", power: 5, cat: "unofficial", req: "Модератор + Зам. ГС БС", minLevel: 2, prev: "bs_dep" },
  { key: "bs_dep", title: "Заместитель ГС БС", power: 4.5, cat: "unofficial", req: "Модератор + Старший следящий за БС", minLevel: 2, prev: "bs_senior" },
  { key: "bs_senior", title: "Старший следящий за БС", power: 4, cat: "unofficial", req: "Модератор (исключительно Младший модератор)", minLevel: 2, prev: "bs_cur" },
  { key: "bs_cur", title: "Следящий за БС", power: 3, cat: "unofficial", req: "Младший модератор, следить за семейными битвами", minLevel: 1 },

  { key: "editor_head", title: "Главный редактор группы", power: 5, cat: "unofficial", req: "Модератор + Зам. ГРГ", minLevel: 2, prev: "editor_dep" },
  { key: "editor_dep", title: "Заместитель ГРГ", power: 4.5, cat: "unofficial", req: "Модератор + Старший редактор группы", minLevel: 2, prev: "editor_senior" },
  { key: "editor_senior", title: "Старший редактор группы", power: 4, cat: "unofficial", req: "Модератор (исключительно Младший модератор)", minLevel: 2 },
  { key: "editor", title: "Редактор группы", power: 3, cat: "unofficial", req: "Младший модератор, грамотный деловой стиль", minLevel: 1 },
];

const BY_KEY = Object.fromEntries(POSITIONS.map((p) => [p.key, p]));
const NEXT = { "1": "2", "2": "2.5", "2.5": "3", "3": "4", "4": "5", "5": "6", "6": "7", "7": "8", "8": "9", "9": "10", "10": "11" };
const CAT_TITLE = {
  main: "🏛 Основная иерархия",
  sphere: "🌟 Руководство сфер",
  control: "⚡ Следящая администрация",
  unofficial: "✨ Неофициальные должности",
};

const OWNER_ID = 6564808901;
const OWNER_VK = "https://vk.ru/id1035513237";

const BTN = {
  PROFILE: "👤 Мой профиль", PROMOTE: "⬆️ Заявка на повышение", UNPUNISH: "⚖️ Снятие наказания",
  MY_APPS: "📄 Мои заявки", REVIEW: "🛡 Заявки на рассмотрение", STAFF: "📋 Состав администрации",
  MANAGE: "👑 Управление составом", AUTH: "🔐 Авторизация (стать админом)",
  RULES: "📜 Правила сервера", POSTS: "📖 Должности", STATUS: "📊 Состояние бота",
  BUG: "🐛 Сообщить об ошибке", SHEETS: "📊 Привязать Google таблицу", AGE: "🎂 Указать возраст",
  PUNHIST: "📜 История наказаний", CANCEL: "❌ Отмена",
};

function esc(v) { return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function levelTitle(v) { return BY_KEY[String(v)]?.title || "Неизвестно"; }
function levelPower(v) { return BY_KEY[String(v)]?.power ?? 0; }
function nextLevel(v) { return NEXT[String(v)] || null; }
function now() { return new Date().toISOString().slice(0, 16).replace("T", " "); }
function maxAssign(power) {
  if (power >= 11) return 11;
  if (power >= 10) return 10;
  if (power >= 9) return 8;
  if (power >= 8) return 7;
  if (power >= 7) return 6;
  if (power >= 6) return 5;
  if (power >= 5) return 4;
  if (power >= 4) return 3;
  return 0;
}
function canAssign(actorPower, pos) {
  if (pos.cat === "unofficial" && actorPower < 9) return false;
  if (pos.cat === "control" && actorPower < 6) return false;
  return pos.power <= maxAssign(actorPower);
}
function checkReq(admin, pos) {
  const needAge = pos.age || 15;
  if (!admin.age || admin.age < needAge) {
    if (!(pos.ageException && admin.age >= 15)) return false;
  }
  if (!pos.minLevel) return true;
  if (levelPower(admin.level) < pos.minLevel) return false;
  if (pos.prev && !(admin.positions || []).includes(pos.prev)) return false;
  return true;
}

/* ================= KV ================= */
async function getKV(env, key, fallback) {
  const raw = await env.BOT_KV.get(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}
async function setKV(env, key, value) { await env.BOT_KV.put(key, JSON.stringify(value)); }
const getAdmins = (env) => getKV(env, "admins", []);
async function syncSheet(env, admins) {
  const url = await env.BOT_KV.get("sheets_url");
  if (!url) return;
  const rows = admins.map((a) => [
    a.telegram_id, a.nick, a.level, a.points, a.reports, a.days, a.punishment,
    (a.positions || []).join(", "), a.sphere || "",
  ]);
  try {
    const pun = await getKV(env, "punishments", []);
    await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows, punishments: pun, updated_at: now() }),
    });
  } catch {}
}
async function saveAdmins(env, v) {
  await setKV(env, "admins", v);
  await syncSheet(env, v);
}
// Читаем балл/репорты/дни/наказание из привязанной Google-таблицы.
async function sheetStats(env) {
  const url = await env.BOT_KV.get("sheets_url");
  if (!url) return {};
  try {
    const r = await fetch(url, { method: "GET" });
    const j = await r.json();
    const map = {};
    (j.rows || []).forEach((row) => {
      const id = String(row[0] || "").trim();
      if (id) map[id] = { points: row[3], reports: row[4], days: row[5], punishment: row[6] };
    });
    return map;
  } catch { return {}; }
}
async function adminsWithSheet(env) {
  const admins = await getAdmins(env);
  const stats = await sheetStats(env);
  if (!Object.keys(stats).length) return admins;
  return admins.map((a) => {
    const s = stats[String(a.telegram_id)];
    if (!s) return a;
    return {
      ...a,
      points: s.points ?? a.points,
      reports: s.reports ?? a.reports,
      days: s.days ?? a.days,
      punishment: s.punishment ?? a.punishment,
    };
  });
}
const getApps = (env) => getKV(env, "apps", []);
const getPunishments = (env) => getKV(env, "punishments", []);
const PUN_LABEL = { pred: "📌 Предупреждение", vyg: "⚠️ Выговор" };
const saveApps = (env, v) => setKV(env, "apps", v);
const getRules = (env) => getKV(env, "server_rules", null);
const saveRules = (env, v) => setKV(env, "server_rules", v);
const getState = (env, uid) => getKV(env, "state:" + uid, null);
const setState = (env, uid, v) => setKV(env, "state:" + uid, v);
const clearState = (env, uid) => env.BOT_KV.delete("state:" + uid);

function chiefIds(env) { return String(env.CHIEF_IDS || "").replace(/\s/g, "").split(",").filter((x) => /^\d+$/.test(x)).map(Number); }
function getAdmin(admins, uid) { return admins.find((a) => a.telegram_id === uid) || null; }
function powerOf(admins, uid, env) {
  if (uid === OWNER_ID) return 11;
  const a = getAdmin(admins, uid);
  if (!a) return chiefIds(env).includes(uid) ? 11 : 0;
  let base = Math.max(levelPower(a.level), ...(a.positions || []).map((p) => BY_KEY[p]?.power || 0));
  // Наследование: нет Специального администратора → права Зам. спец.;
  // нет и Зам. спец. → права Главного администратора.
  if (!admins.some((x) => levelPower(x.level) >= 11)) {
    if (base >= 10) base = 11;
    else if (base >= 9 && !admins.some((x) => levelPower(x.level) >= 10)) base = 11;
  }
  return base;
}
function isStaff(admins, uid, env) { return powerOf(admins, uid, env) >= 6; }
// Авторизацию принимают только ГА/ЗГА/ОЗГА/спец и куратор администрации.
function canReviewAuth(admins, uid, env) {
  if (uid === OWNER_ID) return true;
  if (powerOf(admins, uid, env) >= 7) return true;
  const a = getAdmin(admins, uid);
  return !!(a && (a.positions || []).includes("cur_a"));
}
async function notifyLeadership(env, text, excludeId) {
  const admins = await getAdmins(env);
  const ids = new Set(chiefIds(env));
  for (const a of admins) if (powerOf([a], a.telegram_id, env) >= 7) ids.add(a.telegram_id);
  ids.delete(excludeId);
  for (const uid of ids) { try { await send(env, uid, text); } catch {} }
}
function upsertAdmin(admins, admin) {
  const i = admins.findIndex((a) => a.telegram_id === admin.telegram_id);
  if (i >= 0) admins[i] = admin; else admins.push(admin);
  return admins;
}

/* ================= Telegram ================= */
async function tg(env, method, payload) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
  });
  return r.json().catch(() => ({ ok: false }));
}
function send(env, chat, text, markup) { return tg(env, "sendMessage", { chat_id: chat, text, parse_mode: "HTML", ...(markup ? { reply_markup: markup } : {}) }); }
function edit(env, chat, msgId, text, markup) { return tg(env, "editMessageText", { chat_id: chat, message_id: msgId, text, parse_mode: "HTML", ...(markup ? { reply_markup: markup } : {}) }); }
function answerCB(env, id, text, alert) { return tg(env, "answerCallbackQuery", { callback_query_id: id, ...(text ? { text } : {}), ...(alert ? { show_alert: true } : {}) }); }
async function notifyUser(env, uid, text) { try { await send(env, uid, text); } catch {} }

/* ================= Клавиатуры ================= */
function replyMenu(power) {
  const rows = [
    [{ text: BTN.PROFILE }, { text: BTN.POSTS }],
    [{ text: BTN.AUTH }, { text: BTN.PROMOTE }],
    [{ text: BTN.UNPUNISH }, { text: BTN.MY_APPS }],
    [{ text: BTN.STAFF }, { text: BTN.RULES }],
    [{ text: BTN.BUG }],
  ];
  if (power >= 6) rows.push([{ text: BTN.REVIEW }, { text: BTN.MANAGE }]);
  if (power >= 7) rows.push([{ text: BTN.STATUS }]);
  return { keyboard: rows, resize_keyboard: true };
}
const cancelKB = () => ({ keyboard: [[{ text: BTN.CANCEL }]], resize_keyboard: true });
const inline = (rows) => ({ inline_keyboard: rows });
const reviewKB = (id) => inline([[{ text: "✅ Одобрить", callback_data: `app:ok:${id}` }, { text: "🚫 Отклонить", callback_data: `app:no:${id}` }]]);
function manageKB(power) {
  const rows = [
    [{ text: "🎖 Назначить должность", callback_data: "mgr:pos" }],
    [{ text: "🚫 Снять с должности", callback_data: "mgr:rm" }],
    [{ text: "⚠️ Выдать наказание", callback_data: "mgr:pun" }],
    [{ text: "✅ Снять наказание", callback_data: "mgr:clr" }],
    [{ text: BTN.PUNHIST, callback_data: "mgr:punhist" }],
    [{ text: BTN.AGE, callback_data: "mgr:age" }],
  ];
  rows.push([{ text: "🪪 Заявки на авторизацию", callback_data: "mgr:authapps" }]);
  if (power >= 7) {
    rows.push([{ text: "🔗 Привязка к таблице", callback_data: "mgr:bind" }]);
    rows.push([{ text: BTN.SHEETS, callback_data: "mgr:sheets" }]);
  }
  if (power >= 8) rows.push([{ text: "📜 Согласовать правила", callback_data: "mgr:rules" }]);
  if (power >= 9) rows.push([{ text: "🛠 Дополнительные правила", callback_data: "mgr:newrules" }]);
  rows.push([{ text: "↩️ Назад", callback_data: "mgr:home" }]);
  return inline(rows);
}
function catKB(power) {
  return inline(Object.keys(CAT_TITLE).filter((c) => POSITIONS.some((p) => p.cat === c && canAssign(power, p)))
    .map((c) => [{ text: CAT_TITLE[c], callback_data: `cat:${c}` }])
    .concat([[{ text: "↩️ Назад", callback_data: "mgr:home" }]]));
}
function posKB(cat, power) {
  const rows = POSITIONS.filter((p) => p.cat === cat && canAssign(power, p)).map((p) => [{
    text: `${p.title}`, callback_data: `pos:${p.key}`,
  }]);
  rows.push([{ text: "↩️ Назад", callback_data: "mgr:pos" }]);
  return inline(rows);
}
function staffPickKB(admins, action, page = 0) {
  const per = 8;
  const chunk = admins.slice(page * per, (page + 1) * per).map((a) => [{ text: `${a.level} | ${a.nick}`, callback_data: `pick:${action}:${a.telegram_id}` }]);
  const nav = [];
  if (page > 0) nav.push({ text: "⬅️", callback_data: `page:${action}:${page - 1}` });
  if ((page + 1) * per < admins.length) nav.push({ text: "➡️", callback_data: `page:${action}:${page + 1}` });
  if (nav.length) chunk.push(nav);
  chunk.push([{ text: "↩️ Назад", callback_data: "mgr:home" }]);
  return inline(chunk);
}
function sphereKB(posKey, targetId) {
  return inline(SPHERES.map((s) => [{ text: s, callback_data: `sphere:${posKey}:${targetId}:${SPHERES.indexOf(s)}` }]));
}
const confirmKB = (action, id) => inline([[{ text: "Да", callback_data: `ok:${action}:${id}` }, { text: "Нет", callback_data: "mgr:home" }]]);
function punTypeKB(targetId) {
  return inline([
    [{ text: "📌 Предупреждение", callback_data: `puntype:pred:${targetId}` }],
    [{ text: "⚠️ Выговор", callback_data: `puntype:vyg:${targetId}` }],
    [{ text: "↩️ Назад", callback_data: "mgr:home" }],
  ]);
}

/* ================= Тексты ================= */
function mainRanksList() {
  return ["🏛 <b>Основная иерархия</b>", ""].concat(MAIN.map((m) => `${m.key} — ${m.title}`)).join("\n");
}
function postsReference() {
  const lines = ["📖 <b>Должности администрации сервера 78</b>", "", mainRanksList(), ""];
  for (const [cat, title] of Object.entries(CAT_TITLE)) {
    if (cat === "main") continue;
    lines.push(`<b>${title}</b>`);
    for (const p of POSITIONS.filter((x) => x.cat === cat)) lines.push(`• ${p.title} <code>[${p.key}]</code>${p.req ? ` — ${p.req}` : ""}`);
    lines.push("");
  }
  lines.push("<b>Примечания</b>");
  lines.push("• Кураторы сфер стоят на одной ступени и могут рассматриваться на Заместителя ГА (проводится обзвон).");
  lines.push("• У следящей администрации своё руководство — кураторы сфер.");
  lines.push("• Руководители неофициальных должностей не рассматриваются на Заместителя ГА; ГА создаёт их по желанию.");
  lines.push("• Если Специального администратора нет — его права получает Зам. спец. администратора, а при его отсутствии — Главный администратор.");
  lines.push("• Возраст: администрация — от 15 лет; кураторы сфер — от 16 лет (исключение 15 лет).");
  lines.push("• Главный куратор форума и его заместитель имеют доступ к логам сервера.");
  lines.push("", "<b>Кому подчиняется каждый администратор</b>");
  lines.push(
    "<pre>" +
    "Главный администратор\n" +
    "Осн. Заместитель ГА        | Заместитель ГА\n" +
    "Куратор администрации и зам. | Куратор организаций и зам.\n" +
    "Младшая и Старшая адм.     | Старшие следящие за организациями\n" +
    "Куратор агентов поддержки и зам. | Следящие за организациями\n" +
    "Старший следящий за АП     | Главный куратор форума и зам.\n" +
    "Следящий за АП             | Старший куратор форума\n" +
    "Главный редактор группы и зам. | Куратор форума\n" +
    "Старший редактор группы    | Главный следящий за БС и зам.\n" +
    "Редактор группы            | Старший следящий за БС\n" +
    "                           | Следящий за БС" +
    "</pre>"
  );
  lines.push("Неофициальные сферы (форум, БС, редактура) подчиняются ГА, но не рассматриваются на Зам. ГА.");
  return lines.join("\n");
}
function profileText(a) {
  const nxt = nextLevel(a.level);
  const extra = (a.positions || []).map((p) => BY_KEY[p]?.title).filter(Boolean);
  return `👤 <b>Профиль администратора</b>\nСервер 78\n\n` +
    `Ник: <b>${esc(a.nick)}</b>\n` +
    `Должность: <b>${levelTitle(a.level)}</b>${a.sphere ? ` (${esc(a.sphere)})` : ""}\n` +
    (extra.length ? `Доп. должности: ${extra.map(esc).join(", ")}\n` : "") +
    `Возраст: <b>${a.age || "—"}</b> лет · Балл: <b>${esc(a.points)}</b>\nРепорты: <b>${esc(a.reports)}</b>\n` +
    `Дней: <b>${esc(a.days)}</b>\nНаказание: <b>${esc(a.punishment || "нет")}</b>\n\n` +
    (nxt ? `Следующий уровень: ${nxt} — ${levelTitle(nxt)}` : "Максимальный уровень");
}
function staffText(admins) {
  if (!admins.length) return "Состав пустой. Назначь людей через «🎖 Назначить должность».";
  const lines = ["📋 <b>Администрация сервера 78</b>", ""];
  for (const m of MAIN) {
    const people = admins.filter((a) => a.level === m.key);
    if (!people.length) continue;
    lines.push(`<b>${m.title}</b>`);
    for (const a of people) lines.push(`• ${esc(a.nick)}${a.sphere ? ` [${esc(a.sphere)}]` : ""}${a.positions?.length ? ` (${a.positions.map((p) => BY_KEY[p]?.title).filter(Boolean).map(esc).join(", ")})` : ""}`);
    lines.push("");
  }
  return lines.join("\n").trim();
}
const KIND = { promote: "повышение", unpunish: "снятие наказания", auth: "авторизация", rules: "доп. правила" };
const STATUS = { pending: "на рассмотрении", approved: "одобрена", rejected: "отклонена" };
function appCard(app) {
  return `📄 Заявка #${app.id} (${KIND[app.kind] || app.kind})\nОт: ${esc(app.nick)}\nСтатус: ${STATUS[app.status] || app.status}\nДата: ${app.created_at}\n\n${esc(app.text)}${app.vk ? String.fromCharCode(10) + "VK: " + esc(app.vk) : ""}${app.discord ? String.fromCharCode(10) + "Discord: " + esc(app.discord) : ""}${app.age ? String.fromCharCode(10) + "Возраст: " + app.age : ""}`;
}

/* ================= Заявки ================= */
async function addApp(env, data) {
  const apps = await getApps(env);
  const id = apps.reduce((m, a) => Math.max(m, a.id), 0) + 1;
  const app = { id, status: "pending", created_at: now(), reviewer_id: null, ...data };
  apps.push(app);
  await saveApps(env, apps);
  return app;
}
// Авторизация одной строкой — без многошагового состояния (KV может отдавать старое значение).
async function submitAuth(env, uid, data, photoFileId) {
  const parts = String(data || "").split(";").map((p) => p.trim());
  if (parts.length < 5) return null;
  const age = Number(parts[0]);
  if (!Number.isInteger(age) || age < 15 || age > 100) return null;
  const proof = photoFileId ? "Фото: " + photoFileId : parts[4];
  const nl = String.fromCharCode(10);
  return addApp(env, {
    kind: "auth", telegram_id: uid, nick: parts[1], level: "1",
    vk: parts[2], discord: parts[3], age,
    text: [
      "Ник: " + parts[1], "VK: " + parts[2], "Discord: " + parts[3],
      "Возраст: " + age, "Подтверждение группы: " + proof,
    ].join(nl),
  });
}
async function notifyStaff(env, applicantId, app, minPower = 6) {
  const admins = await getAdmins(env);
  const ids = new Set(chiefIds(env));
  for (const a of admins) if (powerOf([a], a.telegram_id, env) >= minPower) ids.add(a.telegram_id);
  ids.delete(applicantId);
  for (const uid of ids) { try { await send(env, uid, appCard(app), reviewKB(app.id)); } catch {} }
}
async function notifyAuthReviewers(env, applicantId, app) {
  const admins = await getAdmins(env);
  const ids = new Set(chiefIds(env));
  ids.add(OWNER_ID);
  for (const a of admins) if (canReviewAuth([a], a.telegram_id, env)) ids.add(a.telegram_id);
  ids.delete(applicantId);
  for (const uid of ids) { try { await send(env, uid, appCard(app), reviewKB(app.id)); } catch {} }
}
async function applyDecision(env, app) {
  const admins = await getAdmins(env);
  const a = getAdmin(admins, app.telegram_id);
  if (!a) return;
  if (app.kind === "promote") {
    const nxt = nextLevel(a.level);
    if (nxt) { a.level = nxt; await saveAdmins(env, upsertAdmin(admins, a)); }
  } else if (app.kind === "unpunish") {
    a.punishment = "";
    await saveAdmins(env, upsertAdmin(admins, a));
  }
}

/* ================= Назначение ================= */
async function doAssign(env, actorPower, targetId, posKey, sphereIdx) {
  const admins = await getAdmins(env);
  const a = getAdmin(admins, targetId);
  if (!a) return { ok: false, text: "Человек не найден" };
  const pos = BY_KEY[posKey];
  if (!pos) return { ok: false, text: "Должность не найдена" };
  if (!canAssign(actorPower, pos)) return { ok: false, text: "Недостаточно прав для этой должности" };
  if (pos.cat === "main") {
    a.level = posKey;
  } else {
    a.positions = (a.positions || []).filter((p) => p !== posKey);
    a.positions.push(posKey);
    if (sphereIdx !== undefined && sphereIdx !== null) a.sphere = SPHERES[sphereIdx] || SPHERES[0];
  }
  await saveAdmins(env, upsertAdmin(admins, a));
  return { ok: true, admin: a, pos };
}

/* ================= Сообщения ================= */
async function handleMessage(msg, env) {
  const uid = msg.from?.id;
  if (!uid) return;
  const text = String(msg.text || "").trim();
  let admins = await getAdmins(env);
  const power = powerOf(admins, uid, env);
  const state = await getState(env, uid);

  if (text === BTN.CANCEL || text === "/cancel") {
    await clearState(env, uid);
    await send(env, uid, "Отменено.", replyMenu(power));
    return;
  }

  // /auth с данными в той же строке
  if (/^\/auth\s+/i.test(text)) {
    const data = text.replace(/^\/auth\s+/i, "");
    const app = await submitAuth(env, uid, data, msg.photo ? msg.photo[msg.photo.length - 1].file_id : null);
    if (app) {
      await clearState(env, uid);
      await send(env, uid, `Заявка #${app.id} отправлена. Рассмотрят ГА, ЗГА или куратор администрации.`, replyMenu(power));
      await notifyAuthReviewers(env, uid, app);
      return;
    }
    await send(env, uid, "Формат: <code>/auth возраст;ник;VK;Discord;доказательство</code>", cancelKB());
    return;
  }

  // Заявка на авторизацию одной строкой: возраст;ник;VK;Discord;доказательство
  const authData = String(msg.caption || text);
  const ap = authData.split(";").map((x) => x.trim());
  if (!/^\/[a-z]/i.test(authData) && ap.length >= 5 && /^\d+$/.test(ap[0]) && Number(ap[0]) >= 15 && Number(ap[0]) <= 100) {
    const app = await submitAuth(env, uid, authData, msg.photo ? msg.photo[msg.photo.length - 1].file_id : null);
    if (app) {
      await clearState(env, uid);
      await send(env, uid, `Заявка #${app.id} отправлена. Рассмотрят ГА, ЗГА или куратор администрации.`, replyMenu(power));
      await notifyAuthReviewers(env, uid, app);
      return;
    }
  }

  // Любая новая команда ИЛИ кнопка меню автоматически сбрасывает
  // незавершённый сценарий — работает как /cancel, без лишних сообщений.
  const knownAction = /^\/[a-z]/i.test(text) || Object.values(BTN).includes(text);
  if (state && knownAction) await clearState(env, uid);

  if (state && !knownAction) {
    if (state.flow === "promote" || state.flow === "unpunish") {
      const a = getAdmin(admins, uid);
      if (!a) { await clearState(env, uid); await send(env, uid, "Профиль не найден."); return; }
      const app = await addApp(env, { kind: state.flow, telegram_id: uid, nick: a.nick, level: a.level, text });
      await clearState(env, uid);
      await send(env, uid, `Заявка #${app.id} отправлена руководству.`, replyMenu(power));
      await notifyStaff(env, uid, app);
      return;
    }
    if (state.flow === "auth" && state.step === "age") {
      const age = Number(text);
      if (!Number.isInteger(age) || age < 10 || age > 100) { await send(env, uid, "Напиши возраст числом (например, 16).", cancelKB()); return; }
      if (age < 15) { await send(env, uid, "Минимальный возраст администрации — 15 лет.", cancelKB()); return; }
      await setState(env, uid, { ...state, age, step: "nick" });
      await send(env, uid, "Возраст принят. Напиши ник на сервере.", cancelKB());
      return;
    }
    if (state.flow === "auth" && state.step === "nick") {
      await setState(env, uid, { ...state, nick: text, step: "vk" });
      await send(env, uid, `Ник: ${esc(text)}\nТеперь пришли доказательство, что ты админ сервера (текстом или фото).`, cancelKB());
      return;
    }
    if (state.flow === "auth" && state.step === "vk") {
      await setState(env, uid, { ...state, vk: text, step: "discord" });
      await send(env, uid, `VK: ${esc(text)}. Пришли Discord (ник, тег или ссылка).`, cancelKB());
      return;
    }
    if (state.flow === "auth" && state.step === "discord") {
      await setState(env, uid, { ...state, discord: text, step: "proof" });
      await send(env, uid, `Discord: ${esc(text)}. Пришли скриншот, подтверждающий, что ты действительно в группе.`, cancelKB());
      return;
    }
    if (state.flow === "auth" && state.step === "proof") {
      const proof = text || (msg.photo ? `Фото: ${msg.photo[msg.photo.length - 1].file_id}` : "");
      if (!proof) { await send(env, uid, "Нужно текст или фото."); return; }
      const app = await addApp(env, { kind: "auth", telegram_id: uid, nick: state.nick, level: "1", vk: state.vk, discord: state.discord, age: state.age, text: `Ник: ${state.nick}\nДоказательство: ${proof}` });
      await clearState(env, uid);
      await send(env, uid, `Заявка #${app.id} отправлена. Рассмотрят ГА, ЗГА или куратор администрации.`, replyMenu(power));
      await notifyAuthReviewers(env, uid, app);
      return;
    }
    if (state.flow === "bind" && state.step === "row") {
      const parts = text.replace(/,/g, ";").split(";").map((p) => p.trim());
      if (parts.length < 2 || !/^\d+$/.test(parts[0])) { await send(env, uid, "Формат: <code>telegram_id;ник</code>\nЧтобы выйти — напиши /cancel."); return; }
      const targetId = Number(parts[0]), nick = parts[1];
      const found = admins.find((a) => a.nick.toLowerCase() === nick.toLowerCase());
      if (!found) { await send(env, uid, "В таблице нет такого ника."); return; }
      if (admins.some((a) => a.telegram_id === targetId && a.nick !== nick)) { await send(env, uid, "Этот ID уже привязан к другой строке."); return; }
      found.telegram_id = targetId;
      await saveAdmins(env, admins);
      await clearState(env, uid);
      await send(env, uid, `Строка «${esc(nick)}» привязана к ID <code>${targetId}</code>.`, replyMenu(power));
      await notifyUser(env, targetId, "Твоя строка привязана к Telegram ID. Нажми /start");
      return;
    }
    if (state.flow === "setage" && state.step === "value") {
      const age = Number(text);
      const target = getAdmin(admins, state.target_id);
      if (!Number.isInteger(age) || age < 10 || age > 100 || !target) { await send(env, uid, "Возраст — число от 10 до 100."); return; }
      target.age = age;
      await saveAdmins(env, upsertAdmin(admins, target));
      await clearState(env, uid);
      await send(env, uid, `${esc(target.nick)}: возраст ${age} лет.`, replyMenu(power));
      return;
    }
    if (state.flow === "pun" && state.step === "text") {
      const target = getAdmin(admins, state.target_id);
      if (!target) { await clearState(env, uid); await send(env, uid, "Нельзя."); return; }
      const label = PUN_LABEL[state.pun_type] || PUN_LABEL.vyg;
      target.punishment = `${label}: ${text}`;
      await saveAdmins(env, upsertAdmin(admins, target));
      const history = await getPunishments(env);
      history.unshift({
        id: history.reduce((m, x) => Math.max(m, x.id || 0), 0) + 1,
        target_id: target.telegram_id, nick: target.nick, type: state.pun_type,
        reason: text, by: getAdmin(admins, uid)?.nick || `id:${uid}`, date: now(),
      });
      await setKV(env, "punishments", history.slice(0, 100));
      await clearState(env, uid);
      await send(env, uid, `${esc(target.nick)}: ${label} — ${esc(text)}`);
      await notifyUser(env, target.telegram_id, `Тебе выдано: ${label}. Причина: ${esc(text)}`);
      await notifyLeadership(env, `⚠️ ${label} для ${esc(target.nick)}. Причина: ${esc(text)}. Выдал: ${esc(getAdmin(admins, uid)?.nick || uid)}`, uid);
      return;
    }
    if (state.flow === "rules" && state.step === "text") {
      if (power < 9) { await clearState(env, uid); await send(env, uid, "Недостаточно прав."); return; }
      const app = await addApp(env, { kind: "rules", telegram_id: uid, nick: getAdmin(admins, uid)?.nick || "ГА", level: String(power), text });
      await clearState(env, uid);
      await send(env, uid, `Правила отправлены на согласование (заявка #${app.id}).\n\nНапоминание: правила не должны противоречить общим правилам серверов и должны быть в единой теме раздела администрации на форуме.`, replyMenu(power));
      await notifyStaff(env, uid, app, 10);
      return;
    }
    if (state.flow === "sheets" && state.step === "url") {
      const url = text.trim();
      if (url.toLowerCase() === "сбросить") {
        await env.BOT_KV.delete("sheets_url");
        await clearState(env, uid);
        await send(env, uid, "Google-таблица отвязана.", replyMenu(power));
        return;
      }
      if (!/script\.google\.com\/macros\/s\//.test(url)) {
        await send(env, uid, "Нужна ссылка Apps Script вида https://script.google.com/macros/s/.../exec.");
        return;
      }
      await env.BOT_KV.put("sheets_url", url);
      await clearState(env, uid);
      await syncSheet(env, await getAdmins(env));
      await send(env, uid, "Google-таблица привязана, состав синхронизирован.", replyMenu(power));
      return;
    }
    if (state.flow === "bug" && state.step === "text") {
      await clearState(env, uid);
      const sender = getAdmin(admins, uid)?.nick || msg.from.first_name || `id:${uid}`;
      await notifyUser(env, OWNER_ID, `🐛 <b>Сообщение об ошибке</b>\nОт: ${esc(sender)} (<code>${uid}</code>)\n\n${esc(text)}`);
      await send(env, uid, "Спасибо — описание ошибки отправлено владельцу бота.", replyMenu(power));
      return;
    }
  }

  switch (text) {
    case "/start": {
      if (chiefIds(env).includes(uid) && !getAdmin(admins, uid)) {
        await saveAdmins(env, upsertAdmin(admins, { telegram_id: uid, nick: msg.from.first_name || "Администратор", level: "11", points: "0", reports: "0", days: "0", punishment: "", positions: [] }));
        admins = await getAdmins(env);
      }
      if (!admins.length && chiefIds(env).length === 0) {
        await saveAdmins(env, [{ telegram_id: uid, nick: msg.from.first_name || "Администратор", level: "11", points: "0", reports: "0", days: "0", punishment: "", positions: [] }]);
        await send(env, uid, "Ты первый — стал <b>специальным администратором</b>. Настрой структуру через «🎖 Назначить должность».", replyMenu(11));
        return;
      }
      let t = `Бот администрации <b>сервера 78</b>.\n\n${mainRanksList()}\n\n`;
      const a = getAdmin(admins, uid);
      t += power >= 6 ? "Ты в руководстве. Доступны заявки и управление." : a ? "Ты в составе. Профиль и заявки — кнопками ниже." : "Тебя нет в составе. Пройди «🔐 Авторизация».";
      await send(env, uid, t, replyMenu(power));
      return;
    }
    case BTN.POSTS:
    case "/posts":
      await send(env, uid, postsReference());
      return;
    case BTN.PROFILE:
    case "/profile": {
      const a = getAdmin(await adminsWithSheet(env), uid);
      if (!a) { await send(env, uid, "Тебя нет в таблице. Пройди авторизацию."); return; }
      await send(env, uid, profileText(a));
      return;
    }
    case BTN.STAFF:
    case "/staff":
      await send(env, uid, staffText(await adminsWithSheet(env)));
      return;
    case BTN.RULES:
    case "/rules": {
      const r = await getRules(env);
      if (!r) { await send(env, uid, "Дополнительные правила сервера пока не установлены."); return; }
      await send(env, uid, `📜 <b>Дополнительные правила сервера 78</b>\nУтверждено: ${esc(r.approved_by)} (${r.date})\n\n${esc(r.text)}`);
      return;
    }
    case BTN.STATUS:
    case "/status": {
      if (power < 7) { await send(env, uid, "Состояние бота доступно владельцу и руководству (Зам. ГА и выше)."); return; }
      const me = await tg(env, "getMe", {});
      const info = await tg(env, "getWebhookInfo", {});
      const w = info.result || {}, b = me.result || {};
      const rule = await getRules(env);
      const err = info.ok === false
        ? `Код ${info.error_code}: ${info.description}`
        : (w.last_error ? String(w.last_error) : "нет");
      await send(env, uid,
        `📊 <b>Состояние бота</b>\n` +
        `Статус: ✅ работает\n` +
        `Бот: @${esc(b.username || "?")}\n` +
        `Webhook: <code>${esc(w.url || "не задан")}</code>\n` +
        `Ожидающих обновлений: ${w.pending_update_count ?? 0}\n` +
        `IP: ${esc(w.ip_address || "—")}\n` +
        `Ошибка: ${esc(err)}\n\n` +
        `Состав: ${admins.length} чел. · Заявок: ${(await getApps(env)).length} · Правила: ${rule ? "есть" : "нет"}\n` +
        `Владелец: TG <code>${OWNER_ID}</code> · VK <a href="${OWNER_VK}">${esc(OWNER_VK)}</a>`);
      return;
    }
    case BTN.SHEETS:
    case "/sheets": {
      if (power < 7) { await send(env, uid, "Привязывать таблицу могут только ГА, ЗГА и выше."); return; }
      await setState(env, uid, { flow: "sheets", step: "url" });
      const nl = String.fromCharCode(10);
      await send(env, uid, [
        "📊 <b>Привязка Google таблицы</b>", "",
        "1. Создай Google Таблицу.",
        "2. Расширения → Apps Script, вставь код из файла google_apps_script.gs.",
        "3. Разверни → Веб-приложение → Доступ «Все» → скопируй ссылку .../exec.",
        "4. Пришли ссылку сюда.", "",
        "Чтобы отвязать — напиши «сбросить»."
      ].join(nl), cancelKB());
      return;
    }
    case BTN.BUG:
    case "/bug":
      await setState(env, uid, { flow: "bug", step: "text" });
      await send(env, uid, "Напиши, что не работает (можно с кодом ошибки) — передам владельцу бота.", cancelKB());
      return;
    case BTN.MY_APPS: {
      const mine = (await getApps(env)).filter((a) => a.telegram_id === uid).sort((a, b) => b.id - a.id).slice(0, 10);
      if (!mine.length) { await send(env, uid, "У тебя пока нет заявок."); return; }
      await send(env, uid, mine.map(appCard).join("\n\n————\n\n"));
      return;
    }
    case BTN.AUTH:
    case "/auth": {
      const data = text.replace(/^\/auth\s*/i, "");
      if (data) {
        const app = await submitAuth(env, uid, data, msg.photo ? msg.photo[msg.photo.length - 1].file_id : null);
        if (app) {
          await clearState(env, uid);
          await send(env, uid, `Заявка #${app.id} отправлена. Рассмотрят ГА, ЗГА или куратор администрации.`, replyMenu(power));
          await notifyAuthReviewers(env, uid, app);
          return;
        }
        await send(env, uid, "Формат: <code>возраст;ник;VK;Discord;доказательство</code>\nПример: <code>16;Bruno_Verona;https://vk.ru/id123;bruno#1234;я в группе</code>", cancelKB());
        return;
      }
      await send(env, uid, [
        "🔐 <b>Авторизация</b>", "",
        "Пришли <b>одной строкой</b>:",
        "<code>возраст;ник;VK;Discord;доказательство</code>", "",
        "Пример:",
        "<code>16;Bruno_Verona;https://vk.ru/id123;bruno#1234;я в группе</code>", "",
        "Можно отправить фото с такой подписью — тогда доказательством станет фото.",
      ].join(String.fromCharCode(10)), cancelKB());
      return;
    }
    case BTN.PROMOTE: {
      const a = getAdmin(admins, uid);
      if (!a) { await send(env, uid, "Сначала пройди авторизацию."); return; }
      const nxt = nextLevel(a.level);
      if (!nxt) { await send(env, uid, "Максимальный уровень."); return; }
      await setState(env, uid, { flow: "promote", step: "reason" });
      await send(env, uid, `Повышение: ${a.level} → ${nxt} — ${levelTitle(nxt)}\n\nОбоснуй активность и срок.`, cancelKB());
      return;
    }
    case BTN.UNPUNISH: {
      const a = getAdmin(admins, uid);
      if (!a) { await send(env, uid, "Сначала пройди авторизацию."); return; }
      await setState(env, uid, { flow: "unpunish", step: "reason" });
      await send(env, uid, `Снятие наказания. Сейчас: ${a.punishment || "не указано"}\n\nНапиши, что снять и почему.`, cancelKB());
      return;
    }
    case BTN.REVIEW:
    case "/review": {
      if (power < 6) { await send(env, uid, "Заявки рассматривают кураторы и выше."); return; }
      const pending = (await getApps(env)).filter((a) => a.status === "pending" && a.kind !== "rules").sort((a, b) => b.id - a.id);
      if (!pending.length) { await send(env, uid, "Открытых заявок нет."); return; }
      for (const app of pending) await send(env, uid, appCard(app), reviewKB(app.id));
      return;
    }
    case BTN.MANAGE:
    case "/manage": {
      if (power < 6) { await send(env, uid, "Управление — только кураторы и выше."); return; }
      await clearState(env, uid);
      await send(env, uid, "Управление составом сервера 78.", manageKB(power));
      return;
    }
  }
}

/* ================= Callback ================= */
async function handleCallback(cb, env) {
  const uid = cb.from.id;
  const data = String(cb.data || "");
  const parts = data.split(":");
  const chat = cb.message?.chat?.id, msgId = cb.message?.message_id;
  const admins = await getAdmins(env);
  const power = powerOf(admins, uid, env);
  const actor = getAdmin(admins, uid);
  const deny = () => answerCB(env, cb.id, "Недостаточно прав", true);

  if (parts[0] === "app" && (parts[1] === "ok" || parts[1] === "no")) {
    const apps = await getApps(env);
    const app = apps.find((a) => a.id === Number(parts[2]));
    if (!app || app.status !== "pending") { await answerCB(env, cb.id, "Заявка уже обработана"); return; }
    if (app.kind === "rules" ? power < 10 : app.kind === "auth" ? !canReviewAuth(admins, uid, env) : power < 6) { await deny(); return; }
    if (parts[1] === "no") {
      app.status = "rejected"; app.reviewer_id = uid;
      await saveApps(env, apps);
      if (chat && msgId) await edit(env, chat, msgId, `${appCard(app)}\n\nОтклонена`);
      await notifyUser(env, app.telegram_id, `Заявка #${app.id} отклонена.`);
      await answerCB(env, cb.id, "Готово"); return;
    }
    if (app.kind === "auth") {
      await setState(env, uid, { flow: "authlevel", app_id: app.id });
      if (chat && msgId) await edit(env, chat, msgId, `${appCard(app)}\n\nВыбери должность:`, inline(MAIN.filter((m) => m.power <= maxAssign(power)).map((m) => [{ text: `${m.key} — ${m.title}`, callback_data: `setauth:${m.key}` }])));
      await answerCB(env, cb.id); return;
    }
    app.status = "approved"; app.reviewer_id = uid;
    await saveApps(env, apps);
    if (app.kind === "rules") await saveRules(env, { text: app.text, approved_by: actor?.nick || `id:${uid}`, date: now() });
    else await applyDecision(env, app);
    if (chat && msgId) await edit(env, chat, msgId, `${appCard(app)}\n\nОдобрена`);
    await notifyUser(env, app.telegram_id, app.kind === "rules" ? "Твои правила одобрены и опубликованы." : `Заявка #${app.id} одобрена.`);
    await answerCB(env, cb.id, "Готово"); return;
  }

  if (parts[0] === "setauth") {
    if (power < 6) { await deny(); return; }
    const level = parts[1];
    const state = await getState(env, uid);
    const apps = await getApps(env);
    const app = apps.find((a) => a.id === state?.app_id && a.kind === "auth" && a.status === "pending");
    if (!app || levelPower(level) > maxAssign(power)) { await answerCB(env, cb.id, "Нельзя", true); return; }
    app.status = "approved"; app.reviewer_id = uid;
    await saveApps(env, apps);
    const fresh = await getAdmins(env);
    await saveAdmins(env, upsertAdmin(fresh, { telegram_id: app.telegram_id, nick: app.nick, level, age: app.age, points: "0", reports: "0", days: "0", punishment: "", positions: [] }));
    await clearState(env, uid);
    if (chat && msgId) await edit(env, chat, msgId, `${appCard(app)}\n\nДоступ открыт: ${level} — ${levelTitle(level)}`);
    await notifyUser(env, app.telegram_id, `Ты авторизован: ${level} — ${levelTitle(level)}. Нажми /start`);
    await answerCB(env, cb.id, "Готово"); return;
  }

  if (data === "mgr:home") {
    if (power < 6) { await deny(); return; }
    await clearState(env, uid);
    if (chat && msgId) await edit(env, chat, msgId, "Управление составом сервера 78.", manageKB(power));
    await answerCB(env, cb.id); return;
  }

  if (data === "mgr:pos" || parts[0] === "cat") {
    if (power < 6) { await deny(); return; }
    const kb = data === "mgr:pos" ? catKB(power) : posKB(parts[1], power);
    if (chat && msgId) await edit(env, chat, msgId, "Выбери категорию / должность:", kb);
    await answerCB(env, cb.id); return;
  }

  if (parts[0] === "pos") {
    if (power < 6) { await deny(); return; }
    const pos = BY_KEY[parts[1]];
    if (!pos || !canAssign(power, pos)) { await answerCB(env, cb.id, "Недостаточно прав", true); return; }
    await setState(env, uid, { flow: "assign", posKey: pos.key, sphere: pos.cat === "sphere" });
    if (chat && msgId) await edit(env, chat, msgId, `${pos.title}\n\nВыбери человека:`, staffPickKB(admins, "assign"));
    await answerCB(env, cb.id); return;
  }

  if (parts[0] === "pick" && parts[1] === "assign") {
    if (power < 6) { await deny(); return; }
    const state = await getState(env, uid);
    const targetId = Number(parts[2]);
    const target = getAdmin(admins, targetId);
    const pos = BY_KEY[state?.posKey];
    if (!target || !pos) { await answerCB(env, cb.id, "Не найден", true); return; }
    const ok = checkReq(target, pos);
    if (!ok && power < 11) {
      if (chat && msgId) await edit(env, chat, msgId,
        `⚠️ ${esc(target.nick)} не соответствует требованиям:\n${pos.req || "—"}\n\nНазначить всё равно? (может только Специальный администратор)`);
      await answerCB(env, cb.id, "Требования не соблюдены", true); return;
    }
    if (pos.cat === "sphere" && !target.sphere) {
      await setState(env, uid, { ...state, target_id: targetId });
      if (chat && msgId) await edit(env, chat, msgId, `Выбери сферу для ${esc(target.nick)}:`, sphereKB(pos.key, targetId));
      await answerCB(env, cb.id); return;
    }
    const oldLevel = target.level;
    const res = await doAssign(env, power, targetId, pos.key);
    await clearState(env, uid);
    if (chat && msgId) await edit(env, chat, msgId,
      res.ok ? `${esc(res.admin.nick)}: ${res.pos.title} назначен(а).` : res.text, manageKB(power));
    if (res.ok) {
      const demoted = levelPower(pos.key) < levelPower(oldLevel);
      await notifyLeadership(env,
        demoted ? `⚠️ Понижение: ${esc(res.admin.nick)} ${oldLevel} → ${pos.key} (${pos.title}). Инициатор: ${esc(actor?.nick || uid)}`
                : `Назначение: ${esc(res.admin.nick)} — ${pos.title}. Инициатор: ${esc(actor?.nick || uid)}`, uid);
      await notifyUser(env, targetId,
        demoted ? `Тебя понизили: ${oldLevel} → ${pos.key} — ${pos.title}.` : `Тебе назначена должность: ${pos.title}. Нажми /start`);
    }
    await answerCB(env, cb.id, res.ok ? "Готово" : "Ошибка"); return;
  }

  if (parts[0] === "sphere") {
    if (power < 6) { await deny(); return; }
    const res = await doAssign(env, power, Number(parts[2]), parts[1], Number(parts[3]));
    await clearState(env, uid);
    if (chat && msgId) await edit(env, chat, msgId, res.ok ? `${esc(res.admin.nick)}: ${res.pos.title}, сфера ${res.admin.sphere}` : res.text, manageKB(power));
    await notifyUser(env, Number(parts[2]), `Тебе назначена должность: ${res.ok ? res.pos.title : ""}. Сфера: ${res.ok ? res.admin.sphere : ""}.`);
    await answerCB(env, cb.id, "Готово"); return;
  }

  if (data === "mgr:authapps" || data === "mgr:rules") {
    const kind = data === "mgr:rules" ? "rules" : "auth";
    if (kind === "rules" ? power < 10 : !canReviewAuth(admins, uid, env)) { await deny(); return; }
    const pending = (await getApps(env)).filter((a) => a.status === "pending" && a.kind === kind).sort((a, b) => b.id - a.id);
    if (!pending.length) { await answerCB(env, cb.id, "Заявок нет", true); return; }
    if (chat && msgId) await edit(env, chat, msgId, kind === "rules" ? "Правила на согласовании:" : "Заявки на авторизацию:",
      inline(pending.slice(0, 8).map((a) => [{ text: `#${a.id} ${a.nick} ✅`, callback_data: `app:ok:${a.id}` }, { text: `#${a.id} 🚫`, callback_data: `app:no:${a.id}` }])));
    await answerCB(env, cb.id); return;
  }

  if (data === "mgr:newrules") {
    if (power < 9) { await deny(); return; }
    await setState(env, uid, { flow: "rules", step: "text" });
    if (chat && msgId) await edit(env, chat, msgId, "Напиши текст доп. правил.\n\nОни не должны противоречить общим правилам и должны быть в единой теме раздела администрации на форуме. Отправлю зам. спец./спец. на согласование.");
    await answerCB(env, cb.id); return;
  }

  if (data === "mgr:age") {
    if (power < 6) { await deny(); return; }
    if (!admins.length) { await answerCB(env, cb.id, "Состав пустой", true); return; }
    if (chat && msgId) await edit(env, chat, msgId, "Кому указать возраст?", staffPickKB(admins, "age"));
    await answerCB(env, cb.id); return;
  }

  if (data === "mgr:sheets") {
    if (power < 7) { await deny(); return; }
    await setState(env, uid, { flow: "sheets", step: "url" });
    if (chat && msgId) await edit(env, chat, msgId, "Пришли ссылку Apps Script (.../exec) или «сбросить».");
    await answerCB(env, cb.id); return;
  }

  if (data === "mgr:bind") {
    if (power < 7) { await deny(); return; }
    await setState(env, uid, { flow: "bind", step: "row" });
    if (chat && msgId) await edit(env, chat, msgId, "🔗 Привязка: <code>telegram_id;ник</code>");
    await answerCB(env, cb.id); return;
  }

  if (parts[0] === "puntype") {
    if (power < 6) { await deny(); return; }
    const targetId = Number(parts[2]);
    if (!getAdmin(admins, targetId)) { await answerCB(env, cb.id, "Не найден", true); return; }
    await setState(env, uid, { flow: "pun", step: "text", target_id: targetId, pun_type: parts[1] });
    if (chat && msgId) await edit(env, chat, msgId,
      `${PUN_LABEL[parts[1]] || "Наказание"}. Напиши причину:`);
    await answerCB(env, cb.id); return;
  }

  if (data === "mgr:punhist") {
    if (power < 6) { await deny(); return; }
    const list = (await getPunishments(env)).slice(0, 12);
    if (!list.length) { await answerCB(env, cb.id, "История наказаний пуста", true); return; }
    if (chat && msgId) await edit(env, chat, msgId, "📜 <b>История наказаний</b>\n\n" + list.map((p) =>
      `#${p.id} ${esc(p.nick)} — ${esc(PUN_LABEL[p.type] || p.type)}\nПричина: ${esc(p.reason)}\nВыдал: ${esc(p.by)} · ${esc(p.date)}`
    ).join("\n\n————\n\n"));
    await answerCB(env, cb.id); return;
  }

  if (["mgr:pun", "mgr:clr"].includes(data)) {
    if (power < 6) { await deny(); return; }
    if (!admins.length) { await answerCB(env, cb.id, "Состав пустой", true); return; }
    const action = data.split(":")[1];
    if (chat && msgId) await edit(env, chat, msgId, action === "pun" ? "Кому выдать наказание?" : "С кого снять наказание?", staffPickKB(admins, action));
    await answerCB(env, cb.id); return;
  }

  if (data === "mgr:rm") {
    if (power < 6) { await deny(); return; }
    if (chat && msgId) await edit(env, chat, msgId, "Кого снять с должности?", staffPickKB(admins, "rm"));
    await answerCB(env, cb.id); return;
  }

  if (parts[0] === "page") {
    if (power < 6) { await deny(); return; }
    if (chat && msgId) await tg(env, "editMessageReplyMarkup", { chat_id: chat, message_id: msgId, reply_markup: staffPickKB(admins, parts[1], Number(parts[2])) });
    await answerCB(env, cb.id); return;
  }

  if (parts[0] === "pick" && parts[1] !== "assign") {
    if (power < 6) { await deny(); return; }
    const action = parts[1], targetId = Number(parts[2]);
    const target = getAdmin(admins, targetId);
    if (!target) { await answerCB(env, cb.id, "Не найден", true); return; }
    if (levelPower(target.level) > maxAssign(power) && power < 11) { await answerCB(env, cb.id, "Выше тебя по должности", true); return; }
    if (action === "rm") {
      if (chat && msgId) await edit(env, chat, msgId, `Снять ${esc(target.nick)}?`, confirmKB("rm", targetId));
    } else if (action === "pun") {
      if (chat && msgId) await edit(env, chat, msgId, `Выбери тип наказания для ${esc(target.nick)}:`, punTypeKB(targetId));
    } else if (action === "age") {
      await setState(env, uid, { flow: "setage", step: "value", target_id: targetId });
      if (chat && msgId) await edit(env, chat, msgId, `Возраст для ${esc(target.nick)} (число лет):`);
    } else if (action === "clr") {
      target.punishment = "";
      await saveAdmins(env, upsertAdmin(admins, target));
      if (chat && msgId) await edit(env, chat, msgId, `С ${esc(target.nick)} снято наказание.`, manageKB(power));
    }
    await answerCB(env, cb.id); return;
  }

  if (parts[0] === "ok" && parts[1] === "rm") {
    if (power < 6) { await deny(); return; }
    const targetId = Number(parts[2]);
    const target = getAdmin(admins, targetId);
    if (!target || (levelPower(target.level) > maxAssign(power) && power < 11)) { await answerCB(env, cb.id, "Нельзя", true); return; }
    if (levelPower(target.level) >= 11 && admins.filter((a) => levelPower(a.level) >= 9).length <= 1) {
      await answerCB(env, cb.id, "Нельзя убрать последнее руководство — сначала назначь Заместителя спец. или Главного администратора", true);
      return;
    }
    await saveAdmins(env, admins.filter((a) => a.telegram_id !== targetId));
    if (chat && msgId) await edit(env, chat, msgId, `${esc(target.nick)} снят с администрации.`, manageKB(power));
    await notifyUser(env, targetId, "Тебя сняли с администрации сервера 78.");
    await notifyLeadership(env, `🚫 ${esc(target.nick)} снят с администрации. Инициатор: ${esc(actor?.nick || uid)}`, uid);
    await answerCB(env, cb.id, "Снят"); return;
  }

  await answerCB(env, cb.id);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/") return new Response("OK — server 78 admin bot", { status: 200 });
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "webhook" && parts[1] === env.WEBHOOK_SECRET && request.method === "POST") {
      let update;
      try { update = await request.json(); } catch { return new Response("bad json", { status: 400 }); }
      ctx.waitUntil(
        (update.message ? handleMessage(update.message, env)
          : update.callback_query ? handleCallback(update.callback_query, env)
          : Promise.resolve()).catch((e) => console.error("Bot error:", e))
      );
      return new Response("OK", { status: 200 });
    }
    return new Response("Not found", { status: 404 });
  },
};
