import { Injectable, NotFoundException, BadRequestException, BadGatewayException, ConflictException, InternalServerErrorException, Logger, HttpException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenAiService } from '../openai/openai.service';
import { PromptBuilderService } from '../prompt-builder/prompt-builder.service';
import { CreateQuestDto } from '../quest/dto/create-quest.dto';
import { GameState } from '../quest/interfaces/game-state.interface';
import { AiResponse } from '../quest/interfaces/ai-response.interface';

/**
 * Ошибки на которых имеет смысл делать retry.
 * Таймауты и ошибки парсинга JSON — временные сбои, второй запрос обычно проходит.
 * 429 (rate limit) и 401 (auth) — повторять бессмысленно, сразу бросаем клиенту.
 *
 * ВАЖНО: паттерны в нижнем регистре — isRetryable сравнивает их с уже
 * lowercased error.message. Раньше 'ETIMEDOUT'/'ECONNRESET' были в верхнем
 * регистре и из-за этого НИКОГДА не совпадали (case-sensitive .includes()
 * против строчной строки) — сетевые обрывы с этими кодами не ретраились.
 * Обнаружено юнит-тестом (game-engine.service.spec.ts), исправлено здесь.
 */
const RETRYABLE_PATTERNS = ['timeout', 'etimedout', 'econnreset', 'невалидный json', 'parse_error'];

/**
 * Проверяет, стоит ли повторить запрос к AI при данной ошибке.
 * Экспортирована (а не приватная деталь класса) — чтобы покрыть unit-тестом
 * саму логику классификации отдельно от оркестрации retry в GameEngineService.
 */
export function isRetryable(error: Error): boolean {
  if (error instanceof HttpException) {
    const response = error.getResponse();
    if (typeof response === 'object' && (response as { code?: string }).code === 'AI_PARSE_ERROR') return true;
  }
  const msg = error.message.toLowerCase();
  return RETRYABLE_PATTERNS.some((p) => msg.includes(p));
}

/**
 * GameEngineService — ядро игровой логики.
 *
 * Отвечает за:
 * 1. Создание новых игровых сессий
 * 2. Оркестрацию каждого шага: БД → PromptBuilder → AI → БД
 * 3. Атомарное сохранение результатов (Prisma transaction)
 * 4. Автоматический retry на временные AI-сбои
 *
 * Намеренно НЕ знает о HTTP — это зона QuestController/QuestService.
 */
/**
 * Максимум хранимых историй НА УСТРОЙСТВО. Старые сессии удаляются при создании
 * новой — защита от бесконтрольного роста таблиц QuestSession/QuestStep.
 * Лимит per-device (не глобальный!) — иначе новый квест одного тестера
 * удалял бы истории других.
 */
export const MAX_STORED_SESSIONS = 5;

@Injectable()
export class GameEngineService {
  private readonly logger = new Logger(GameEngineService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly openai: OpenAiService,
    private readonly promptBuilder: PromptBuilderService,
  ) {}

  /**
   * Вызывает AI с одним автоматическим retry на временные ошибки.
   *
   * Задержка 1.5 сек перед повтором — даём провайдеру время восстановиться
   * после таймаута или временного сбоя парсинга.
   *
   * @param system  системный промпт (правила нарратора)
   * @param user    пользовательский промпт (GameState + выбор)
   */
  private async callAi(system: string, user: string, deviceId: string, isFinal: boolean): Promise<AiResponse> {
    const generate = async () => {
      const response = await this.openai.chat(system, user, deviceId);
      if (response.finished !== isFinal || (isFinal ? response.choices.length !== 0 : response.choices.length !== 3)) {
        throw new BadGatewayException({ code: 'AI_PARSE_ERROR', message: 'AI вернул сцену с неправильным завершением. Попробуйте ещё раз.' });
      }
      return response;
    };
    try {
      return await generate();
    } catch (err) {
      if (isRetryable(err)) {
        this.logger.warn(`Временная ошибка AI, retry через 1.5 сек: ${err.message}`);
        await new Promise((r) => setTimeout(r, 1500));
        // Второй раз без retry — если снова сбой, пусть летит к клиенту
        return generate();
      }
      throw err;
    }
  }

  /**
   * Удаляет сессии УСТРОЙСТВА сверх лимита MAX_STORED_SESSIONS (самые старые по createdAt).
   * Шаги (QuestStep) удаляются каскадно — onDelete: Cascade в schema.prisma.
   */
  private async pruneOldSessions(deviceId: string): Promise<void> {
    // Берём id сессий устройства, начиная с (лимит+1)-й по свежести
    const stale = await this.prisma.questSession.findMany({
      select: { id: true },
      where: { deviceId },
      orderBy: { createdAt: 'desc' },
      skip: MAX_STORED_SESSIONS,
    });
    if (stale.length === 0) return;

    await this.prisma.questSession.deleteMany({
      where: { id: { in: stale.map((s) => s.id) } },
    });
    this.logger.log(`Удалено старых сессий устройства ${deviceId}: ${stale.length}`);
  }

