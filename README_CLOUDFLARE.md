# Бот сервера 78 на Cloudflare Workers (бесплатно 24/7)

Cloudflare Workers Free — **бесплатно без банковской карты**, работает постоянно
(webhook, нет «сна» как у Hugging Face / Render / Koyeb).

Лимиты бесплатного плана: 100 000 запросов/день, KV — 1 000 записей/день,
100 000 чтений/день, 1 ГБ хранилища. Для этого бота с запасом.

## Что в файлах

- `worker.js` — весь бот (команды, кнопки, заявки, управление составом)
- `wrangler.toml` — конфигурация; нужно вставить ID KV-пространства
- `package.json` — для деплоя через `wrangler`

## Шаг 1. Регистрация

Зарегистрируйся на [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) — карта не нужна.

## Шаг 2. Создай KV-пространство

1. **Workers и Pages → KV** → **Создать пространство**.
2. Название: `server78-bot`.
3. Скопируй **ID** пространства.
4. Вставь его в `wrangler.toml` вместо `PASTE_YOUR_KV_NAMESPACE_ID`.

## Шаг 3. Загрузи код

### Способ А — через веб-редактор (без установки Node)

1. **Workers и Pages → Создать приложение → Worker → Создать Worker**.
2. Название: `server78-admin-bot` → **Создать**.
3. Нажми **Редактировать код**, удали всё и вставь содержимое `worker.js` → **Сохранить и развернуть**.
4. **Настройки → Переменные → Привязки KV-пространств** → добавь:
   - Имя переменной: `BOT_KV`
   - Пространство: `server78-bot`

### Способ Б — через Wrangler (если есть Node.js)

```
npm install
npx wrangler login
npx wrangler secret put BOT_TOKEN
npx wrangler secret put WEBHOOK_SECRET
npx wrangler deploy
```

ID KV уже указан в `wrangler.toml`.

## Шаг 4. Добавь секреты

В **Настройки Worker → Переменные → Секреты** (или через `wrangler secret put`):

| Имя | Значение |
|-----|----------|
| `BOT_TOKEN` | токен бота (@BotFather) |
| `WEBHOOK_SECRET` | любая случайная строка без спецсимволов, например `s78bot-2026-x7k` |
| `CHIEF_IDS` | необязательно: ID кураторов через запятую. Если пусто — первый `/start` станет куратором |

⚠️ Токен и секрет **не** зашиты в код — они хранятся только в настройках Cloudflare.

## Шаг 5. Установи webhook

Адрес Worker после деплоя: `https://server78-admin-bot.<твой-subdomain>.workers.dev`

Выполни (подставь свой токен, субдомен и секрет):

```
curl -X POST "https://api.telegram.org/bot<ТОКЕН>/setWebhook" ^
  -H "Content-Type: application/json" ^
  -d "{\"url\":\"https://server78-admin-bot.<субдомен>.workers.dev/webhook/<WEBHOOK_SECRET>\"}"
```

Проверка: `https://api.telegram.org/bot<ТОКЕН>/getWebhookInfo` — должно быть `pending_update_count: 0`
и `last_error` пустым.

## Шаг 6. Проверь бота

Напиши боту **@vladimiradmins_bot** → `/start`.
Первый пользователь становится куратором и может назначать админов через «👑 Управление составом».

## Важно

- Если меняешь `WEBHOOK_SECRET`, повторно выполни шаг 5.
- Если меняешь `BOT_TOKEN`, тоже выполни шаг 5 заново.
- Логи: **Workers и Pages → твой Worker → Журналы (Logs)**.
- Данные (состав, заявки, кураторы) хранятся в KV и **не теряются** при перезапуске Worker.
