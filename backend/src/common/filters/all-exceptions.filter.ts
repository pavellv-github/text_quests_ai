import {
  ExceptionFilter, Catch, ArgumentsHost,
  HttpException, HttpStatus, Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * Глобальный фильтр исключений.
 * Гарантирует единый формат ошибок { statusCode, code, message }
 * и скрывает stack trace от клиента в продакшене.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx      = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request  = ctx.getRequest<Request>();

    const { status, code, message, details } = this.classify(exception);

    // Логируем только неожиданные 5xx
    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.url} → ${status} ${message}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      statusCode: status,
      code,
      message,
      // details — доп. данные для клиента (например { used, limit, resetAt }
      // у TokenBudgetExceededException, чтобы экран мог построить таймер).
      // Присутствует только если исключение их передало.
      ...(details ? { details } : {}),
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }

  private classify(exception: unknown): { status: number; code: string; message: string; details?: unknown } {
    // NestJS HttpException (NotFound, BadRequest и т.д.)
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res    = exception.getResponse();
      const message = typeof res === 'string'
        ? res
        : (res as any).message ?? 'Ошибка запроса';
      // Если исключение само указало код (например TokenBudgetExceededException) — используем его,
      // иначе выводим код по HTTP-статусу.
      const code = typeof res === 'object' && (res as any).code
        ? (res as any).code
        : this.codeFromStatus(status);
      const details = typeof res === 'object' ? (res as any).details : undefined;
      return { status, code, message, details };
    }

    // Ошибки от AI-провайдеров
    if (exception instanceof Error) {
      const msg = exception.message;
      const lowerMsg = msg.toLowerCase();

      // "Кончились токены/деньги" на стороне провайдера — реальная нехватка квоты
      // на аккаунте (OpenAI/Groq/Mistral), а НЕ наш внутренний суточный лимит.
      // Отличаем от обычного rate limit: проверяем эту ветку раньше, т.к. в тексте
      // ошибки провайдера часто тоже встречается "429".
      if (
        lowerMsg.includes('insufficient_quota') ||
        lowerMsg.includes('exceeded your current quota') ||
        lowerMsg.includes('billing') ||
        lowerMsg.includes('credit balance') // формулировка некоторых провайдеров при нулевом балансе
      ) {
        return {
          status: HttpStatus.PAYMENT_REQUIRED,
          code: 'AI_QUOTA_EXCEEDED',
          message: 'У AI-провайдера закончились токены/баланс. Пополните счёт или смените провайдера в .env (AI_PROVIDER).',
        };
      }

      if (msg.includes('429') || lowerMsg.includes('rate limit')) {
        return {
          status: HttpStatus.TOO_MANY_REQUESTS,
          code: 'AI_RATE_LIMIT',
          message: 'Лимит запросов к AI исчерпан. Попробуйте позже.',
        };
      }
      if (msg.includes('401') || msg.toLowerCase().includes('api key') || msg.toLowerCase().includes('authentication')) {
        return {
          status: HttpStatus.BAD_GATEWAY,
          code: 'AI_AUTH_ERROR',
          message: 'Неверный API-ключ. Проверьте настройки сервера.',
        };
      }
      if (msg.toLowerCase().includes('timeout') || msg.includes('ETIMEDOUT') || msg.includes('ECONNRESET')) {
        return {
          status: HttpStatus.GATEWAY_TIMEOUT,
          code: 'AI_TIMEOUT',
          message: 'AI не ответил вовремя. Попробуйте ещё раз.',
        };
      }
      if (msg.toLowerCase().includes('невалидный json') || msg.toLowerCase().includes('json')) {
        return {
          status: HttpStatus.BAD_GATEWAY,
          code: 'AI_PARSE_ERROR',
          message: 'AI вернул некорректный ответ. Попробуйте ещё раз.',
        };
      }
      if (msg.includes('ECONNREFUSED') || msg.includes('ENOTFOUND')) {
        return {
          status: HttpStatus.BAD_GATEWAY,
          code: 'AI_UNAVAILABLE',
          message: 'Нет соединения с AI-сервисом. Проверьте сеть.',
        };
      }

      // Прочие неожиданные ошибки
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: 'INTERNAL_ERROR',
        message: 'Внутренняя ошибка сервера.',
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'UNKNOWN_ERROR',
      message: 'Неизвестная ошибка.',
    };
  }

  private codeFromStatus(status: number): string {
    const map: Record<number, string> = {
      400: 'BAD_REQUEST',
      401: 'UNAUTHORIZED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
      422: 'UNPROCESSABLE',
      429: 'RATE_LIMIT',
      500: 'INTERNAL_ERROR',
      502: 'BAD_GATEWAY',
      504: 'TIMEOUT',
    };
    return map[status] ?? 'ERROR';
  }
}
