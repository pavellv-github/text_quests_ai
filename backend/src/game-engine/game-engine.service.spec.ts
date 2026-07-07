import { GameEngineService, isRetryable } from './game-engine.service';
import { PrismaService } from '../prisma/prisma.service';
import { OpenAiService } from '../openai/openai.service';
import { PromptBuilderService } from '../prompt-builder/prompt-builder.service';
import { AiResponse } from '../quest/interfaces/ai-response.interface';

describe('isRetryable', () => {
  it.each([
    ['Request timeout after 30000ms', true],
    ['Агент вернул невалидный JSON. Попробуйте ещё раз.', true],
    ['parse_error: unexpected token', true],
  ])('"%s" → %s', (message, expected) => {
    expect(isRetryable(new Error(message))).toBe(expected);
  });

  it('429 rate limit НЕ входит в список retryable (обрабатывается отдельно в AllExceptionsFilter)', () => {
    expect(isRetryable(new Error('429 Too Many Requests'))).toBe(false);
  });

  /**
   * Регрессионный тест на баг с регистром: RETRYABLE_PATTERNS раньше содержал
   * 'ETIMEDOUT'/'ECONNRESET' в верхнем регистре, а сравнивались они с уже
   * lowercased error.message — из-за чего никогда не совпадали, и сетевые
   * обрывы с этими кодами не ретраились. Паттерны переведены в нижний регистр
   * (см. game-engine.service.ts) — теперь такие ошибки корректно ретраятся.
   */
  it('ETIMEDOUT/ECONNRESET распознаются как retryable независимо от регистра в сообщении', () => {
    expect(isRetryable(new Error('connect ETIMEDOUT 127.0.0.1:443'))).toBe(true);
    expect(isRetryable(new Error('socket hang up ECONNRESET'))).toBe(true);
  });
});

describe('GameEngineService — retry на временные ошибки AI', () => {
  function buildService(chatMock: jest.Mock) {
    const prisma = {
      questSession: { create: jest.fn() },
    } as unknown as PrismaService;

    const openai = { chat: chatMock } as unknown as OpenAiService;

    const promptBuilder = {
      buildSystemPrompt: jest.fn().mockReturnValue('system-prompt'),
      buildFirstStepPrompt: jest.fn().mockReturnValue('user-prompt'),
    } as unknown as PromptBuilderService;

    return { service: new GameEngineService(prisma, openai, promptBuilder), prisma };
  }

  const validAiResponse: AiResponse = {
    title: 'Тестовый квест',
    scene: 'Ты стоишь на распутье.',
    choices: ['Налево', 'Направо'],
    finished: false,
    gameState: { currentStep: 1 } as any,
  };

  const dto = { heroName: 'Герой', genre: 'Фэнтези', difficulty: 'Средняя', totalSteps: 20 };
  // deviceId обязателен с введением изоляции по устройствам (бета-тест)
  const deviceId = 'test-device-0001';

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('повторяет запрос один раз при retryable-ошибке и возвращает успешный результат', async () => {
    const chat = jest
      .fn()
      .mockRejectedValueOnce(new Error('Request timeout after 30000ms'))
      .mockResolvedValueOnce(validAiResponse);

    const { service, prisma } = buildService(chat);
    (prisma.questSession.create as jest.Mock).mockResolvedValue({
      id: 'session-1',
      title: validAiResponse.title,
    });

    const resultPromise = service.createQuest(dto as any, deviceId);

    // callAi ждёт 1.5с перед повтором — прокручиваем таймер вручную, не тратя реальное время теста
    await jest.advanceTimersByTimeAsync(1500);

    const result = await resultPromise;

    expect(chat).toHaveBeenCalledTimes(2);
    expect(result.scene).toBe(validAiResponse.scene);
  });

  it('НЕ повторяет запрос при non-retryable ошибке (например rate limit) — сразу пробрасывает её', async () => {
    const chat = jest.fn().mockRejectedValueOnce(new Error('429 Too Many Requests'));
    const { service } = buildService(chat);

    await expect(service.createQuest(dto as any, deviceId)).rejects.toThrow('429 Too Many Requests');
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('если и повтор не удался — ошибка второго вызова пробрасывается клиенту', async () => {
    const chat = jest
      .fn()
      .mockRejectedValueOnce(new Error('timeout на первой попытке'))
      .mockRejectedValueOnce(new Error('timeout на второй попытке'));

    const { service } = buildService(chat);

    const resultPromise = service.createQuest(dto as any, deviceId);
    // Подавляем unhandledRejection до того как реально дождёмся результата ниже
    resultPromise.catch(() => {});

    await jest.advanceTimersByTimeAsync(1500);

    await expect(resultPromise).rejects.toThrow('timeout на второй попытке');
    expect(chat).toHaveBeenCalledTimes(2);
  });
});
