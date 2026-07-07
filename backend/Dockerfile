# Dockerfile для деплоя backend (Railway / Fly.io / Render).
# Multi-stage: собираем с dev-зависимостями, в рантайм берём только нужное —
# итоговый образ меньше и без исходников.

# ── Стадия 1: сборка ────────────────────────────────────────────────────────
FROM node:20-alpine AS build
WORKDIR /app

# Сначала только манифесты — слой с зависимостями кешируется,
# пока package.json/yarn.lock не меняются
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

# Prisma Client генерируется из схемы ДО копирования исходников —
# тоже кешируемый слой
COPY prisma ./prisma
RUN yarn prisma:generate

COPY . .
RUN yarn build

# ── Стадия 2: рантайм ───────────────────────────────────────────────────────
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

# Прод-зависимости отдельно — без dev-пакетов (nest cli, jest, eslint)
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --production

# Сгенерированный Prisma Client лежит в node_modules — переносим из build-стадии
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/dist ./dist
COPY prisma ./prisma

EXPOSE 3000

# migrate deploy перед стартом — схема БД всегда соответствует коду.
# prisma CLI намеренно в dependencies (не dev) — доступен в прод-образе.
CMD ["yarn", "start:prod"]
