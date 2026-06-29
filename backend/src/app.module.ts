import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { OpenAiModule } from './openai/openai.module';
import { QuestModule } from './quest/quest.module';

@Module({
  imports: [
    // Загружаем .env глобально
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    OpenAiModule,
    QuestModule,
  ],
})
export class AppModule {}
