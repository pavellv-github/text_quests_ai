import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { OpenAiModule } from './openai/openai.module';
import { QuestModule } from './quest/quest.module';
import { HealthController } from './health/health.controller';

/**
 * Корневой модуль приложения.
 *
 * Граф зависимостей:
 * AppModule
 * ├── ConfigModule    — глобальные переменные окружения (.env)
 * ├── ThrottlerModule — глобальный rate limit (защита открытого API от абьюза)
 * ├── PrismaModule    — глобальный клиент PostgreSQL (доступен везде без импорта)
 * ├── OpenAiModule    — клиент AI-провайдера (OpenAI SDK с кастомным baseURL)
 * │    └── TokenBudgetModule — суточные лимиты токенов: глобальный + per-device
 * ├── QuestModule     — бизнес-логика квестов
 * │    ├── QuestController  — HTTP-роуты
 * │    ├── QuestService     — тонкий фасад
 * │    └── GameEngineModule
 * │         ├── GameEngineService  — оркестрация: БД + AI + промпты
 * │         ├── OpenAiService      — запросы к модели
 * │         └── PromptBuilderService — построение промптов
 * └── HealthController — GET /health для хостинга/мониторинга
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Rate limit по IP: 30 запросов/мин на клиента.
    // Живому игроку хватает с запасом (шаг = чтение сцены + выбор),
    // а скрипту, долбящему дорогие AI-эндпоинты, — нет.
    // Требует trust proxy в main.ts, иначе за прокси хостинга все клиенты
    // выглядят одним IP и лимит становится общим на всех.
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 30 }] }),
    PrismaModule,
    OpenAiModule,
    QuestModule,
  ],
  controllers: [HealthController],
  providers: [
    // Глобальный guard — троттлинг применяется ко всем роутам без декораторов
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