  /**
   * Создаёт новую игровую сессию и генерирует первую сцену.
   *
   * Порядок операций:
   * 1. Выбираем реальный жанр (разрешаем 'Случайный')
   * 2. Строим промпты для первого шага
   * 3. Запрашиваем у AI название, стартовую сцену и три варианта
   * 4. Сохраняем сессию и первый шаг в БД
   * 5. Возвращаем данные клиенту
   *
   * @param dto      параметры квеста от пользователя
   * @param deviceId идентификатор устройства (изоляция данных + лимиты)
   * @throws если AI недоступен или вернул невалидный ответ
   */
  async createQuest(dto: CreateQuestDto, deviceId: string) {
    // Резолвим 'Случайный' в конкретный жанр на стороне сервера,
    // чтобы сохранить реальный жанр в БД (нужен для истории)
    const genres = [
      'Фэнтези', 'Ужасы', 'Детектив', 'Научная фантастика',
      'Приключения', 'Постапокалипсис', 'Спорт',
      'Историческое фэнтези', 'Мистика',
    ];
    const genre = dto.genre === 'Случайный'
      ? genres[Math.floor(Math.random() * genres.length)]
      : dto.genre;

    const systemPrompt = this.promptBuilder.buildSystemPrompt(genre, dto.difficulty, dto.totalSteps);
    const userPrompt   = this.promptBuilder.buildFirstStepPrompt(dto.heroName, genre, dto.difficulty, dto.totalSteps);

    const aiResponse = await this.callAi(systemPrompt, userPrompt, deviceId, false);

    // Сохраняем сессию и первый шаг атомарно — нельзя иметь сессию без шага 1
    const session = await this.prisma.questSession.create({
      data: {
        deviceId,
        heroName:    dto.heroName,
        genre,
        difficulty:  dto.difficulty,
        totalSteps:  dto.totalSteps,
        currentStep: 1,
        title:       aiResponse.title || 'Безымянная история',
        gameState:   { ...aiResponse.gameState, genre, difficulty: dto.difficulty, heroName: dto.heroName, title: aiResponse.title || 'Безымянная история', currentStep: 1, maxSteps: dto.totalSteps } as any,
        finished:    false,
        steps: {
          create: {
            stepNumber: 1,
            sceneText:  aiResponse.scene,
            // choiceMade null — заполнится при следующем шаге
          },
        },
      },
    });

    // Чистим старые истории сверх лимита — не блокируем ответ клиенту при сбое
    await this.pruneOldSessions(deviceId).catch((err) =>
      this.logger.warn(`Не удалось удалить старые сессии: ${err.message}`),
    );

    return {
      sessionId:   session.id,
      title:       session.title,
      scene:       aiResponse.scene,
      choices:     aiResponse.choices,
      currentStep: 1,
      totalSteps:  dto.totalSteps,
      finished:    false,
    };
  }

