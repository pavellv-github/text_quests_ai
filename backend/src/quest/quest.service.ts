import { Injectable } from '@nestjs/common';
import { GameEngineService } from '../game-engine/game-engine.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateQuestDto } from './dto/create-quest.dto';
import { QuestStepDto } from './dto/quest-step.dto';

/**
 * QuestService — тонкий слой между контроллером и GameEngine.
 * Здесь можно добавить авторизацию, rate limiting, аналитику.
 */
@Injectable()
export class QuestService {
  constructor(
    private gameEngine: GameEngineService,
    private prisma: PrismaService,
  ) {}

  create(dto: CreateQuestDto) {
    return this.gameEngine.createQuest(dto);
  }

  step(dto: QuestStepDto) {
    return this.gameEngine.nextStep(dto.sessionId, dto.choice);
  }

  getHistory(sessionId: string) {
    return this.gameEngine.getHistory(sessionId);
  }

  /**
   * Список всех завершённых квестов (для экрана «История»).
   */
  async getSessions() {
    return this.prisma.questSession.findMany({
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
