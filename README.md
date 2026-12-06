# Code verification bot

Регистрация по email и паролю с подтверждением через Telegram.
Сайт создаёт заявку, пользователь открывает персональную ссылку на бота,
получает шестизначный код и вводит его на сайте. 

**Стек:** Node.js 24, TypeScript, Fastify, grammY, PostgreSQL 18.

## Запуск

Понадобятся Docker, Docker Compose и бот, созданный через [BotFather](https://t.me/BotFather).

1. Создать файл окружения:

   ```bash
   cp .env.example .env
   ```

2. Заполнить в `.env`:
   - `BOT_USERNAME` -- username бота без `@`;
   - `BOT_TOKEN` -- токен из BotFather;
   - `VERIFICATION_SECRET` -- отдельный случайный секрет для HMAC кодов.

   Сгенерировать секрет можно через Docker:

   ```bash
   docker run --rm node:24 node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('hex'))"
   ```

3. Запустить приложение и БД:

   ```bash
   docker compose up --build -d
   ```

Миграции применяются автоматически перед запуском приложения.
API доступно на `http://localhost:3000`, PostgreSQL -- на `127.0.0.1:5434`.
Данные БД сохраняются в Docker volume.

```bash
docker compose logs -f app db  # Логи
docker compose down           # Остановка с сохранением данных БД
```

## API

### `POST /auth/register`

```json
{
  "email": "user@example.com",
  "password": "example-password-123"
}
```

Ответ `201` содержит `registrationId`, `telegramUrl` и `expiresAt`.
Нужно открыть `telegramUrl` и нажать «Запустить» в Telegram, чтобы получить код.

### `POST /auth/verify`

Дальше нужно передать ID из ответа регистрации и актуальный код в виде строки:

```json
{
  "registrationId": "00000000-0000-4000-8000-000000000001",
  "code": "012345"
}
```

При успехе -- `200` с `{ "userId": "...", "status": "confirmed" }`.
Неверный код даёт `400`, истёкший -- `410`, исчерпание попыток -- `429`,
повторное подтверждение или занятый email/Telegram -- `409`.

### `GET /health`

Возвращает `200`, если приложение может выполнить запрос к PostgreSQL, иначе `503`.

## Правила подтверждения

- Заявка действует 10 минут, код -- до 5 минут в пределах срока заявки.
- Повторная отправка доступна раз в минуту; новый код заменяет прежний.
- На заявку допускается 5 неверных проверок, включая проверки после переотправки.
- Один Telegram-аккаунт соответствует одному зарегистрированному пользователю.

Значения сроков и лимитов настраиваются в `.env`, список настроек есть в `.env.example`.

## Прокси

По умолчанию Telegram API используется напрямую. При необходимости можно задать
`BOT_PROXY_URL` -- HTTP(S)-прокси, доступный из контейнера.

Пример можно увидеть в `compose.override.example.yaml`.
