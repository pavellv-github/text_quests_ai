import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { OpenAiService } from './openai.service';
import { TokenBudgetService } from '../token-budget/token-budget.service';
import { isRetryable } from '../game-engine/game-engine.service';

/**
 * Мокаем весь SDK openai — юнит-тесты не должны стучаться в реальный API.
 * Конструктор `new OpenAI(...)` подменяется на jest.fn(); в beforeEach задаём
 * реализацию, возвращающую объект нужной формы (`chat.completions.create`).
 *
 * ВАЖНО: esModuleInterop выключен, поэтому `import OpenAI from 'openai'`
 * компилируется в `require('openai').default` — мок обязан отдавать
 * конструктор именно в поле `default`, иначе OpenAI === undefined.
 */
jest.mock('openai', () => ({ __esModule: true, default: jest.fn() }));

function createConfigMock(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    AI_PROVIDER: 'groq',
    GROQ_API_KEY: 'test-key',
    ...overrides,
  };
  return {
    get: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

function createTokenBudgetMock() {
  return {
    assertBudgetAvailable: jest.fn().mockResolvedValue(undefined),
    recordUsage: jest.fn().mockResolvedValue(undefined),
  } as unknown as TokenBudgetService;
}

const validState = {
  genre: 'Фэнтези', difficulty: 'Средняя', heroName: 'Герой', currentStep: 1, maxSteps: 20,
  title: 'История', worldDescription: 'Мир', globalGoal: 'Цель', recentSummary: 'Начало',
  characters: [], keyEvents: [], activeFlags: {}, inventory: [],
};

describe('OpenAiService', () => {
  const mockCreate = jest.fn();

  beforeEach(() => {
    mockCreate.mockReset();
    (OpenAI as unknown as jest.Mock).mockImplementation(() => ({
      chat: { completions: { create: mockCreate } },
    }));
  });

  function buildService(tokenBudget = createTokenBudgetMock()) {
    return { service: new OpenAiService(createConfigMock(), tokenBudget), tokenBudget };
  }

  const validResponse = {
    title: 'Название',
    scene: 'Сцена',
    choices: ['A', 'B', 'C'],
    finished: false,
    gameState: validState,
  };

  it('бросает ошибку в конструкторе, если не задан API-ключ провайдера', () => {
    expect(() => new OpenAiService(createConfigMock({ GROQ_API_KEY: '' }), createTokenBudgetMock()))
      .toThrow(/Не задан ключ/);
  });

  it('проверяет суточный бюджет ДО обращения к провайдеру и не делает запрос, если он исчерпан', async () => {
    const tokenBudget = createTokenBudgetMock();
    (tokenBudget.assertBudgetAvailable as jest.Mock).mockRejectedValue(new Error('лимит исчерпан'));
    const { service } = buildService(tokenBudget);

    await expect(service.chat('sys', 'user')).rejects.toThrow('лимит исчерпан');
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('парсит валидный JSON-ответ и учитывает потраченные токены', async () => {
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: JSON.stringify(validResponse) } }],
      usage: { total_tokens: 321 },
    });
    const { service, tokenBudget } = buildService();

    const result = await service.chat('sys', 'user', 'test-device-0001');

    expect(result.scene).toBe('Сцена');
    expect(result.choices).toEqual(['A', 'B', 'C']);
    // Второй аргумент — deviceId: расход пишется и в персональный счётчик устройства
    expect(tokenBudget.recordUsage).toHaveBeenCalledWith(321, 'test-device-0001');
  });

  it('достаёт JSON из ответа, обёрнутого в markdown-блок ```json ... ```', async () => {
    const wrapped = '```json\n' + JSON.stringify(validResponse) + '\n```';
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: wrapped } }],
      usage: { total_tokens: 100 },
    });
    const { service } = buildService();

    const result = await service.chat('sys', 'user');
    expect(result.scene).toBe('Сцена');
  });

  it('бросает ошибку, если модель вернула невалидный JSON', async () => {
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: 'это не json вообще' } }],
      usage: { total_tokens: 10 },
    });
    const { service } = buildService();

    await expect(service.chat('sys', 'user')).rejects.toThrow('невалидный JSON');
  });

  it('бросает ошибку, если агент вернул пустой ответ', async () => {
    mockCreate.mockResolvedValue({ choices: [{ message: { content: '' } }] });
    const { service } = buildService();

    await expect(service.chat('sys', 'user')).rejects.toThrow('Агент вернул пустой ответ');
  });

  it('бросает ошибку, если в ответе отсутствует поле scene', async () => {
    const { scene: _scene, ...withoutScene } = validResponse;
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: JSON.stringify(withoutScene) } }],
      usage: { total_tokens: 5 },
    });
    const { service } = buildService();

    await expect(service.chat('sys', 'user')).rejects.toThrow('не вернул поле scene');
  });

  it('отклоняет ответ без finished, вместо преждевременного завершения истории', async () => {
    const { finished: _finished, ...rest } = validResponse;
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: JSON.stringify({ ...rest, choices: [] }) } }],
      usage: { total_tokens: 5 },
    });
    const { service } = buildService();

    await expect(service.chat('sys', 'user')).rejects.toThrow('некорректные варианты выбора');
  });

  it.each([
    { ...validResponse, scene: '   ' },
    { ...validResponse, choices: ['A', '', 'C'] },
    { ...validResponse, choices: ['A', 'B', 1] },
    { ...validResponse, gameState: null },
    { ...validResponse, finished: true },
  ])('отклоняет поврежденную структуру ответа', async (response) => {
    mockCreate.mockResolvedValue({ choices: [{ message: { content: JSON.stringify(response) } }] });
    const { service } = buildService();
    await expect(service.chat('sys', 'user')).rejects.toThrow();
  });

  it('отклоняет повторяющиеся варианты без учёта регистра и пробелов с кодом для одного повтора', async () => {
    mockCreate.mockResolvedValue({ choices: [{ message: { content: JSON.stringify({
      ...validResponse, choices: ['Открыть дверь', '  открыть   дверь ', 'Уйти'],
    }) } }] });
    const { service } = buildService();
    let failure: Error | undefined;
    try { await service.chat('sys', 'user'); } catch (error) { failure = error as Error; }
    expect(failure).toBeDefined();
    expect(failure!.message).toContain('повторяющиеся варианты');
    expect(isRetryable(failure!)).toBe(true);
  });

  it('не записывает расход токенов, если запрос к провайдеру упал', async () => {
    mockCreate.mockRejectedValue(new Error('Сетевой сбой'));
    const { service, tokenBudget } = buildService();

    await expect(service.chat('sys', 'user')).rejects.toThrow('Сетевой сбой');
    expect(tokenBudget.recordUsage).not.toHaveBeenCalled();
  });
});

