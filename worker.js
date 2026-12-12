// Telegram-бот администрации сервера 78 для Cloudflare Workers (webhook).
// Переменные окружения (secrets): BOT_TOKEN, WEBHOOK_SECRET; опционально CHIEF_IDS.

const RANKS = {
  "1": "Младший модератор",
  "2": "Модератор",
  "2.5": "Старший модератор",
  "3": "Администратор",
  "4": "Старший администратор",
};
const NEXT = { "1": "2", "2": "2.5", "2.5": "3", "3": "4" };

const BTN = {
  PROFILE: "👤 Мой профиль",
  PROMOTE: "⬆️ Заявка на повышение",
  UNPUNISH: "⚖️ Снятие наказания",
  MY_APPS: "📄 Мои заявки",
  REVIEW: "🛡 Заявки на рассмотрение",
  STAFF: "📋 Состав администрации",
  MANAGE: "👑 Управление составом",
  CANCEL: "❌ Отмена",
};

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function normalizeLevel(v) {
  const t = String(v ?? "1").trim().replace(",", ".");
  if (RANKS[t]) return t;
  const n = Number(t);
  if (n === 2.5) return "2.5";
  if ([1, 2, 3, 4].includes(n)) return String(Math.trunc(n));
  return "1";
}
function levelTitle(v) { return RANKS[normalizeLevel(v)] || "Неизвестно"; }
function nextLevel(v) { return NEXT[normalizeLevel(v)] || null; }
function now() { return new Date().toISOString().slice(0, 16).replace("T", " "); }

/* ---------- KV ---------- */
async function getKV(env, key, fallback) {
  const raw = await env.BOT_KV.get(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}
async function setKV(env, key, value) { await env.BOT_KV.put(key, JSON.stringify(value)); }
const getAdmins = (env) => getKV(env, "admins", []);
const saveAdmins = (env, value) => setKV(env, "admins", value);
const getCurators = (env) => getKV(env, "curators", []);
const saveCurators = (env, value) => setKV(env, "curators", value);
const getApps = (env) => getKV(env, "apps", []);
const saveApps = (env, value) => setKV(env, "apps", value);
const getState = (env, uid) => getKV(env, "state:" + uid, null);
const setState = (env, uid, value) => setKV(env, "state:" + uid, value);
const clearState = (env, uid) => env.BOT_KV.delete("state:" + uid);

function chiefIds(env) {
  return String(env.CHIEF_IDS || "")
    .replace(/\s/g, "")
    .split(",")
    .filter((x) => /^\d+$/.test(x))
    .map(Number);
}
function isCurator(curators, env, uid) {
  return curators.some((c) => c.id === uid) || chiefIds(env).includes(uid);
}
function getAdmin(admins, uid) { return admins.find((a) => a.telegram_id === uid) || null; }
function upsertAdmin(admins, admin) {
  const i = admins.findIndex((a) => a.telegram_id === admin.telegram_id);
  if (i >= 0) admins[i] = admin; else admins.push(admin);
  return admins;
}

/* ---------- Telegram API ---------- */
async function tg(env, method, payload) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  return r.json().catch(() => ({ ok: false }));
}
function send(env, chat, text, markup) {
  return tg(env, "sendMessage", {
    chat_id: chat, text, parse_mode: "HTML",
    ...(markup ? { reply_markup: markup } : {}),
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
    callback_query_id: id,
    ...(text ? { text } : {}),
    ...(alert ? { show_alert: true } : {}),
  });
}
async function notifyUser(env, uid, text) {
  try { await send(env, uid, text); } catch {}
}

