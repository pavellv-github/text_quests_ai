import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenAiService } from '../openai/openai.service';
import { PromptBuilderService } from '../prompt-builder/prompt-builder.service';
import { CreateQuestDto } from '../quest/dto/create-quest.dto';
import { GameState } from '../quest/interfaces/game-state.interface';

/**
 * GameEngine — ядро приложения.
 * Оркестрирует взаимодействие между БД, PromptBuilder и OpenAI.
 */
@Injectable()
export class GameEngineService {
  constructor(
    private prisma: PrismaService,
    private openai: OpenAiService,
    private promptBuilder: PromptBuilderService,
  ) {}

  /**
   * Создаёт новую сессию и генерирует первую сцену.
   */
  async createQuest(dto: CreateQuestDto) {
    // Определяем жанр (если «Случайный» — берём случайный из списка)
    const genres = [
      'Фэнтези', 'Ужасы', 'Детектив', 'Научная фантастика',
      'Приключения', 'Постапокалипсис', 'Спорт',
      'Историческое фэнтези', 'Мистика',
    ];
    const genre = dto.genre === 'Случайный'
      ? genres[Math.floor(Math.random() * genres.length)]
      : dto.genre;

    // Строим промпты для первого шага
    const systemPrompt = this.promptBuilder.buildSystemPrompt(
      genre, dto.difficulty, dto.totalSteps,
    );
    const userPrompt = this.promptBuilder.buildFirstStepPrompt(
      dto.heroName, genre, dto.difficulty, dto.totalSteps,
    );

    // Запрашиваем первую сцену у OpenAI
    const aiResponse = await this.openai.chat(systemPrompt, userPrompt);

    // Создаём сессию в БД
    const session = await this.prisma.questSession.create({
      data: {
        heroName: dto.heroName,
        genre,
        difficulty: dto.difficulty,
        totalSteps: dto.totalSteps,
        currentStep: 1,
        title: aiResponse.title || 'Безымянная история',
        gameState: aiResponse.gameState as any,
        finished: false,
        steps: {
          create: {
            stepNumber: 1,
            sceneText: aiResponse.scene,
            // choiceMade будет заполнен при следующем шаге
          },
        },
      },
    });

    return {
      sessionId: session.id,
      title: session.title,
      scene: aiResponse.scene,
      choices: aiResponse.choices,
      currentStep: 1,
      totalSteps: dto.totalSteps,
      finished: false,
    };
  }

  /**
   * Обрабатывает выбор игрока и генерирует следующую сцену.
   */
  async nextStep(sessionId: string, choice: string) {
    // Загружаем сессию из БД
    const session = await this.prisma.questSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) throw new NotFoundException('Сессия не найдена');
    if (session.finished) throw new Error('Квест уже завершён');

    const gameState = session.gameState as unknown as GameState;

    // Строим промпты для следующего шага
    const systemPrompt = this.promptBuilder.buildSystemPrompt(
      session.genre, session.difficulty, session.totalSteps,
    );
    const userPrompt = this.promptBuilder.buildNextStepPrompt(gameState, choice);

    // Запрашиваем следующую сцену
    const aiResponse = await this.openai.chat(systemPrompt, userPrompt);

    const nextStep = gameState.currentStep + 1;

    // Обновляем сессию: сохраняем выбор в текущем шаге, создаём новый шаг
    await this.prisma.$transaction([
      // Сохраняем выбор в предыдущем шаге
      this.prisma.questStep.updateMany({
        where: { sessionId, stepNumber: gameState.currentStep },
        data: { choiceMade: choice },
      }),
      // Создаём новый шаг
      this.prisma.questStep.create({
        data: {
          sessionId,
          stepNumber: nextStep,
          sceneText: aiResponse.scene,
        },
      }),
      // Обновляем состояние сессии
      this.prisma.questSession.update({
        where: { id: sessionId },
        data: {
          currentStep: nextStep,
          gameState: aiResponse.gameState as any,
          finished: aiResponse.finished,
        },
      }),
    ]);

    return {
      sessionId,
      title: session.title,
      scene: aiResponse.scene,
      choices: aiResponse.choices,
      currentStep: nextStep,
      totalSteps: session.totalSteps,
      finished: aiResponse.finished,
    };
  }

  /**
   * Возвращает полный текст завершённого квеста для экрана «История».
   */
  async getHistory(sessionId: string) {
    const session = await this.prisma.questSession.findUnique({
      where: { id: sessionId },
      include: {
        steps: { orderBy: { stepNumber: 'asc' } },
      },
    });

    if (!session) throw new NotFoundException('Квест не найден');

    return {
      sessionId: session.id,
      title: session.title,
      genre: session.genre,
      difficulty: session.difficulty,
      heroName: session.heroName,
      totalSteps: session.totalSteps,
      finished: session.finished,
      createdAt: session.createdAt,
      steps: session.steps.map((step) => ({
        stepNumber: step.stepNumber,
        sceneText: step.sceneText,
        choiceMade: step.choiceMade,
      })),
    };
  }
}
