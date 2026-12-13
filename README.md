# Zыrk

Мобильное приложение с текстовыми квестами, генерируемыми ИИ. Каждое решение влияет на историю — нет двух одинаковых прохождений.

<br>

<div align="center">
  <img src="docs/screenshots/01_splash.svg" width="160" alt="Splash" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/02_onboarding.svg" width="160" alt="Онбординг" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/03_home.svg" width="160" alt="Навигация" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/04_setup.svg" width="160" alt="Настройка квеста" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/05_game.svg" width="160" alt="Игровой экран" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/06_completion.svg" width="160" alt="Завершение" />
</div>

<br>

## Стек

| Слой | Технология |
|---|---|
| Mobile | React Native + Expo + TypeScript |
| State | Zustand |
| Network | TanStack Query + Axios |
| Storage | AsyncStorage |
| Backend | NestJS + TypeScript |
| БД | PostgreSQL (Docker) + Prisma ORM |
| AI | OpenAI / Groq / Mistral |

## Структура проекта

```
text_quests_ai/
├── backend/                 # NestJS API
│   └── docker-compose.yml   # PostgreSQL для разработки
├── mobile/                  # Expo React Native
├── telegram/                # Telegram-бот
└── deploy/telegram/         # независимый серверный стек бота
```

Telegram-бот запускается отдельно от мобильного приложения и использует свою
базу и API с локальной моделью Ollama. Подробности запуска и управления —
в [инструкции](docs/telegram-deploy.md).

---

## Быстрый старт

Запускаются в двух терминалах: сначала backend, затем mobile.

### 1. Backend

**Требования:** Node.js 18+, Docker (PostgreSQL поднимается автоматически)

```bash
cd backend
yarn install
cp .env.example .env   # заполнить переменные
yarn prisma:generate
yarn dev               # всё разом: БД (Docker) → миграции → API
```

Каждый шаг отдельно:

```bash
yarn db:up             # только PostgreSQL в Docker
yarn migrate:deploy    # только применить миграции
yarn start:dev         # только API (watch-режим)
yarn db:down           # остановить БД
```

Swagger UI: http://localhost:3000/api/docs

### 2. Mobile

