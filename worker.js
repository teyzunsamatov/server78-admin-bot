// Telegram-бот администрации сервера 78 — Cloudflare Workers (webhook).
// secrets: BOT_TOKEN, WEBHOOK_SECRET; опционально CHIEF_IDS.

const RANKS = {
  "1":   { title: "Младший модератор", power: 1 },
  "2":   { title: "Модератор", power: 2 },
  "2.5": { title: "Старший модератор", power: 2.5 },
  "3":   { title: "Администратор", power: 3 },
  "3.5": { title: "Следящий форума", power: 3.5 },
  "4":   { title: "Старший администратор", power: 4 },
  "4.5": { title: "Старший следящий", power: 4.5 },
  "4.7": { title: "Заместитель куратора", power: 4.7 },
  "5":   { title: "Куратор администрации / агентов поддержки / организаций", power: 5 },
  "6":   { title: "Заместитель главного администратора", power: 6 },
  "7":   { title: "Главный администратор", power: 7 },
  "8":   { title: "Заместитель специального администратора", power: 8 },
  "9":   { title: "Специальный администратор", power: 9 },
};
const ORDER = ["1", "2", "2.5", "3", "3.5", "4", "4.5", "4.7", "5", "6", "7", "8", "9"];
const NEXT = { "1": "2", "2": "2.5", "2.5": "3", "3": "4", "4": "5", "5": "6", "6": "7", "7": "8", "8": "9" };
const SCOPES = ["Администрация", "Агенты поддержки", "Организации"];

const BTN = {
  PROFILE: "👤 Мой профиль",
  PROMOTE: "⬆️ Заявка на повышение",
  UNPUNISH: "⚖️ Снятие наказания",
  MY_APPS: "📄 Мои заявки",
  REVIEW: "🛡 Заявки на рассмотрение",
  STAFF: "📋 Состав администрации",
  MANAGE: "👑 Управление составом",
  AUTH: "🔐 Авторизация (стать админом)",
  RULES: "📜 Правила сервера",
  CANCEL: "❌ Отмена",
};

function esc(v) {
  return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function normalizeLevel(v) {
  const t = String(v ?? "1").trim().replace(",", ".");
  if (RANKS[t]) return t;
  const n = Number(t);
  const found = ORDER.find((k) => RANKS[k].power === n);
  return found || "1";
}
function levelTitle(v) { return RANKS[normalizeLevel(v)].title; }
function levelPower(v) { return RANKS[normalizeLevel(v)].power; }
function nextLevel(v) { return NEXT[normalizeLevel(v)] || null; }
function now() { return new Date().toISOString().slice(0, 16).replace("T", " "); }
function maxAssign(power) {
  if (power >= 9) return 9;
  if (power >= 8) return 8;
  if (power >= 7) return 6;
  if (power >= 6) return 5;
  if (power >= 5) return 4;
  return 0;
}
function canAssign(actorPower, level) {
  return actorPower >= 5 && levelPower(level) <= maxAssign(actorPower);
}

/* ---------- KV ---------- */
async function getKV(env, key, fallback) {
  const raw = await env.BOT_KV.get(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}
async function setKV(env, key, value) { await env.BOT_KV.put(key, JSON.stringify(value)); }
const getAdmins = (env) => getKV(env, "admins", []);
const saveAdmins = (env, v) => setKV(env, "admins", v);
const getApps = (env) => getKV(env, "apps", []);
const saveApps = (env, v) => setKV(env, "apps", v);
const getRules = (env) => getKV(env, "server_rules", null);
const saveRules = (env, v) => setKV(env, "server_rules", v);
const getState = (env, uid) => getKV(env, "state:" + uid, null);
const setState = (env, uid, v) => setKV(env, "state:" + uid, v);
const clearState = (env, uid) => env.BOT_KV.delete("state:" + uid);

function chiefIds(env) {
  return String(env.CHIEF_IDS || "").replace(/\s/g, "").split(",")
    .filter((x) => /^\d+$/.test(x)).map(Number);
}
function getAdmin(admins, uid) { return admins.find((a) => a.telegram_id === uid) || null; }
function powerOf(admins, uid, env) {
  const a = getAdmin(admins, uid);
  if (a) return levelPower(a.level);
  return chiefIds(env).includes(uid) ? 9 : 0;
}
function isStaff(admins, uid, env) { return powerOf(admins, uid, env) >= 5; }
function upsertAdmin(admins, admin) {
  const i = admins.findIndex((a) => a.telegram_id === admin.telegram_id);
  if (i >= 0) admins[i] = admin; else admins.push(admin);
  return admins;
}

/* ---------- Telegram API ---------- */
async function tg(env, method, payload) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
  });
  return r.json().catch(() => ({ ok: false }));
}
function send(env, chat, text, markup) {
  return tg(env, "sendMessage", {
    chat_id: chat, text, parse_mode: "HTML", ...(markup ? { reply_markup: markup } : {}),
  });
}
function edit(env, chat, msgId, text, markup) {
  return tg(env, "editMessageText", {
    chat_id: chat, message_id: msgId, text, parse_mode: "HTML",
    ...(markup ? { reply_markup: markup } : {}),
  });
}
function answerCB(env, id, text, alert) {
  return tg(env, "answerCallbackQuery", {
    callback_query_id: id, ...(text ? { text } : {}), ...(alert ? { show_alert: true } : {}),
  });
}
async function notifyUser(env, uid, text) { try { await send(env, uid, text); } catch {} }