/* ---------- Клавиатуры ---------- */
function replyMenu(cur) {
  const rows = [
    [{ text: BTN.PROFILE }],
    [{ text: BTN.PROMOTE }, { text: BTN.UNPUNISH }],
    [{ text: BTN.MY_APPS }, { text: BTN.STAFF }],
  ];
  const extra = [];
  if (cur) extra.push({ text: BTN.REVIEW }, { text: BTN.MANAGE });
  if (extra.length) rows.push(extra);
  return { keyboard: rows, resize_keyboard: true };
}
const cancelKB = () => ({ keyboard: [[{ text: BTN.CANCEL }]], resize_keyboard: true });
const inline = (rows) => ({ inline_keyboard: rows });
const reviewKB = (id) => inline([[
  { text: "✅ Одобрить", callback_data: `app:ok:${id}` },
  { text: "🚫 Отклонить", callback_data: `app:no:${id}` },
]]);
function manageKB(cur) {
  const rows = [
    [{ text: "➕ Назначить админа", callback_data: "mgr:add" }],
    [{ text: "⬆️ Сменить уровень", callback_data: "mgr:lvl" }],
    [{ text: "🚫 Снять с должности", callback_data: "mgr:rm" }],
    [{ text: "⚠️ Выдать наказание", callback_data: "mgr:pun" }],
    [{ text: "✅ Снять наказание", callback_data: "mgr:clr" }],
  ];
  if (cur) rows.push([{ text: "👥 Кураторы бота", callback_data: "mgr:cur" }]);
  return inline(rows);
}
function levelsKB(levels, prefix) {
  const rows = levels.map((l) => [{ text: `${l} ${RANKS[l]}`, callback_data: `${prefix}:${l}` }]);
  rows.push([{ text: "↩️ Назад", callback_data: "mgr:home" }]);
  return inline(rows);
}
function staffPickKB(admins, action, page = 0) {
  const per = 8;
  const chunk = admins.slice(page * per, (page + 1) * per).map((a) => [{
    text: `${a.level} | ${a.nick}`,
    callback_data: `pick:${action}:${a.telegram_id}`,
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
const curatorsKB = () => inline([
  [{ text: "➕ Добавить куратора", callback_data: "mgr:curadd" }],
  [{ text: "➖ Убрать куратора", callback_data: "mgr:currm" }],
  [{ text: "↩️ Назад", callback_data: "mgr:home" }],
]);

/* ---------- Тексты ---------- */
function ranksList() {
  return ["Уровни администрации сервера 78:", ""]
    .concat(Object.keys(RANKS).map((k) => `${k} — ${RANKS[k]}`)).join("\n");
}
function profileText(a) {
  const nxt = nextLevel(a.level);
  return `👤 <b>Профиль администратора</b>\nСервер 78\n\n` +
    `Ник: <b>${esc(a.nick)}</b>\n` +
    `Уровень: <b>${a.level}</b> — ${levelTitle(a.level)}\n` +
    `Балл: <b>${esc(a.points)}</b>\n` +
    `Репорты: <b>${esc(a.reports)}</b>\n` +
    `Дней в админке: <b>${esc(a.days)}</b>\n` +
    `Наказание: <b>${esc(a.punishment || "нет")}</b>\n\n` +
    (nxt ? `Следующий уровень: ${nxt} — ${levelTitle(nxt)}` : "Вы на максимальном уровне");
}
function staffText(admins) {
  if (!admins.length) return "Состав пустой. Куратор может назначить админов в «Управление составом».";
  const order = ["4", "3", "2.5", "2", "1"];
  const lines = ["📋 <b>Администрация сервера 78</b>", ""];
  for (const lvl of order) {
    const people = admins.filter((a) => a.level === lvl);
    if (!people.length) continue;
    lines.push(`<b>${lvl} — ${levelTitle(lvl)}</b>`);
    for (const a of people) {
      lines.push(`• ${esc(a.nick)} | балл ${esc(a.points)} | репорты ${esc(a.reports)} | дней ${esc(a.days)}`);
    }
    lines.push("");
  }
  return lines.join("\n").trim();
}
const KIND = { promote: "повышение", unpunish: "снятие наказания" };
const STATUS = { pending: "на рассмотрении", approved: "одобрена", rejected: "отклонена" };
function appCard(app) {
  return `📄 Заявка #${app.id} (${KIND[app.kind] || app.kind})\n` +
    `От: ${esc(app.nick)} (ур. ${app.level} — ${levelTitle(app.level)})\n` +
    `Статус: ${STATUS[app.status] || app.status}\n` +
    `Дата: ${app.created_at}\n\n${esc(app.text)}`;
}

/* ---------- Заявки ---------- */
async function addApp(env, admin, kind, text) {
  const apps = await getApps(env);
  const id = apps.reduce((m, a) => Math.max(m, a.id), 0) + 1;
  const app = {
    id, kind, telegram_id: admin.telegram_id, nick: admin.nick,
    level: admin.level, text, status: "pending", created_at: now(), reviewer_id: null,
  };
  apps.push(app);
  await saveApps(env, apps);
  return app;
}
async function notifyReviewers(env, applicantId, app) {
  const curators = await getCurators(env);
  const targets = new Set([...curators.map((c) => c.id), ...chiefIds(env)]);
  targets.delete(applicantId);
  for (const uid of targets) {
    try { await send(env, uid, appCard(app), reviewKB(app.id)); } catch {}
  }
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

/* ---------- Обработка сообщений ---------- */
async function handleMessage(msg, env) {
  const uid = msg.from?.id;
  if (!uid) return;
  const text = String(msg.text || "").trim();
  const admins = await getAdmins(env);
  const curators = await getCurators(env);
  const cur = isCurator(curators, env, uid);
  const state = await getState(env, uid);

  if (text === BTN.CANCEL || text === "/cancel") {
    await clearState(env, uid);
    await send(env, uid, "Отменено.", replyMenu(cur));
    return;
  }

  // FSM
  if (state) {
    if (state.flow === "promote" && state.step === "reason") {
      const a = getAdmin(admins, uid);
      if (!a) { await clearState(env, uid); await send(env, uid, "Профиль не найден."); return; }
      const app = await addApp(env, a, "promote", text);
      await clearState(env, uid);
      await send(env, uid, `Заявка #${app.id} отправлена старшим.`, replyMenu(cur));
      await notifyReviewers(env, uid, app);
      return;
    }
    if (state.flow === "unpunish" && state.step === "reason") {
      const a = getAdmin(admins, uid);
      if (!a) { await clearState(env, uid); await send(env, uid, "Профиль не найден."); return; }
      const app = await addApp(env, a, "unpunish", text);
      await clearState(env, uid);
      await send(env, uid, `Заявка #${app.id} отправлена старшим.`, replyMenu(cur));
      await notifyReviewers(env, uid, app);
      return;
    }
    if (state.flow === "bind" && state.step === "row") {
      const parts = text.replace(/,/g, ";").split(";").map((p) => p.trim());
      if (parts.length < 3 || !/^\d+$/.test(parts[0])) {
        await send(env, uid, "Нужен формат: id;ник;уровень;балл;репорты;дни;наказание");
        return;
      }
      while (parts.length < 7) parts.push("");
      const a = {
        telegram_id: Number(parts[0]), nick: parts[1], level: normalizeLevel(parts[2]),
        points: parts[3] || "0", reports: parts[4] || "0", days: parts[5] || "0",
        punishment: parts[6] || "",
      };
      await saveAdmins(env, upsertAdmin(admins, a));
      await clearState(env, uid);
      await send(env, uid, `Сохранено: ${esc(a.nick)} — ур. ${a.level} (${levelTitle(a.level)})`, replyMenu(cur));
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
      await send(env, uid, `Ник: ${esc(text)}\nВыбери уровень:`, levelsKB(Object.keys(RANKS), "setnew"));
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
    if (state.flow === "curadd" && state.step === "id") {
      if (!cur) { await clearState(env, uid); return; }
      let target = null, nick = "куратор";
      if (msg.forward_from?.id) {
        target = msg.forward_from.id;
        nick = msg.forward_from.first_name || `id:${target}`;
      } else if (/^\d+$/.test(text)) {
        target = Number(text);
        const a = getAdmin(admins, target);
        nick = a ? a.nick : `id:${target}`;
      }
      if (!target) { await send(env, uid, "Нужен ID или пересланное сообщение."); return; }
      const nextCur = curators.filter((c) => c.id !== target).concat([{ id: target, nick }]);
      await saveCurators(env, nextCur);
      const a = getAdmin(admins, target);
      if (a && Number(a.level) < 4) { a.level = "4"; await saveAdmins(env, upsertAdmin(admins, a)); }
      await clearState(env, uid);
      await send(env, uid, `Куратор добавлен: ${esc(nick)} (<code>${target}</code>).`);
      await notifyUser(env, target, "Тебя сделали куратором бота администрации сервера 78. Нажми /start");
      return;
    }
  }

  switch (text) {
    case "/start": {
      if (curators.length === 0 && chiefIds(env).length === 0) {
        const nick = msg.from.first_name || "Куратор";
        await saveCurators(env, [{ id: uid, nick }]);
        await saveAdmins(env, upsertAdmin(admins, {
          telegram_id: uid, nick, level: "4", points: "0", reports: "0", days: "0", punishment: "",
        }));
        await send(env, uid,
          "Ты первый, кто запустил бота, поэтому стал <b>куратором</b>.\n" +
          "Через «Управление составом» назначь других админов и кураторов.",
          replyMenu(true));
        return;
      }
      let t = `Бот администрации <b>сервера 78</b>.\nСостав назначают только кураторы бота.\n\n${ranksList()}\n\n`;
      const a = getAdmin(admins, uid);
      t += cur ? "Ты куратор бота. Можешь назначать админов и других кураторов."
        : a ? "Ты в составе. Профиль и заявки — кнопками ниже."
        : "Тебя ещё нет в составе. Попроси куратора бота назначить тебя.";
      await send(env, uid, t, replyMenu(cur));
      return;
    }
    case BTN.PROFILE:
    case "/profile": {
      const a = getAdmin(admins, uid);
      if (!a) { await send(env, uid, "Тебя нет в таблице администрации. Нужна привязка через /bind."); return; }
      await send(env, uid, profileText(a));
      return;
    }
    case BTN.STAFF:
    case "/staff":
      await send(env, uid, staffText(admins));
      return;
    case BTN.MY_APPS: {
      const mine = (await getApps(env)).filter((a) => a.telegram_id === uid).sort((a, b) => b.id - a.id).slice(0, 10);
      if (!mine.length) { await send(env, uid, "У тебя пока нет заявок."); return; }
      await send(env, uid, mine.map(appCard).join("\n\n————\n\n"));
      return;
    }
    case BTN.PROMOTE: {
      const a = getAdmin(admins, uid);
      if (!a) { await send(env, uid, "Сначала тебя должны добавить в таблицу."); return; }
      const nxt = nextLevel(a.level);
      if (!nxt) { await send(env, uid, "Ты уже старший администратор — повышать некуда."); return; }
      await setState(env, uid, { flow: "promote", step: "reason" });
      await send(env, uid,
        `Заявка на повышение\nСейчас: ${a.level} — ${levelTitle(a.level)}\n` +
        `Следующий: ${nxt} — ${levelTitle(nxt)}\n\n` +
        "Напиши обоснование: активность, репорты, срок, почему готов к повышению.",
        cancelKB());
      return;
    }
    case BTN.UNPUNISH: {
      const a = getAdmin(admins, uid);
      if (!a) { await send(env, uid, "Сначала тебя должны добавить в таблицу."); return; }
      await setState(env, uid, { flow: "unpunish", step: "reason" });
      await send(env, uid,
        `Заявка на снятие наказания\nСейчас в таблице: ${a.punishment || "наказание не указано"}\n\n` +
        "Напиши, какое наказание снять и почему.",
        cancelKB());
      return;
    }
    case BTN.REVIEW:
    case "/review": {
      if (!cur) { await send(env, uid, "Рассматривать заявки могут только кураторы бота."); return; }
      const pending = (await getApps(env)).filter((a) => a.status === "pending").sort((a, b) => b.id - a.id);
      if (!pending.length) { await send(env, uid, "Открытых заявок нет."); return; }
      for (const app of pending) await send(env, uid, appCard(app), reviewKB(app.id));
      return;
    }
    case BTN.MANAGE:
    case "/manage": {
      if (!cur) { await send(env, uid, "Назначать и снимать админов могут только кураторы бота."); return; }
      await clearState(env, uid);
      await send(env, uid, "Управление составом сервера 78.", manageKB(true));
      return;
    }
    case "/bind": {
      if (!cur) { await send(env, uid, "Назначать людей можно через «Управление составом»."); return; }
      await setState(env, uid, { flow: "bind", step: "row" });
      await send(env, uid,
        "Пришли строку:\n<code>telegram_id;ник;уровень;балл;репорты;дни;наказание</code>\n\n" +
        "Пример:\n<code>123456789;Carl_Johnson;2;85;12;40;</code>\nУровень: 1 / 2 / 2.5 / 3 / 4",
        cancelKB());
      return;
    }
  }
}

/* ---------- Обработка callback ---------- */
async function handleCallback(cb, env) {
  const uid = cb.from.id;
  const data = String(cb.data || "");
  const parts = data.split(":");
  const msg = cb.message;
  const chat = msg?.chat?.id;
  const msgId = msg?.message_id;
  const curators = await getCurators(env);
  const cur = isCurator(curators, env, uid);
  const admins = await getAdmins(env);

  async function deny() {
    await answerCB(env, cb.id, "Назначать и снимать админов могут только кураторы бота.", true);
  }
  async function denyEdit(text) {
    if (chat && msgId) await edit(env, chat, msgId, text, replyMenu(cur));
    await answerCB(env, cb.id);
  }

  if (parts[0] === "app" && (parts[1] === "ok" || parts[1] === "no")) {
    if (!cur) { await answerCB(env, cb.id, "Нет прав", true); return; }
    const id = Number(parts[2]);
    const apps = await getApps(env);
    const app = apps.find((a) => a.id === id);
    if (!app || app.status !== "pending") { await answerCB(env, cb.id, "Заявка уже обработана"); return; }
    const status = parts[1] === "ok" ? "approved" : "rejected";
    app.status = status;
    app.reviewer_id = uid;
    await saveApps(env, apps);
    if (status === "approved") await applyDecision(env, app);
    const result = status === "approved" ? "одобрена" : "отклонена";
    if (chat && msgId) await edit(env, chat, msgId, `${appCard(app)}\n\nРешение: ${result}`);
    await notifyUser(env, app.telegram_id, `Твоя заявка #${app.id} ${result}.`);
    await answerCB(env, cb.id, "Готово");
    return;
  }

  if (data === "mgr:home") {
    if (!cur) { await deny(); return; }
    await clearState(env, uid);
    if (chat && msgId) await edit(env, chat, msgId, "Управление составом сервера 78.", manageKB(true));
    await answerCB(env, cb.id);
    return;
  }

  if (data === "mgr:add") {
    if (!cur) { await deny(); return; }
    await setState(env, uid, { flow: "add", step: "id" });
    if (chat && msgId) await edit(env, chat, msgId,
      "Назначение админа.\nПришли его Telegram ID цифрами или перешли любое его сообщение боту.");
    await answerCB(env, cb.id);
    return;
  }

  if (["mgr:lvl", "mgr:rm", "mgr:pun", "mgr:clr"].includes(data)) {
    if (!cur) { await deny(); return; }
    if (!admins.length) { await answerCB(env, cb.id, "Состав пустой", true); return; }
    const action = data.split(":")[1];
    const labels = { lvl: "Кого повысить или понизить?", rm: "Кого снять с должности?", pun: "Кому выдать наказание?", clr: "С кого снять наказание?" };
    if (chat && msgId) await edit(env, chat, msgId, labels[action], staffPickKB(admins, action));
    await answerCB(env, cb.id);
    return;
  }

  if (parts[0] === "page") {
    if (!cur) { await deny(); return; }
    const action = parts[1], page = Number(parts[2]);
    if (chat && msgId) await tg(env, "editMessageReplyMarkup", {
      chat_id: chat, message_id: msgId, reply_markup: staffPickKB(admins, action, page),
    });
    await answerCB(env, cb.id);
    return;
  }

  if (parts[0] === "pick") {
    if (!cur) { await deny(); return; }
    const action = parts[1], targetId = Number(parts[2]);
    if (action === "currm") {
      const next = curators.filter((c) => c.id !== targetId);
      if (!next.length) {
        if (chat && msgId) await edit(env, chat, msgId, "Нельзя убрать последнего куратора.", manageKB(true));
        await answerCB(env, cb.id, "Нельзя убрать последнего куратора");
        return;
      }
      await saveCurators(env, next);
      if (chat && msgId) await edit(env, chat, msgId, "Куратор удалён.", manageKB(true));
      await answerCB(env, cb.id);
      return;
    }
    const target = getAdmin(admins, targetId);
    if (!target) { await answerCB(env, cb.id, "Человек не найден", true); return; }
    if (action === "lvl") {
      await setState(env, uid, { flow: "setlvl", target_id: targetId });
      if (chat && msgId) await edit(env, chat, msgId,
        `${esc(target.nick)} сейчас ${target.level} — ${levelTitle(target.level)}\nНовый уровень:`,
        levelsKB(Object.keys(RANKS), "setlvl"));
    } else if (action === "rm") {
      if (chat && msgId) await edit(env, chat, msgId,
        `Снять ${esc(target.nick)} (${target.level} — ${levelTitle(target.level)})?`, confirmKB("rm", targetId));
    } else if (action === "pun") {
      await setState(env, uid, { flow: "pun", step: "text", target_id: targetId });
      if (chat && msgId) await edit(env, chat, msgId, `Напиши наказание для ${esc(target.nick)}.`);
    } else if (action === "clr") {
      target.punishment = "";
      await saveAdmins(env, upsertAdmin(admins, target));
      if (chat && msgId) await edit(env, chat, msgId, `С ${esc(target.nick)} снято наказание.`, manageKB(true));
    }
    await answerCB(env, cb.id);
    return;
  }

  if (parts[0] === "ok" && parts[1] === "rm") {
    if (!cur) { await deny(); return; }
    const targetId = Number(parts[2]);
    const target = getAdmin(admins, targetId);
    if (!target) { await answerCB(env, cb.id, "Нельзя", true); return; }
    if (curators.some((c) => c.id === targetId) && curators.length <= 1) {
      await answerCB(env, cb.id, "Последнего куратора снимать нельзя", true);
      return;
    }
    await saveAdmins(env, admins.filter((a) => a.telegram_id !== targetId));
    if (chat && msgId) await edit(env, chat, msgId, `${esc(target.nick)} снят с администрации.`, manageKB(true));
    await notifyUser(env, targetId, "Тебя сняли с администрации сервера 78.");
    await answerCB(env, cb.id, "Снят");
    return;
  }

  if (parts[0] === "setnew" || parts[0] === "setlvl") {
    if (!cur) { await deny(); return; }
    const level = normalizeLevel(parts[1]);
    const state = await getState(env, uid);
    let targetId = null, nick = null;
    if (parts[0] === "setnew") {
      targetId = state?.target_id;
      nick = state?.nick;
      if (!targetId || !nick) {
        if (chat && msgId) await edit(env, chat, msgId, "Сессия сброшена.", manageKB(true));
        await answerCB(env, cb.id, "Начни заново", true);
        return;
      }
    } else {
      targetId = state?.target_id;
      const a = getAdmin(admins, targetId);
      if (!a) { await answerCB(env, cb.id, "Нельзя", true); return; }
      nick = a.nick;
    }
    const existing = getAdmin(admins, targetId);
    const a = existing || {
      telegram_id: targetId, nick, level, points: "0", reports: "0", days: "0", punishment: "",
    };
    a.nick = nick;
    a.level = level;
    await saveAdmins(env, upsertAdmin(admins, a));
    await clearState(env, uid);
    if (chat && msgId) await edit(env, chat, msgId,
      `${esc(a.nick)}: уровень ${level} — ${levelTitle(level)}`, manageKB(true));
    if (!existing) await notifyUser(env, targetId,
      `Тебя назначили в администрацию сервера 78: ${level} — ${levelTitle(level)}.\nНажми /start`);
    else await notifyUser(env, targetId, `Твой уровень на сервере 78 изменён: ${level} — ${levelTitle(level)}`);
    await answerCB(env, cb.id, "Готово");
    return;
  }

  if (data === "mgr:cur") {
    if (!cur) { await deny(); return; }
    const lines = ["👥 Кураторы бота (их может быть несколько):", ""];
    for (const c of curators) lines.push(`• ${esc(c.nick)} — <code>${c.id}</code>`);
    if (chat && msgId) await edit(env, chat, msgId, lines.join("\n"), curatorsKB());
    await answerCB(env, cb.id);
    return;
  }

  if (data === "mgr:curadd") {
    if (!cur) { await deny(); return; }
    await setState(env, uid, { flow: "curadd", step: "id" });
    if (chat && msgId) await edit(env, chat, msgId, "Пришли Telegram ID нового куратора или перешли его сообщение.");
    await answerCB(env, cb.id);
    return;
  }

  if (data === "mgr:currm") {
    if (!cur) { await deny(); return; }
    if (!curators.length) { await answerCB(env, cb.id, "Кураторов нет", true); return; }
    const items = curators.map((c) => {
      const a = getAdmin(admins, c.id);
      return { telegram_id: c.id, nick: c.nick, level: a ? a.level : "кур." };
    });
    if (chat && msgId) await edit(env, chat, msgId,
      "Кого убрать из кураторов? Последнего убрать нельзя.", staffPickKB(items, "currm"));
    await answerCB(env, cb.id);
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
