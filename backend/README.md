# Сервер и БД

Локальный API для сайта и iOS. Нужен Node.js 24 LTS (24.15+). Сервер использует встроенный SQLite и запускается из корня репозитория.

```sh
node backend/server.mjs
```

Для проверки откройте второй терминал.

```sh
curl http://127.0.0.1:8787/api/health
```

Миграция создаёт `backend/data/brewer.sqlite`, добавляет способы, зерно и общий тестовый рецепт `demo-v60`. Данные остаются в файле между запусками.

| Переменная | Значение по умолчанию |
| --- | --- |
| `BREWER_HOST` | `127.0.0.1` |
| `BREWER_PORT` | `8787` |
| `BREWER_DB_PATH` | `backend/data/brewer.sqlite` |
| `BREWER_SECURE_COOKIE` | `0` для локального HTTP. Для HTTPS используйте `1`. |

## API для iOS

Базовый адрес для симулятора на том же Mac — `http://127.0.0.1:8787/api`. Веб-клиент получает cookie `brewer_session` с атрибутом `HttpOnly`. iOS указывает `"sessionMode": "token"` при входе и передаёт полученный `accessToken` в заголовке `Authorization: Bearer <accessToken>`. Сервер выдаёт оба вида сессии на семь дней. Для входа используется один и тот же email и пароль.

| Метод и путь | Что передать | Ответ |
| --- | --- | --- |
| `POST /auth/register` | `name`, `email`, `password`, опционально `sessionMode` | `201`, пользователь и сессия |
| `POST /auth/login` | `email`, `password`, опционально `sessionMode` | `200`, пользователь и сессия |
| `GET /me` | Сессия | `200`, объект `{ "user": { "id", "name", "email" } }` |
| `POST /auth/logout` | Сессия, которую нужно завершить | `204` |

Пример тела запроса `POST /auth/login` для симулятора.

```json
{
  "email": "demo@example.test",
  "password": "<пароль, заданный при регистрации>",
  "sessionMode": "token"
}
```

В ответе приходят `user` с постоянным ID, срок действия сессии и токен. У веб-клиента поле `accessToken` отсутствует.

```json
{
  "user": {
    "id": "b487368a-27e1-4dad-b059-f92c7a6ebc5a",
    "name": "Амир",
    "email": "demo@example.test"
  },
  "expiresAt": "2026-12-13T10:00:00.000Z",
  "accessToken": "<токен сессии>"
}
```

[Запуск сайта](../web/README.md) · [Критерии MVP](../docs/mvp.md)