/* ---------- Клавиатуры ---------- */
function replyMenu(staff) {
  const rows = [
    [{ text: BTN.PROFILE }, { text: BTN.AUTH }],
    [{ text: BTN.PROMOTE }, { text: BTN.UNPUNISH }],
    [{ text: BTN.MY_APPS }, { text: BTN.STAFF }],
    [{ text: BTN.RULES }],
  ];
  if (staff) rows.push([{ text: BTN.REVIEW }, { text: BTN.MANAGE }]);
  return { keyboard: rows, resize_keyboard: true };
}
const cancelKB = () => ({ keyboard: [[{ text: BTN.CANCEL }]], resize_keyboard: true });
const inline = (rows) => ({ inline_keyboard: rows });
const reviewKB = (id) => inline([[
  { text: "✅ Одобрить", callback_data: `app:ok:${id}` },
  { text: "🚫 Отклонить", callback_data: `app:no:${id}` },
]]);
function manageKB(power) {
  const rows = [
    [{ text: "➕ Назначить админа", callback_data: "mgr:add" }],
    [{ text: "⬆️ Сменить уровень", callback_data: "mgr:lvl" }],
    [{ text: "🚫 Снять с должности", callback_data: "mgr:rm" }],
    [{ text: "⚠️ Выдать наказание", callback_data: "mgr:pun" }],
    [{ text: "✅ Снять наказание", callback_data: "mgr:clr" }],
    [{ text: "🪪 Заявки на авторизацию", callback_data: "mgr:authapps" }],
    [{ text: "🔗 Привязка к таблице", callback_data: "mgr:bind" }],
  ];
  if (power >= 8) rows.push([{ text: "📜 Согласовать правила", callback_data: "mgr:rules" }]);
  if (power >= 7) rows.push([{ text: "🛠 Дополнительные правила", callback_data: "mgr:newrules" }]);
  rows.push([{ text: "↩️ Назад", callback_data: "mgr:home" }]);
  return inline(rows);
}
function levelsKB(maxPower, prefix) {
  const rows = ORDER.filter((k) => RANKS[k].power <= maxPower && RANKS[k].power >= 1)
    .map((k) => [{ text: `${k} | ${RANKS[k].title}`, callback_data: `${prefix}:${k}` }]);
  rows.push([{ text: "↩️ Назад", callback_data: "mgr:home" }]);
  return inline(rows);
}
function scopesKB(targetId, level) {
  const rows = SCOPES.map((s) => [{ text: s, callback_data: `scope:${level}:${targetId}:${SCOPES.indexOf(s)}` }]);
  return inline(rows);
}
function staffPickKB(admins, action, page = 0) {
  const per = 8;
  const chunk = admins.slice(page * per, (page + 1) * per).map((a) => [{
    text: `${a.level} | ${a.nick}`, callback_data: `pick:${action}:${a.telegram_id}`,
  }]);
  const nav = [];
  if (page > 0) nav.push({ text: "⬅️", callback_data: `page:${action}:${page - 1}` });
  if ((page + 1) * per < admins.length) nav.push({ text: "➡️", callback_data: `page:${action}:${page + 1}` });
  if (nav.length) chunk.push(nav);
  chunk.push([{ text: "↩️ Назад", callback_data: "mgr:home" }]);
  return inline(chunk);
}
const confirmKB = (action, id) => inline([[
  { text: "Да", callback_data: `ok:${action}:${id}` },
  { text: "Нет", callback_data: "mgr:home" },
]]);

