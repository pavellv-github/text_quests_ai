import { ApiError, ApiErrorDetails } from './api';

/**
 * Тесты покрывают только класс ApiError (чистая логика, без сети и без RN).
 * Сам axios-интерцептор (api.interceptors.response.use) не экспортирован из
 * модуля отдельно, поэтому не тестируется напрямую — тестируем то, что он
 * производит: инстансы ApiError с конкретными code/status/details.
 */
describe('ApiError', () => {
  it('сохраняет message, code, status и details из конструктора', () => {
    const details: ApiErrorDetails = { used: 100, limit: 200, resetAt: '2026-07-02T00:00:00.000Z' };
    const error = new ApiError('Текст ошибки', 'SOME_CODE', 418, details);

    expect(error.message).toBe('Текст ошибки');
    expect(error.code).toBe('SOME_CODE');
    expect(error.status).toBe(418);
    expect(error.details).toEqual(details);
    expect(error.name).toBe('ApiError');
    expect(error).toBeInstanceOf(Error);
  });

  describe('isRateLimit', () => {
    it('true при статусе 429', () => {
      expect(new ApiError('msg', 'ANYTHING', 429).isRateLimit).toBe(true);
    });
    it('true при коде AI_RATE_LIMIT независимо от статуса', () => {
      expect(new ApiError('msg', 'AI_RATE_LIMIT', 200).isRateLimit).toBe(true);
    });
    it('false в остальных случаях', () => {
      expect(new ApiError('msg', 'OTHER', 400).isRateLimit).toBe(false);
    });
  });

  describe('isNetworkError', () => {
    it('true при статусе 0 (нет ответа от сервера)', () => {
      expect(new ApiError('msg', 'NETWORK_ERROR', 0).isNetworkError).toBe(true);
    });
    it('false при обычном статусе с другим кодом', () => {
      expect(new ApiError('msg', 'SERVER_ERROR', 500).isNetworkError).toBe(false);
    });
  });

  describe('isTimeout', () => {
    it('true при статусе 504 или коде AI_TIMEOUT', () => {
      expect(new ApiError('msg', 'X', 504).isTimeout).toBe(true);
      expect(new ApiError('msg', 'AI_TIMEOUT', 200).isTimeout).toBe(true);
    });
  });

  describe('isAuthError', () => {
    it('true только при одновременном статусе 502 И коде AI_AUTH_ERROR', () => {
      expect(new ApiError('msg', 'AI_AUTH_ERROR', 502).isAuthError).toBe(true);
    });
    it('false, если совпадает только статус или только код', () => {
      expect(new ApiError('msg', 'OTHER_CODE', 502).isAuthError).toBe(false);
      expect(new ApiError('msg', 'AI_AUTH_ERROR', 500).isAuthError).toBe(false);
    });
  });

  describe('isRetryable', () => {
    it('true для сетевых ошибок, таймаутов и AI_PARSE_ERROR', () => {
      expect(new ApiError('msg', 'NETWORK_ERROR', 0).isRetryable).toBe(true);
      expect(new ApiError('msg', 'AI_TIMEOUT', 504).isRetryable).toBe(true);
      expect(new ApiError('msg', 'AI_PARSE_ERROR', 502).isRetryable).toBe(true);
    });
    it('false для rate limit и других ошибок — повтор не поможет', () => {
      expect(new ApiError('msg', 'AI_RATE_LIMIT', 429).isRetryable).toBe(false);
      expect(new ApiError('msg', 'AI_AUTH_ERROR', 502).isRetryable).toBe(false);
    });
  });

  describe('лимиты токенов (isDailyBudgetExceeded / isQuotaExceeded / isTokenLimitReached)', () => {
    it('isDailyBudgetExceeded true только для DAILY_TOKEN_BUDGET_EXCEEDED', () => {
      const error = new ApiError('msg', 'DAILY_TOKEN_BUDGET_EXCEEDED', 429);
      expect(error.isDailyBudgetExceeded).toBe(true);
      expect(error.isQuotaExceeded).toBe(false);
      expect(error.isTokenLimitReached).toBe(true);
    });

    it('isQuotaExceeded true только для AI_QUOTA_EXCEEDED', () => {
      const error = new ApiError('msg', 'AI_QUOTA_EXCEEDED', 402);
      expect(error.isQuotaExceeded).toBe(true);
      expect(error.isDailyBudgetExceeded).toBe(false);
      expect(error.isTokenLimitReached).toBe(true);
    });

    it('isTokenLimitReached false для несвязанных ошибок (например обычный rate limit)', () => {
      const error = new ApiError('msg', 'AI_RATE_LIMIT', 429);
      expect(error.isTokenLimitReached).toBe(false);
    });
  });
});
