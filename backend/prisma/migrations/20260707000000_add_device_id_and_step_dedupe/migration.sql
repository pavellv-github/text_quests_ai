-- Идентификация устройства + защита от даблтапа + per-device токен-бюджет.
-- Написана вручную (без prisma migrate dev), применяется через `yarn migrate:deploy`.

-- 1. deviceId в сессиях: '' для старых строк (legacy, созданы до этой миграции)
ALTER TABLE "QuestSession" ADD COLUMN "deviceId" TEXT NOT NULL DEFAULT '';

CREATE INDEX "QuestSession_deviceId_idx" ON "QuestSession"("deviceId");

-- 2. Дедуп шагов: обычный индекс -> UNIQUE.
-- ВАЖНО: если в dev-БД уже есть дубли (sessionId, stepNumber) — миграция упадёт.
-- Тогда проще пересоздать dev-БД: yarn db:down && docker volume rm <volume> && yarn dev
DROP INDEX "QuestStep_sessionId_stepNumber_idx";

CREATE UNIQUE INDEX "QuestStep_sessionId_stepNumber_key" ON "QuestStep"("sessionId", "stepNumber");

-- 3. Суточный расход токенов по устройству
CREATE TABLE "DeviceTokenUsage" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "tokensUsed" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeviceTokenUsage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DeviceTokenUsage_date_deviceId_key" ON "DeviceTokenUsage"("date", "deviceId");
