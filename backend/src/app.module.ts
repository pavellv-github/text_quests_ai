import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { OpenAiModule } from './openai/openai.module';
import { QuestModule } from './quest/quest.module';

/**
 * Корневой модуль приложения.
 *
 * Граф зависимостей:
 * AppModule
 * ├── ConfigModule   — глобальные переменные окружения (.env)
 * ├── PrismaModule   — глобальный клиент PostgreSQL (доступен везде без импорта)
 * ├── OpenAiModule   — клиент AI-провайдера (OpenAI SDK с кастомным baseURL)
 * │    └── TokenBudgetModule — суточный лимит токенов (защита от лишнего счёта)
 * └── QuestModule    — бизнес-логика квестов
 *      ├── QuestController  — HTTP-роуты
 *      ├── QuestService     — тонкий фасад
 *      └── GameEngineModule
 *           ├── GameEngineService  — оркестрация: БД + AI + промпты
 *           ├── OpenAiService      — запросы к модели
 *           └── PromptBuilderService — построение промптов
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    OpenAiModule,
    QuestModule,
  ],
})
export class AppModule {}
