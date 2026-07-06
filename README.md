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
└── mobile/                  # Expo React Native
```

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

### Бесплатные провайдеры ИИ

| Провайдер | Регистрация | Лимит | Скорость |
|---|---|---|---|
| **Groq** | [console.groq.com](https://console.groq.com) | 14 400 req/день | ~0.5 сек |
| **Mistral** | [console.mistral.ai](https://console.mistral.ai) | 1 req/сек | ~2 сек |
| **OpenAI** | [platform.openai.com](https://platform.openai.com) | платно | ~2 сек |

---

## API

| Метод | Эндпоинт | Описание |
|---|---|---|
| POST | `/quest/create` | Создать квест, получить первую сцену |
| POST | `/quest/step` | Следующий шаг (выбор игрока) |
| GET | `/quest/history/:id` | Полный текст завершённого квеста |
| GET | `/quest/sessions` | Список всех квестов |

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
