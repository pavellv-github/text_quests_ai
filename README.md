# AI Quest

Мобильная игра с текстовыми квестами, генерируемыми ИИ.

## Структура проекта

```
text_quests_ai/
├── backend/      # NestJS API сервер
└── mobile/       # Expo React Native приложение
```

---

## Backend (NestJS)

### Требования
- Node.js 18+
- PostgreSQL 14+

### Запуск

```bash
cd backend

# 1. Установить зависимости
npm install

# 2. Создать .env из шаблона и заполнить
cp .env.example .env

# 3. Сгенерировать Prisma Client
npm run prisma:generate

# 4. Применить миграции к БД
npm run prisma:migrate

# 5. Запустить в режиме разработки
npm run start:dev
```

Swagger UI: http://localhost:3000/api/docs

### Переменные окружения (.env)

| Переменная | Описание |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `OPENAI_API_KEY` | Ключ OpenAI API |
| `OPENAI_MODEL` | Модель (по умолчанию `gpt-4o-mini`) |
| `PORT` | Порт сервера (по умолчанию `3000`) |

### API эндпоинты

| Метод | URL | Описание |
|---|---|---|
| POST | `/quest/create` | Создать квест, получить первую сцену |
| POST | `/quest/step` | Следующий шаг (выбор игрока) |
| GET | `/quest/history/:id` | Полный текст завершённого квеста |
| GET | `/quest/sessions` | Список всех квестов |

---

## Mobile (Expo)

### Требования
- Node.js 18+
- Expo CLI: `npm install -g expo-cli`
- Xcode (для iOS симулятора) или физическое устройство с Expo Go

### Запуск

```bash
cd mobile

# 1. Установить зависимости
npm install

# 2. Указать URL backend в constants/index.ts
# API_BASE_URL = 'http://YOUR_LOCAL_IP:3000'
# (не localhost — симулятор/устройство не увидит)
# Ваш IP: ifconfig | grep "inet " (macOS)

# 3. Запустить
npm start

# Или сразу на симулятор iOS:
npm run ios
```

### Экраны

| Экран | Файл | Описание |
|---|---|---|
| Splash | `app/index.tsx` | Логотип, 2 сек, редирект |
| Онбординг | `app/onboarding.tsx` | Ввод имени (только первый раз) |
| Настройка квеста | `app/quest-setup.tsx` | Жанр, сложность, размер |
| Игра | `app/game.tsx` | Сцена + три кнопки выбора |
| Завершение | `app/completion.tsx` | Итог + кнопки |
| История | `app/history/index.tsx` | Список квестов |
| Чтение квеста | `app/history/[id].tsx` | Полный текст прохождения |

---

## Архитектура

```
Пользователь
     │
React Native (Expo)  ←── Zustand (state) + TanStack Query (network)
     │ REST API
NestJS Backend
     ├── QuestController   (маршруты)
     ├── QuestService      (тонкий слой)
     ├── GameEngineService (оркестрация)
     ├── PromptBuilderService (формирование промптов)
     └── OpenAiService     (запросы к OpenAI)
           │
     OpenAI API (JSON mode)
```

### Почему передаём GameState, а не всю историю

История на 300 шагов ≈ 30 000 токенов (~$0.03/запрос на gpt-4o-mini).  
GameState ≈ 500 токенов (~$0.0005/запрос).  
Экономия: **~60x**.

---

## Стек

| Слой | Технология |
|---|---|
| Mobile | React Native + Expo + TypeScript |
| State | Zustand |
| Network | TanStack Query + Axios |
| Storage | MMKV |
| Backend | NestJS + TypeScript |
| БД | PostgreSQL + Prisma ORM |
| AI | OpenAI API (gpt-4o-mini) |
