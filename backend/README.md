# Сервер и БД

Локальный API для сайта и iOS. Нужен Node.js 24 LTS (24.15+). Сервер использует встроенный SQLite и запускается из корня репозитория.

```sh
node backend/server.mjs
```

Для проверки откройте второй терминал.

```sh
curl http://127.0.0.1:8787/api/health
node --test backend/server.test.mjs
```

Миграция создаёт `backend/data/brewer.sqlite`, добавляет способы, зерно и общий тестовый рецепт `demo-v60`. Данные остаются в файле между запусками. Каталог показывает общий рецепт и личные рецепты текущего аккаунта. Избранное хранится для каждого аккаунта отдельно.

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
| `GET /methods` | Сессия | `200`, массив объектов вида `{ "id": "m-v60", "name": "Hario V60", "type": "pourover" }` |
| `GET /recipes` | Сессия. Параметры `page`, `limit`, `q`, `methodId`, `favorite=true` опциональны | `200`, объект с `items`, `total`, `page`, `limit` |
| `GET /recipes/:id` | Сессия | `200`, рецепт |
| `POST /recipes` | Сессия и рецепт | `201`, сохранённый рецепт |
| `PATCH /recipes/:id` | Сессия владельца и поля для изменения | `200`, сохранённый рецепт |
| `PUT /recipes/:id/favorite` | Сессия и `{ "isFavorite": true }` или `false` | `200`, рецепт с актуальным `isFavorite` |
| `DELETE /recipes/:id` | Сессия владельца | `204` |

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

## Формат рецепта V60 для согласования

Масса задаётся в граммах, время — в секундах. `targetGrams` — суммарный вес воды после пролива. По достижении цели начинается пауза `pauseSec`. После последнего пролива тестовый сценарий завершается ручным подтверждением на весах. Паузы 45 и 30 секунд заданы для демонстрации.

Пример тела запроса `POST /recipes`.

```json
{
  "title": "V60 — 15 г кофе / 250 г воды",
  "methodId": "m-v60",
  "coffeeGrams": 15,
  "waterGrams": 250,
  "pours": [
    { "targetGrams": 40, "pauseSec": 45 },
    { "targetGrams": 150, "pauseSec": 30 },
    { "targetGrams": 250, "pauseSec": 0 }
  ],
  "instructions": "После последнего пролива дождитесь стекания и нажмите «Готово»."
}
```

Для ориентира ниже показана часть ответа `GET /recipes?favorite=true` после добавления общего рецепта в избранное. В каждом проливе ответ дополнительно содержит стабильный `id` и `waterGrams`, массу воды одного пролива.

```json
{
  "items": [
    {
      "id": "demo-v60",
      "title": "V60 — 15 г кофе / 250 г воды",
      "methodId": "m-v60",
      "method": { "id": "m-v60", "name": "Hario V60", "type": "pourover" },
      "coffeeGrams": 15,
      "waterGrams": 250,
      "pours": [
        { "id": "p-1", "targetGrams": 40, "waterGrams": 40, "pauseSec": 45 },
        { "id": "p-2", "targetGrams": 150, "waterGrams": 110, "pauseSec": 30 },
        { "id": "p-3", "targetGrams": 250, "waterGrams": 100, "pauseSec": 0 }
      ],
      "isFavorite": true,
      "canEdit": false
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 10
}
```

Ошибки возвращают `code` и читаемое `message`. Основные статусы — `400` неверные поля, `401` нет сессии или неверные данные входа, `403` нет прав на изменение общего рецепта, `404` рецепт недоступен, `409` email уже зарегистрирован.

[Запуск сайта](../web/README.md) · [Критерии MVP](../docs/mvp.md)