/* ---------- Тексты ---------- */
function ranksList() {
  return ["Иерархия администрации сервера 78:", ""]
    .concat(ORDER.slice().reverse().map((k) => `${k} — ${RANKS[k].title}`)).join("\n");
}
function profileText(a) {
  const nxt = nextLevel(a.level);
  return `👤 <b>Профиль администратора</b>\nСервер 78\n\n` +
    `Ник: <b>${esc(a.nick)}</b>\n` +
    `Уровень: <b>${a.level}</b> — ${levelTitle(a.level)}\n` +
    (a.scope ? `Сфера: <b>${esc(a.scope)}</b>\n` : "") +
    `Балл: <b>${esc(a.points)}</b>\nРепорты: <b>${esc(a.reports)}</b>\n` +
    `Дней в админке: <b>${esc(a.days)}</b>\n` +
    `Наказание: <b>${esc(a.punishment || "нет")}</b>\n\n` +
    (nxt ? `Следующий уровень: ${nxt} — ${levelTitle(nxt)}` : "Вы на максимальном уровне");
}
function staffText(admins) {
  if (!admins.length) return "Состав пустой. Куратор может назначить админов в «Управление составом».";
  const lines = ["📋 <b>Администрация сервера 78</b>", ""];
  for (const k of ORDER.slice().reverse()) {
    const people = admins.filter((a) => a.level === k);
    if (!people.length) continue;
    lines.push(`<b>${k} — ${RANKS[k].title}</b>`);
    for (const a of people) lines.push(`• ${esc(a.nick)}${a.scope ? ` [${esc(a.scope)}]` : ""} | балл ${esc(a.points)} | репорты ${esc(a.reports)} | дней ${esc(a.days)}`);
    lines.push("");
  }
  return lines.join("\n").trim();
}
const KIND = { promote: "повышение", unpunish: "снятие наказания", auth: "авторизация", rules: "доп. правила" };
const STATUS = { pending: "на рассмотрении", approved: "одобрена", rejected: "отклонена" };
function appCard(app) {
  return `📄 Заявка #${app.id} (${KIND[app.kind] || app.kind})\n` +
    `От: ${esc(app.nick)} (ур. ${app.level} — ${levelTitle(app.level)})\n` +
    `Статус: ${STATUS[app.status] || app.status}\nДата: ${app.created_at}\n\n${esc(app.text)}`;
}