**Требования:** Node.js 18+, [Expo Go](https://expo.dev/go) на симуляторе или устройстве

```bash
cd mobile
yarn install
# Указать IP машины в constants/index.ts → API_BASE_URL
yarn ios
```

Команды:

```bash
yarn start     # Expo dev-сервер (QR-код для устройства)
yarn ios       # Expo + iOS-симулятор
yarn android   # Expo + Android-эмулятор
```

> IP машины в локальной сети: `ipconfig getifaddr en0` (macOS).  
> Не используйте `localhost` — симулятор не увидит.

---

## Переменные окружения (backend/.env)

| Переменная | Описание | Пример |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/text_quests_ai` |
| `AI_PROVIDER` | Провайдер ИИ | `groq` / `openai` / `mistral` |
| `GROQ_API_KEY` | Ключ Groq (бесплатно) | `gsk_...` |
| `OPENAI_API_KEY` | Ключ OpenAI | `sk-...` |
| `MISTRAL_API_KEY` | Ключ Mistral | `...` |
| `AI_MODEL` | Модель (опционально) | `llama-3.3-70b-versatile` |
| `OPENAI_MOCK` | Мок-режим без API | `true` / `false` |
| `DAILY_TOKEN_LIMIT` | Суточный бюджет токенов на всё приложение | `200000` |
| `DAILY_TOKEN_LIMIT_PER_DEVICE` | Суточный бюджет на одно устройство | `50000` |

## Переменные окружения (mobile)

Переменные с префиксом `EXPO_PUBLIC_` инлайнятся в бандл при сборке. Задаются в `mobile/eas.json` (для сборок) или `mobile/.env` (локально).

| Переменная | Описание |
|---|---|
| `EXPO_PUBLIC_API_URL` | URL задеплоенного backend (без неё берётся IP dev-сервера) |
| `EXPO_PUBLIC_SENTRY_DSN` | DSN проекта Sentry; пусто — crash-репорты выключены |

### Бесплатные провайдеры ИИ

| Провайдер | Регистрация | Лимит | Скорость |
|---|---|---|---|
| **Groq** | [console.groq.com](https://console.groq.com) | 14 400 req/день | ~0.5 сек |
| **Mistral** | [console.mistral.ai](https://console.mistral.ai) | 1 req/сек | ~2 сек |
| **OpenAI** | [platform.openai.com](https://platform.openai.com) | платно | ~2 сек |

---

## API

Все `/quest/*` эндпоинты требуют заголовок `x-device-id` — анонимный uuid устройства (клиент генерирует его сам при первом запуске). По нему изолируются данные и считаются персональные лимиты токенов.

| Метод | Эндпоинт | Описание |
|---|---|---|
| POST | `/quest/create` | Создать квест, получить первую сцену |
| POST | `/quest/step` | Следующий шаг; `stepNumber` в теле — дедуп даблтапа (повтор → 409) |
| GET | `/quest/history/:id` | Полный текст квеста (только своего устройства) |
| GET | `/quest/sessions` | Список квестов текущего устройства |
| GET | `/health` | Живость сервиса + доступность БД (для хостинга) |

Rate limit: 30 запросов/мин с одного IP (`@nestjs/throttler`).

---

## Деплой backend (Railway / Fly.io / Render)

В `backend/` есть готовый `Dockerfile` (multi-stage, миграции применяются при старте контейнера).

1. Создать проект на [Railway](https://railway.app) (или Fly.io/Render) и подключить репозиторий, root directory — `backend/`.
2. Добавить в проект PostgreSQL-плагин — он даст `DATABASE_URL`.
3. Задать переменные окружения: `DATABASE_URL`, `AI_PROVIDER`, ключ провайдера, `NODE_ENV=production`, лимиты токенов.
4. Health check хостинга указать на `GET /health`.
5. Полученный публичный URL прописать в `mobile/eas.json` → `EXPO_PUBLIC_API_URL`.

## Дистрибуция mobile (EAS Build)

```bash
cd mobile
yarn install                      # подтянуть новые зависимости (sentry, expo-crypto)
npm i -g eas-cli && eas login
eas init                          # запишет реальный projectId в app.json
# В eas.json заменить REPLACE-WITH-YOUR-BACKEND-URL и (опц.) вписать Sentry DSN.
# В app.json заменить organization/project в плагине @sentry/react-native/expo.

eas build --profile preview --platform ios       # → TestFlight (нужен Apple Developer, $99/год)
eas build --profile preview --platform android   # → .apk/.aab для internal testing
```

- iOS: `eas submit -p ios` зальёт сборку в TestFlight, тестеры добавляются по email.
- Android: internal testing в Google Play Console или раздача .apk напрямую.
- Sentry: crash-репорты работают только в EAS-сборках (dev build / TestFlight), в Expo Go нативная часть недоступна.

---

## Архитектура

```
Mobile (Expo)
  Zustand — локальный state
  TanStack Query — сетевые запросы
     │ REST
NestJS Backend
  QuestController → QuestService → GameEngineService
                                        │
                               PromptBuilderService
                                        │
                                  OpenAiService
                                        │
                          OpenAI / Groq / Mistral API
                                        │
                                   JSON response
     │
  Prisma ORM → PostgreSQL
```

### Почему GameState вместо полной истории

История на 300 шагов ≈ 30 000 токенов (~$0.03/запрос на gpt-4o-mini).  
GameState ≈ 500 токенов (~$0.0005/запрос).  
**Экономия ~60×** — модели передаётся только компактный JSON с персонажами, флагами, инвентарём и кратким резюме последних сцен.


## Local Ollama and CI

To use an existing local model without a cloud key, set `AI_PROVIDER=ollama`,
`OLLAMA_BASE_URL=http://127.0.0.1:11434` (or its internal Docker address),
and optionally `AI_MODEL=qwen3:4b-instruct`. No external AI fallback is used.
The API uses Ollama's native structured response format. `OLLAMA_TIMEOUT_MS`
defaults to 120000. For a slower local model, set
`EXPO_PUBLIC_API_TIMEOUT_MS=125000` in the Expo client and restart Expo.
`GET /health` verifies the API and PostgreSQL; create a test quest to verify the model.

The GitHub workflow tests the API and mobile app, builds the Docker image, and
checks Prisma migrations and health against disposable PostgreSQL. The home
deployment is pull-based: it checks for a successful CI run for the exact
`main` commit, then builds and swaps the local API container, with rollback
on a failed health check. Prisma changes pause automatic updates for a manual
backup and migration review. The workflow does not contact the home server or
require any provider secrets. PostgreSQL and Ollama stay private to Docker.
