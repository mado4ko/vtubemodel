# PenguTube

Локальная студия PNG-аватара для стримов: аватар реагирует на голос, проигрывает реакции и алерты, выводится в OBS как браузерный источник.

## Запуск

Нужен [Node.js](https://nodejs.org) 18+. Зависимостей нет.

```
PenguTube.cmd
```

или `node studio/server.js --open`.

- Студия: `http://127.0.0.1:17863/`
- Источник для OBS: `http://127.0.0.1:17863/?obs` (1024 × 1024)
- Порт меняется переменной `PENGU_PORT`.

## Состав

| Путь | Что это |
|---|---|
| `studio/` | Сервер (`server.js`) и интерфейс студии |
| `layers*/` | Слои моделей аватара: основная, `psy`, `felt`, `feet` |
| `StreamDeck-Icons/` | Иконки для страницы Stream Deck |
| `studio/build_deck.py` | Генерирует ключ `studio/.deck-key` и профиль Stream Deck |

## Stream Deck

Кнопки шлют `POST http://127.0.0.1:17863/deck` с JSON `{"action": ..., "key": ...}` через плагин Web Requests.
Действия: `play` (`id`), `stop`, `blink`, `preset` (`slot` 1–4), `settings` (`model`, `hat`, `gaze`).
Ключ лежит в `studio/.deck-key` и в репозиторий не попадает; без него эндпоинт `/deck` отключён.

## Реакции зрителей с сайта

Студия сама опрашивает сайт, входящих подключений не требуется. Задайте переменные окружения:

- `PENGU_PULL` — HTTPS-адрес эндпоинта на сайте;
- `PENGU_KEY` — общий секретный ключ.

Раз в 1,3 с студия шлёт `POST` с заголовком `Authorization: Bearer <ключ>` и телом `{allowed, delay, pricing}`.
Сайт отвечает `204`, если заказов нет, или `200` с `{"animation", "user", "seconds", "price"}`,
где `price = seconds × pricing.rate`, а `seconds` — одно из `pricing.seconds`.

## Что не хранится в репозитории

`studio/.deck-key`, `studio/settings.json`, `studio/presets.json` и файлы `*.streamDeckProfile` — они создаются локально.
