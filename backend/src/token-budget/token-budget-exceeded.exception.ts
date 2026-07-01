import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Бросается, когда суточный лимит токенов на AI (DAILY_TOKEN_LIMIT) исчерпан.
 *
 * Отличие от ошибки провайдера "закончилась квота": это НАШ собственный
 * защитный лимит трат, а не реальная нехватка денег/токенов у провайдера.
 * Статус 429 — клиент может повторить попытку позже (завтра, после сброса счётчика).
 */
export class TokenBudgetExceededException extends HttpException {
  constructor(used: number, limit: number) {
    const resetAt = nextUtcMidnight();
    super(
      {
        message: `Суточный лимит токенов исчерпан (${used}/${limit}). Попробуйте завтра или увеличьте DAILY_TOKEN_LIMIT в .env.`,
        code: 'DAILY_TOKEN_BUDGET_EXCEEDED',
        // details прокидываются клиенту (см. AllExceptionsFilter) — экран лимита
        // строит по resetAt обратный отсчёт до сброса счётчика.
        details: { used, limit, resetAt: resetAt.toISOString() },
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

/** Начало следующих суток по UTC — момент, когда счётчик TokenUsage обнулится (новый ключ даты). */
function nextUtcMidnight(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0));
}
