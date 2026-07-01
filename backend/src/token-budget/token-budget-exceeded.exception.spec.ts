import { HttpStatus } from '@nestjs/common';
import { TokenBudgetExceededException } from './token-budget-exceeded.exception';

describe('TokenBudgetExceededException', () => {
  // Фиксируем "сейчас", чтобы детерминированно проверить resetAt (следующая полночь UTC)
  const FIXED_NOW = new Date('2026-07-01T15:30:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('возвращает статус 429 (TOO_MANY_REQUESTS)', () => {
    const exception = new TokenBudgetExceededException(150_000, 200_000);
    expect(exception.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
  });

  it('кладёт в тело ответа код, читаемое сообщение с числами и details', () => {
    const exception = new TokenBudgetExceededException(150_000, 200_000);
    const body = exception.getResponse() as {
      message: string;
      code: string;
      details: { used: number; limit: number; resetAt: string };
    };

    expect(body.code).toBe('DAILY_TOKEN_BUDGET_EXCEEDED');
    expect(body.message).toContain('150000');
    expect(body.message).toContain('200000');
    expect(body.details.used).toBe(150_000);
    expect(body.details.limit).toBe(200_000);
  });

  it('resetAt указывает на ближайшую полночь UTC после текущего момента', () => {
    const exception = new TokenBudgetExceededException(1, 1);
    const body = exception.getResponse() as { details: { resetAt: string } };

    // FIXED_NOW = 2026-07-01T15:30:00Z → сброс должен быть 2026-07-02T00:00:00Z
    expect(body.details.resetAt).toBe('2026-07-02T00:00:00.000Z');
  });
});