/* ---------- Заявки ---------- */
async function addApp(env, data) {
  const apps = await getApps(env);
  const id = apps.reduce((m, a) => Math.max(m, a.id), 0) + 1;
  const app = { id, status: "pending", created_at: now(), reviewer_id: null, ...data };
  apps.push(app);
  await saveApps(env, apps);
  return app;
}
async function notifyStaff(env, applicantId, app, minPower = 5) {
  const admins = await getAdmins(env);
  const ids = new Set(chiefIds(env));
  for (const a of admins) if (levelPower(a.level) >= minPower) ids.add(a.telegram_id);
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

/* ---------- Сообщения ---------- */
async function handleMessage(msg, env) {
  const uid = msg.from?.id;
  if (!uid) return;
  const text = String(msg.text || "").trim();
  let admins = await getAdmins(env);
  const power = powerOf(admins, uid, env);
  const state = await getState(env, uid);

  if (text === BTN.CANCEL || text === "/cancel") {
    await clearState(env, uid);
    await send(env, uid, "Отменено.", replyMenu(power >= 5));
    return;
  }

  if (state) {
    if (state.flow === "promote" || state.flow === "unpunish") {
      const a = getAdmin(admins, uid);
      if (!a) { await clearState(env, uid); await send(env, uid, "Профиль не найден."); return; }
      const app = await addApp(env, {
        kind: state.flow, telegram_id: uid, nick: a.nick, level: a.level, text,
      });
      await clearState(env, uid);
      await send(env, uid, `Заявка #${app.id} отправлена старшим.`, replyMenu(power >= 5));
      await notifyStaff(env, uid, app);
      return;
    }
    if (state.flow === "auth" && state.step === "nick") {
      await setState(env, uid, { ...state, nick: text, step: "proof" });
      await send(env, uid,
        `Ник: ${esc(text)}\nТеперь пришли <b>доказательство</b>, что ты админ этого сервера: ` +
        "текстом (ссылка на профиль/скрин описанием) или фото с подписью.", cancelKB());
      return;
    }
    if (state.flow === "auth" && state.step === "proof") {
      const proof = text || (msg.photo ? `Фото: ${msg.photo[msg.photo.length - 1].file_id}` : "");
      if (!proof) { await send(env, uid, "Нужно текст или фото с доказательством."); return; }
      const app = await addApp(env, {
        kind: "auth", telegram_id: uid, nick: state.nick, level: "—",
        text: `Ник на сервере: ${state.nick}\nДоказательство: ${proof}`,
      });
      await clearState(env, uid);
      await send(env, uid,
        `Заявка #${app.id} на авторизацию отправлена. Куратор проверит доказательство и откроет доступ.`,
        replyMenu(power >= 5));
      await notifyStaff(env, uid, app);
      return;
    }
    if (state.flow === "bind" && state.step === "row") {
      const parts = text.replace(/,/g, ";").split(";").map((p) => p.trim());
      if (parts.length < 2 || !/^\d+$/.test(parts[0])) {
        await send(env, uid, "Формат: <code>telegram_id;ник</code> (например: 123456789;Carl)."); return;
      }
      const targetId = Number(parts[0]);
      const nick = parts[1];
      const found = admins.find((a) => a.nick.toLowerCase() === nick.toLowerCase());
      if (!found) {
        await send(env, uid, "В таблице нет такого ника. Сначала назначь админа через «➕ Назначить админа»."); return;
      }
      if (admins.some((a) => a.telegram_id === targetId && a.nick !== nick)) {
        await send(env, uid, "Этот Telegram ID уже привязан к другой строке."); return;
      }
      found.telegram_id = targetId;
      await saveAdmins(env, admins);
      await clearState(env, uid);
      await send(env, uid, `Строка «${esc(nick)}» привязана к ID <code>${targetId}</code>.`, replyMenu(power >= 5));
      await notifyUser(env, targetId, `Твоя строка в таблице администрации привязана к твоему Telegram ID. Нажми /start`);
      return;
    }
    if (state.flow === "add" && state.step === "id") {
      let target = null;
      if (msg.forward_from?.id) target = msg.forward_from.id;
      else if (/^\d+$/.test(text)) target = Number(text);
      if (!target) { await send(env, uid, "Нужен числовой ID или пересланное сообщение."); return; }
      await setState(env, uid, { ...state, target_id: target, step: "nick" });
      await send(env, uid, "Напиши игровой ник этого человека.", cancelKB());
      return;
    }
    if (state.flow === "add" && state.step === "nick") {
      await setState(env, uid, { ...state, nick: text, step: "level" });
      await send(env, uid, `Ник: ${esc(text)}\nВыбери уровень:`, levelsKB(maxAssign(power), "setnew"));
      return;
    }
    if (state.flow === "pun" && state.step === "text") {
      const target = getAdmin(admins, state.target_id);
      if (!target) { await clearState(env, uid); await send(env, uid, "Нельзя выдать наказание."); return; }
      target.punishment = text;
      await saveAdmins(env, upsertAdmin(admins, target));
      await clearState(env, uid);
      await send(env, uid, `${esc(target.nick)}: наказание записано — ${esc(text)}`);
      await notifyUser(env, target.telegram_id, `Тебе выдано наказание: ${esc(text)}`);
      return;
    }
    if (state.flow === "rules" && state.step === "text") {
      if (power < 7) { await clearState(env, uid); await send(env, uid, "Недостаточно прав."); return; }
      const app = await addApp(env, {
        kind: "rules", telegram_id: uid, nick: getAdmin(admins, uid)?.nick || "Главный администратор",
        level: String(power), text,
      });
      await clearState(env, uid);
      await send(env, uid,
        `Дополнительные правила отправлены специальному администратору на согласование (заявка #${app.id}).\n\n` +
        "Напоминание: правила не должны противоречить общим правилам серверов и должны быть расписаны в единой теме раздела администрации на форуме.",
        replyMenu(power >= 5));
      await notifyStaff(env, uid, app, 8);
      return;
    }
  }

  switch (text) {
    case "/start": {
      if (chiefIds(env).includes(uid) && !getAdmin(admins, uid)) {
        await saveAdmins(env, upsertAdmin(admins, {
          telegram_id: uid, nick: msg.from.first_name || "Администратор", level: "9",
          points: "0", reports: "0", days: "0", punishment: "",
        }));
        admins = await getAdmins(env);
      }
      if (!admins.length && chiefIds(env).length === 0) {
        const nick = msg.from.first_name || "Администратор";
        await saveAdmins(env, [{
          telegram_id: uid, nick, level: "9", points: "0", reports: "0", days: "0", punishment: "",
        }]);
        await send(env, uid,
          "Ты первый, кто запустил бота, поэтому стал <b>специальным администратором</b>.\n" +
          "Через «👑 Управление составом» назначь главного администратора, кураторов и остальных.",
          replyMenu(true));
        return;
      }
      let t = `Бот администрации <b>сервера 78</b>.\n\n${ranksList()}\n\n`;
      const a = getAdmin(admins, uid);
      t += power >= 5 ? "Ты в руководстве. Доступны заявки и управление составом."
        : a ? "Ты в составе. Профиль и заявки — кнопками ниже."
        : "Тебя нет в составе. Пройди «🔐 Авторизация» — куратор проверит доказательства и откроет доступ.";
      await send(env, uid, t, replyMenu(power >= 5));
      return;
    }
    case BTN.PROFILE:
    case "/profile": {
      const a = getAdmin(admins, uid);
      if (!a) { await send(env, uid, "Тебя нет в таблице. Пройди авторизацию."); return; }
      await send(env, uid, profileText(a));
      return;
    }
    case BTN.STAFF:
    case "/staff":
      await send(env, uid, staffText(admins));
      return;
    case BTN.RULES:
    case "/rules": {
      const r = await getRules(env);
      if (!r) { await send(env, uid, "Дополнительные правила сервера пока не установлены."); return; }
      await send(env, uid,
        `📜 <b>Дополнительные правила сервера 78</b>\n` +
        `Утверждено: ${esc(r.approved_by)} (${r.date})\n\n${esc(r.text)}`);
      return;
    }
    case BTN.MY_APPS: {
      const mine = (await getApps(env)).filter((a) => a.telegram_id === uid).sort((a, b) => b.id - a.id).slice(0, 10);
      if (!mine.length) { await send(env, uid, "У тебя пока нет заявок."); return; }
      await send(env, uid, mine.map(appCard).join("\n\n————\n\n"));
      return;
    }
    case BTN.AUTH:
    case "/auth": {
      await setState(env, uid, { flow: "auth", step: "nick" });
      await send(env, uid,
        "🔐 <b>Авторизация администратора</b>\n\n" +
        "1. Напиши свой ник на сервере/форуме.\n" +
        "2. Пришли доказательство, что ты админ этого сервера (текстом или фото).\n\n" +
        "Куратор проверит и откроет доступ.", cancelKB());
      return;
    }
    case BTN.PROMOTE: {
      const a = getAdmin(admins, uid);
      if (!a) { await send(env, uid, "Сначала пройди авторизацию."); return; }
      const nxt = nextLevel(a.level);
      if (!nxt) { await send(env, uid, "Ты на максимальном уровне."); return; }
      await setState(env, uid, { flow: "promote", step: "reason" });
      await send(env, uid,
        `Заявка на повышение\nСейчас: ${a.level} — ${levelTitle(a.level)}\nСледующий: ${nxt} — ${levelTitle(nxt)}\n\n` +
        "Напиши обоснование: активность, репорты, срок.", cancelKB());
      return;
    }
    case BTN.UNPUNISH: {
      const a = getAdmin(admins, uid);
      if (!a) { await send(env, uid, "Сначала пройди авторизацию."); return; }
      await setState(env, uid, { flow: "unpunish", step: "reason" });
      await send(env, uid,
        `Заявка на снятие наказания\nСейчас: ${a.punishment || "не указано"}\n\nНапиши, какое наказание снять и почему.`,
        cancelKB());
      return;
    }
    case BTN.REVIEW:
    case "/review": {
      if (power < 5) { await send(env, uid, "Рассматривать заявки могут только кураторы и выше."); return; }
      const pending = (await getApps(env)).filter((a) => a.status === "pending" && a.kind !== "rules").sort((a, b) => b.id - a.id);
      if (!pending.length) { await send(env, uid, "Открытых заявок нет."); return; }
      for (const app of pending) await send(env, uid, appCard(app), reviewKB(app.id));
      return;
    }
    case BTN.MANAGE:
    case "/manage": {
      if (power < 5) { await send(env, uid, "Управлять составом могут только кураторы и выше."); return; }
      await clearState(env, uid);
      await send(env, uid, "Управление составом сервера 78.", manageKB(power));
      return;
    }
  }
}

/* ---------- Callback ---------- */
async function handleCallback(cb, env) {
  const uid = cb.from.id;
  const data = String(cb.data || "");
  const parts = data.split(":");
  const chat = cb.message?.chat?.id;
  const msgId = cb.message?.message_id;
  const admins = await getAdmins(env);
  const power = powerOf(admins, uid, env);
  const actor = getAdmin(admins, uid);

  const deny = () => answerCB(env, cb.id, "Недостаточно прав", true);
  async function denyEdit(text) {
    if (chat && msgId) await edit(env, chat, msgId, text, replyMenu(power >= 5));
    await answerCB(env, cb.id);
  }

  if (parts[0] === "app" && (parts[1] === "ok" || parts[1] === "no")) {
    const id = Number(parts[2]);
    const apps = await getApps(env);
    const app = apps.find((a) => a.id === id);
    if (!app || app.status !== "pending") { await answerCB(env, cb.id, "Заявка уже обработана"); return; }
    if (app.kind === "rules") {
      if (power < 8) { await deny(); return; }
    } else if (power < 5) { await deny(); return; }

    if (parts[1] === "no") {
      app.status = "rejected";
      app.reviewer_id = uid;
      await saveApps(env, apps);
      if (chat && msgId) await edit(env, chat, msgId, `${appCard(app)}\n\nРешение: отклонена`);
      await notifyUser(env, app.telegram_id, `Твоя заявка #${app.id} отклонена.`);
      await answerCB(env, cb.id, "Готово");
      return;
    }

    if (app.kind === "auth") {
      await setState(env, uid, { flow: "authlevel", app_id: app.id });
      if (chat && msgId) await edit(env, chat, msgId,
        `${appCard(app)}\n\nВыбери уровень, который дать этому человеку:`,
        levelsKB(maxAssign(power), "setauth"));
      await answerCB(env, cb.id);
      return;
    }

    app.status = "approved";
    app.reviewer_id = uid;
    await saveApps(env, apps);
    if (app.kind === "rules") {
      await saveRules(env, {
        text: app.text, approved_by: actor?.nick || `id:${uid}`, date: now(),
      });
    } else {
      await applyDecision(env, app);
    }
    if (chat && msgId) await edit(env, chat, msgId, `${appCard(app)}\n\nРешение: одобрена`);
    await notifyUser(env, app.telegram_id,
      app.kind === "rules" ? `Твои дополнительные правила одобрены и опубликованы.` : `Твоя заявка #${app.id} одобрена.`);
    await answerCB(env, cb.id, "Готово");
    return;
  }

  if (parts[0] === "setauth") {
    if (power < 5) { await deny(); return; }
    const level = normalizeLevel(parts[1]);
    if (!canAssign(power, level)) { await answerCB(env, cb.id, "Этот уровень тебе нельзя ставить", true); return; }
    const state = await getState(env, uid);
    const apps = await getApps(env);
    const app = apps.find((a) => a.id === state?.app_id && a.kind === "auth" && a.status === "pending");
    if (!app) { await answerCB(env, cb.id, "Заявка не найдена", true); return; }
    app.status = "approved";
    app.reviewer_id = uid;
    await saveApps(env, apps);
    const fresh = await getAdmins(env);
    const a = {
      telegram_id: app.telegram_id, nick: app.nick, level, points: "0", reports: "0", days: "0", punishment: "",
    };
    await saveAdmins(env, upsertAdmin(fresh, a));
    await clearState(env, uid);
    if (chat && msgId) await edit(env, chat, msgId,
      `${appCard(app)}\n\nДоступ открыт: ур. ${level} — ${levelTitle(level)}`);
    await notifyUser(env, app.telegram_id,
      `Ты авторизован в администрации сервера 78: ур. ${level} — ${levelTitle(level)}.\nНажми /start`);
    await answerCB(env, cb.id, "Готово");
    return;
  }

  if (data === "mgr:home") {
    if (power < 5) { await deny(); return; }
    await clearState(env, uid);
    if (chat && msgId) await edit(env, chat, msgId, "Управление составом сервера 78.", manageKB(power));
    await answerCB(env, cb.id);
    return;
  }

  if (data === "mgr:authapps" || data === "mgr:rules") {
    if (power < (data === "mgr:rules" ? 8 : 5)) { await deny(); return; }
    const kind = data === "mgr:rules" ? "rules" : "auth";
    const pending = (await getApps(env)).filter((a) => a.status === "pending" && a.kind === kind).sort((a, b) => b.id - a.id);
    if (!pending.length) { await answerCB(env, cb.id, "Заявок нет", true); return; }
    if (chat && msgId) await edit(env, chat, msgId,
      kind === "rules" ? "📜 Правила на согласовании:" : "🪪 Заявки на авторизацию:",
      inline(pending.slice(0, 8).map((a) => [
        { text: `#${a.id} ${a.nick} ✅`, callback_data: `app:ok:${a.id}` },
        { text: `#${a.id} 🚫`, callback_data: `app:no:${a.id}` },
      ])));
    await answerCB(env, cb.id);
    return;
  }

  if (data === "mgr:newrules") {
    if (power < 7) { await deny(); return; }
    await setState(env, uid, { flow: "rules", step: "text" });
    if (chat && msgId) await edit(env, chat, msgId,
      "Напиши текст дополнительных правил сервера.\n\n" +
      "Они не должны противоречить общим правилам серверов и должны быть расписаны в единой теме раздела администрации на форуме. " +
      "После ввода отправлю их специальному администратору на согласование.");
    await answerCB(env, cb.id);
    return;
  }

  if (data === "mgr:bind") {
    if (power < 5) { await deny(); return; }
    await setState(env, uid, { flow: "bind", step: "row" });
    if (chat && msgId) await edit(env, chat, msgId,
      "🔗 Привязка к таблице.\nПришли: <code>telegram_id;ник</code>\nПример: <code>123456789;Carl_Johnson</code>");
    await answerCB(env, cb.id);
    return;
  }

  if (data === "mgr:add") {
    if (power < 5) { await deny(); return; }
    await setState(env, uid, { flow: "add", step: "id" });
    if (chat && msgId) await edit(env, chat, msgId,
      "Назначение админа.\nПришли Telegram ID цифрами или перешли любое его сообщение боту.");
    await answerCB(env, cb.id);
    return;
  }

  if (["mgr:lvl", "mgr:rm", "mgr:pun", "mgr:clr"].includes(data)) {
    if (power < 5) { await deny(); return; }
    if (!admins.length) { await answerCB(env, cb.id, "Состав пустой", true); return; }
    const action = data.split(":")[1];
    const labels = { lvl: "Кого повысить или понизить?", rm: "Кого снять с должности?", pun: "Кому выдать наказание?", clr: "С кого снять наказание?" };
    if (chat && msgId) await edit(env, chat, msgId, labels[action], staffPickKB(admins, action));
    await answerCB(env, cb.id);
    return;
  }

  if (parts[0] === "page") {
    if (power < 5) { await deny(); return; }
    const action = parts[1], page = Number(parts[2]);
    if (chat && msgId) await tg(env, "editMessageReplyMarkup", {
      chat_id: chat, message_id: msgId, reply_markup: staffPickKB(admins, action, page),
    });
    await answerCB(env, cb.id);
    return;
  }

  if (parts[0] === "pick") {
    if (power < 5) { await deny(); return; }
    const action = parts[1], targetId = Number(parts[2]);
    const target = getAdmin(admins, targetId);
    if (!target) { await answerCB(env, cb.id, "Человек не найден", true); return; }
    if (levelPower(target.level) > maxAssign(power)) {
      await answerCB(env, cb.id, "Этот человек выше тебя по должности", true);
      return;
    }
    if (action === "lvl") {
      await setState(env, uid, { flow: "setlvl", target_id: targetId });
      if (chat && msgId) await edit(env, chat, msgId,
        `${esc(target.nick)} сейчас ${target.level} — ${levelTitle(target.level)}\nНовый уровень:`,
        levelsKB(maxAssign(power), "setlvl"));
    } else if (action === "rm") {
      if (chat && msgId) await edit(env, chat, msgId,
        `Снять ${esc(target.nick)} (${target.level} — ${levelTitle(target.level)})?`, confirmKB("rm", targetId));
    } else if (action === "pun") {
      await setState(env, uid, { flow: "pun", step: "text", target_id: targetId });
      if (chat && msgId) await edit(env, chat, msgId, `Напиши наказание для ${esc(target.nick)}.`);
    } else if (action === "clr") {
      target.punishment = "";
      await saveAdmins(env, upsertAdmin(admins, target));
      if (chat && msgId) await edit(env, chat, msgId, `С ${esc(target.nick)} снято наказание.`, manageKB(power));
    }
    await answerCB(env, cb.id);
    return;
  }

  if (parts[0] === "ok" && parts[1] === "rm") {
    if (power < 5) { await deny(); return; }
    const targetId = Number(parts[2]);
    const target = getAdmin(admins, targetId);
    if (!target || levelPower(target.level) > maxAssign(power)) { await answerCB(env, cb.id, "Нельзя", true); return; }
    if (levelPower(target.level) >= 9 && power < 9) { await answerCB(env, cb.id, "Специального администратора снимает только равный", true); return; }
    await saveAdmins(env, admins.filter((a) => a.telegram_id !== targetId));
    if (chat && msgId) await edit(env, chat, msgId, `${esc(target.nick)} снят с администрации.`, manageKB(power));
    await notifyUser(env, targetId, "Тебя сняли с администрации сервера 78.");
    await answerCB(env, cb.id, "Снят");
    return;
  }

  if (parts[0] === "setnew" || parts[0] === "setlvl") {
    if (power < 5) { await deny(); return; }
    const level = normalizeLevel(parts[1]);
    if (!canAssign(power, level)) { await answerCB(env, cb.id, "Этот уровень тебе нельзя ставить", true); return; }
    const state = await getState(env, uid);
    let targetId = state?.target_id;
    let nick = state?.nick;
    if (parts[0] === "setlvl") {
      const a = getAdmin(admins, targetId);
      if (!a) { await answerCB(env, cb.id, "Нельзя", true); return; }
      nick = a.nick;
    }
    if (!targetId || !nick) {
      if (chat && msgId) await edit(env, chat, msgId, "Сессия сброшена.", manageKB(power));
      await answerCB(env, cb.id, "Начни заново", true);
      return;
    }
    const existing = getAdmin(admins, targetId);
    const a = existing || {
      telegram_id: targetId, nick, level, points: "0", reports: "0", days: "0", punishment: "",
    };
    a.nick = nick;
    a.level = level;
    if (level === "5" && !a.scope) {
      if (chat && msgId) {
        await setState(env, uid, { flow: "scope", target_id: targetId, level });
        await edit(env, chat, msgId, `Выбери сферу куратора для ${esc(nick)}:`, scopesKB(targetId, level));
      }
      await answerCB(env, cb.id);
      return;
    }
    await saveAdmins(env, upsertAdmin(admins, a));
    await clearState(env, uid);
    if (chat && msgId) await edit(env, chat, msgId,
      `${esc(a.nick)}: уровень ${level} — ${levelTitle(level)}`, manageKB(power));
    await notifyUser(env, targetId,
      existing ? `Твой уровень на сервере 78 изменён: ${level} — ${levelTitle(level)}`
               : `Тебя назначили в администрацию сервера 78: ${level} — ${levelTitle(level)}.\nНажми /start`);
    await answerCB(env, cb.id, "Готово");
    return;
  }

  if (parts[0] === "scope") {
    if (power < 5) { await deny(); return; }
    const level = parts[1], targetId = Number(parts[2]), idx = Number(parts[3]);
    const a = getAdmin(admins, targetId);
    if (!a) { await answerCB(env, cb.id, "Не найден", true); return; }
    a.scope = SCOPES[idx] || SCOPES[0];
    a.level = level;
    await saveAdmins(env, upsertAdmin(admins, a));
    await clearState(env, uid);
    if (chat && msgId) await edit(env, chat, msgId,
      `${esc(a.nick)}: ${level} — ${levelTitle(level)}, сфера: ${a.scope}`, manageKB(power));
    await notifyUser(env, targetId, `Твой уровень: ${level} — ${levelTitle(level)}. Сфера: ${a.scope}.`);
    await answerCB(env, cb.id, "Готово");
    return;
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
