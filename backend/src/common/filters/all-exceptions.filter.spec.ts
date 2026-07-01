import { ArgumentsHost, BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { TokenBudgetExceededException } from '../../token-budget/token-budget-exceeded.exception';

/**
 * Мок ArgumentsHost/Response/Request — фильтр общается с Express напрямую
 * (response.status().json()), поэтому проще всего подменить именно эти два метода
 * и посмотреть, что фильтр в них передал.
 */
function createMockHost() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const response = { status };
  const request = { method: 'POST', url: '/quest/create' };

  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  let loggerErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    filter = new AllExceptionsFilter();
    // Глушим Logger.error — иначе вывод тестов засоряется ожидаемыми 5xx-логами
    // (сами эти логи тестами не проверяются, важно только тело JSON-ответа клиенту).
    loggerErrorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    loggerErrorSpy.mockRestore();
  });

  it('обычный HttpException (NotFoundException) — код по статусу, без details', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new NotFoundException('Сессия не найдена'), host);

    expect(status).toHaveBeenCalledWith(404);
    const body = json.mock.calls[0][0];
    expect(body.code).toBe('NOT_FOUND');
    expect(body.message).toBe('Сессия не найдена');
    expect(body.details).toBeUndefined();
  });

  it('BadRequestException — статус 400, код BAD_REQUEST', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new BadRequestException('Квест уже завершён'), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json.mock.calls[0][0].code).toBe('BAD_REQUEST');
  });

  it('TokenBudgetExceededException — статус 429, свой код и details прокинуты клиенту', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new TokenBudgetExceededException(200_000, 200_000), host);

    expect(status).toHaveBeenCalledWith(429);
    const body = json.mock.calls[0][0];
    expect(body.code).toBe('DAILY_TOKEN_BUDGET_EXCEEDED');
    expect(body.details).toEqual({
      used: 200_000,
      limit: 200_000,
      resetAt: expect.any(String),
    });
  });

  it('ошибка провайдера "insufficient_quota" → AI_QUOTA_EXCEEDED (402), а не rate limit', () => {
    // Реалистичный текст ошибки OpenAI содержит одновременно "429" и "insufficient_quota" —
    // именно этот случай раньше ошибочно попадал в ветку AI_RATE_LIMIT.
    const providerError = new Error(
      '429 You exceeded your current quota, please check your plan and billing details. (insufficient_quota)',
    );
    const { host, status, json } = createMockHost();
    filter.catch(providerError, host);

    expect(status).toHaveBeenCalledWith(402);
    expect(json.mock.calls[0][0].code).toBe('AI_QUOTA_EXCEEDED');
  });

  it('обычный rate limit провайдера (без признаков квоты) → AI_RATE_LIMIT (429)', () => {
    const providerError = new Error('429 Too Many Requests: rate limit reached for requests');
    const { host, status, json } = createMockHost();
    filter.catch(providerError, host);

    expect(status).toHaveBeenCalledWith(429);
    expect(json.mock.calls[0][0].code).toBe('AI_RATE_LIMIT');
  });

  it('таймаут провайдера → AI_TIMEOUT (504)', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new Error('Request timeout after 30000ms'), host);

    expect(status).toHaveBeenCalledWith(504);
    expect(json.mock.calls[0][0].code).toBe('AI_TIMEOUT');
  });

  it('неизвестная Error → 500 INTERNAL_ERROR, сообщение не палит внутренние детали', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new Error('Cannot read property foo of undefined'), host);

    expect(status).toHaveBeenCalledWith(500);
    const body = json.mock.calls[0][0];
    expect(body.code).toBe('INTERNAL_ERROR');
    expect(body.message).toBe('Внутренняя ошибка сервера.');
  });

  it('не-Error исключение (например строка) → 500 UNKNOWN_ERROR', () => {
    const { host, status, json } = createMockHost();
    filter.catch('что-то совсем неожиданное', host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json.mock.calls[0][0].code).toBe('UNKNOWN_ERROR');
  });

  it('в ответе всегда есть path и timestamp', () => {
    const { host, json } = createMockHost();
    filter.catch(new NotFoundException(), host);

    const body = json.mock.calls[0][0];
    expect(body.path).toBe('/quest/create');
    expect(typeof body.timestamp).toBe('string');
  });
});