  /**
   * Обрабатывает выбор игрока и генерирует следующую сцену.
   *
   * Порядок операций:
   * 1. Загружаем сессию и проверяем её валидность
   * 2. Строим промпт из GameState (не из полной истории!)
   * 3. Запрашиваем у AI следующую сцену
   * 4. Атомарно: сохраняем выбор в текущем шаге + создаём новый шаг + обновляем сессию
   * 5. Возвращаем данные клиенту
   *
   * Транзакция гарантирует что БД не окажется в промежуточном состоянии
   * если один из трёх запросов упадёт.
   *
   * @param sessionId  ID активной сессии
   * @param choice     выбранный вариант (должен быть из списка choices предыдущего ответа)
   * @param deviceId   идентификатор устройства — сессия должна принадлежать ему
   * @param clientStep номер шага, на который отвечает клиент (дедуп даблтапа), опционален
   * @throws NotFoundException   если сессия не найдена или принадлежит другому устройству
   * @throws BadRequestException если квест уже завершён
   * @throws ConflictException   если шаг уже обработан (дубль запроса)
   */
  async nextStep(sessionId: string, choice: string, deviceId: string, clientStep?: number) {
    const session = await this.prisma.questSession.findUnique({ where: { id: sessionId } });

    // Чужая сессия = 404 (а не 403) — не раскрываем, что такой id существует.
    // session.deviceId === '' — legacy-сессии до введения deviceId, доступ разрешаем.
    if (!session || (session.deviceId && session.deviceId !== deviceId)) {
      throw new NotFoundException('Сессия не найдена');
    }
    if (session.finished) throw new BadRequestException('Квест уже завершён');

    // Быстрый дедуп ДО обращения к AI: клиент отвечает на шаг N,
    // а сервер уже на N+1 → это дубль (даблтап/повтор после успеха).
    // Не тратим деньги на генерацию, которую выбросим.
    if (clientStep !== undefined && clientStep !== session.currentStep) {
      throw new ConflictException({
        message: 'Этот шаг уже обработан. Обновите экран.',
        code: 'STEP_ALREADY_PROCESSED',
      });
    }

    // Передаём модели только последнюю сцену, уже показанную игроку.
    // Остальная история по-прежнему представлена компактным gameState.
    const currentScene = await this.prisma.questStep.findUnique({
      where: { sessionId_stepNumber: { sessionId, stepNumber: session.currentStep } },
      select: { sceneText: true },
    });
    if (!currentScene) {
      throw new InternalServerErrorException('Текущая сцена истории не найдена.');
    }

    const gameState: GameState = {
      ...(session.gameState as unknown as GameState),
      currentStep: session.currentStep,
      maxSteps: session.totalSteps,
    };
    const systemPrompt = this.promptBuilder.buildSystemPrompt(session.genre, session.difficulty, session.totalSteps);
    const userPrompt   = this.promptBuilder.buildNextStepPrompt(gameState, choice, currentScene.sceneText);

    const aiResponse = await this.callAi(systemPrompt, userPrompt, deviceId, gameState.currentStep + 1 === gameState.maxSteps);

    const nextStep = gameState.currentStep + 1;

    // Три операции в одной транзакции:
    // (1) фиксируем выбор в предыдущем шаге
    // (2) создаём новый шаг с текстом от AI
    // (3) обновляем состояние сессии
    try {
      await this.prisma.$transaction([
        this.prisma.questStep.updateMany({
          where: { sessionId, stepNumber: gameState.currentStep },
          data:  { choiceMade: choice },
        }),
        this.prisma.questStep.create({
          data: { sessionId, stepNumber: nextStep, sceneText: aiResponse.scene },
        }),
        this.prisma.questSession.update({
          where: { id: sessionId },
          data: {
            currentStep: nextStep,
            gameState:   { ...aiResponse.gameState, genre: session.genre, difficulty: session.difficulty, heroName: session.heroName, title: session.title, currentStep: nextStep, maxSteps: session.totalSteps } as any,
            finished:    aiResponse.finished,
          },
        }),
      ]);
    } catch (err) {
      // P2002 — нарушение unique(sessionId, stepNumber): два КОНКУРЕНТНЫХ запроса
      // прошли проверку выше одновременно, первый успел записать шаг.
      // Страховка на уровне БД — быстрая проверка выше не атомарна.
      if (err?.code === 'P2002') {
        throw new ConflictException({
          message: 'Этот шаг уже обработан. Обновите экран.',
          code: 'STEP_ALREADY_PROCESSED',
        });
      }
      throw err;
    }

    return {
      sessionId,
      title:       session.title,
      scene:       aiResponse.scene,
      choices:     aiResponse.choices,
      currentStep: nextStep,
      totalSteps:  session.totalSteps,
      finished:    aiResponse.finished,
    };
  }

  /**
   * Возвращает полный текст прохождения для экрана «Читать историю».
   *
   * @param sessionId ID завершённой (или активной) сессии
   * @param deviceId  идентификатор устройства — сессия должна принадлежать ему
   * @throws NotFoundException если квест не найден или принадлежит другому устройству
   */
  async getHistory(sessionId: string, deviceId: string) {
    const session = await this.prisma.questSession.findUnique({
      where:   { id: sessionId },
      include: { steps: { orderBy: { stepNumber: 'asc' } } },
    });

    // Чужая сессия = 404, legacy ('' в deviceId) — разрешаем (см. nextStep)
    if (!session || (session.deviceId && session.deviceId !== deviceId)) {
      throw new NotFoundException('Квест не найден');
    }

    return {
      sessionId:   session.id,
      title:       session.title,
      genre:       session.genre,
      difficulty:  session.difficulty,
      heroName:    session.heroName,
      totalSteps:  session.totalSteps,
      finished:    session.finished,
      createdAt:   session.createdAt,
      steps: session.steps.map((s) => ({
        stepNumber: s.stepNumber,
        sceneText:  s.sceneText,
        choiceMade: s.choiceMade,
      })),
    };
  }
}