describe('Ollama provider', () => {
  afterEach(() => jest.restoreAllMocks());

  it('uses the native structured endpoint without a cloud key and records token usage', async () => {
    const state = { scene: 'Сцена', choices: ['Следовать', 'Ждать', 'Уйти'], finished: false, gameState: validState };
    const call = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      message: { content: JSON.stringify(state) }, prompt_eval_count: 21, eval_count: 13,
    })));
    const budget = createTokenBudgetMock();
    const service = new OpenAiService(createConfigMock({
      AI_PROVIDER: 'ollama', OLLAMA_BASE_URL: 'http://ollama:11434', GROQ_API_KEY: '',
    }), budget);
    await expect(service.chat('sys', 'user', 'test-device')).resolves.toEqual(state);
    const [url, req] = call.mock.calls[0];
    expect(url).toBe('http://ollama:11434/api/chat');
    expect(JSON.parse(req!.body as string)).toMatchObject({
      model: 'qwen3:4b-instruct', stream: false, think: false,
      format: { required: ['scene', 'choices', 'gameState', 'finished'] },
    });
    expect(req!.headers).not.toHaveProperty('Authorization');
    expect(budget.recordUsage).toHaveBeenCalledWith(34, 'test-device');
  });

  it('does not contact Ollama when the daily budget is exhausted', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    const budget = createTokenBudgetMock();
    (budget.assertBudgetAvailable as jest.Mock).mockRejectedValue(new Error('quota'));
    const service = new OpenAiService(createConfigMock({ AI_PROVIDER: 'ollama' }), budget);
    await expect(service.chat('sys', 'user')).rejects.toThrow('quota');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reports an Ollama failure without falling back to an external provider', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 503 }));
    const budget = createTokenBudgetMock();
    const service = new OpenAiService(createConfigMock({ AI_PROVIDER: 'ollama' }), budget);
    await expect(service.chat('sys', 'user')).rejects.toThrow('HTTP 503');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(budget.recordUsage).not.toHaveBeenCalled();
  });
});
