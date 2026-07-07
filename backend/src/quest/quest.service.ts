import { Injectable } from '@nestjs/common';
import { GameEngineService } from '../game-engine/game-engine.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateQuestDto } from './dto/create-quest.dto';
import { QuestStepDto } from './dto/quest-step.dto';

/**
 * QuestService — тонкий слой между контроллером и GameEngine.
 * Здесь можно добавить авторизацию, аналитику.
 */
@Injectable()
export class QuestService {
  constructor(
    private gameEngine: GameEngineService,
    private prisma: PrismaService,
  ) {}

  create(dto: CreateQuestDto, deviceId: string) {
    return this.gameEngine.createQuest(dto, deviceId);
  }

  step(dto: QuestStepDto, deviceId: string) {
    return this.gameEngine.nextStep(dto.sessionId, dto.choice, deviceId, dto.stepNumber);
  }

  getHistory(sessionId: string, deviceId: string) {
    return this.gameEngine.getHistory(sessionId, deviceId);
  }

  /**
   * Список квестов текущего устройства (для экрана «История»).
   * Фильтр по deviceId — тестеры не видят чужие истории.
   */
  async getSessions(deviceId: string) {
    return this.prisma.questSession.findMany({
      where: { deviceId },
      select: {
        id: true,
        title: true,
        genre: true,
        difficulty: true,
        heroName: true,
        totalSteps: true,
        currentStep: true,
        finished: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
