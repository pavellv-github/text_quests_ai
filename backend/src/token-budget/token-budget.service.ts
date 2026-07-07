import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { TokenBudgetExceededException } from './token-budget-exceeded.exception';

/**
 * TokenBudgetService — глобальный суточный бюджет токенов на AI-запросы.
 *
 * Зачем: у приложения нет модели User/биллинга — один API-ключ провайдера
 * на всё приложение. Без лимита один активный игрок (или баг с retry-циклом)
 * может незаметно сжечь весь месячный лимит провайдера за день.
 *
 * Как работает:
 * 1. Перед каждым запросом к AI — assertBudgetAvailable() проверяет счётчик за
 *    сегодня и бросает TokenBudgetExceededException, если лимит уже исчерпан.
 * 2. После успешного ответа — recordUsage() прибавляет фактически потраченные
 *    токены (prompt + completion) к записи текущего дня (upsert по дате).
 *
 * Счётчик хранится в БД (таблица TokenUsage), а не в памяти процесса —
 * переживает рестарт сервера и работает при нескольких инстансах backend.
 *
 * Используем $queryRaw/$executeRaw вместо `prisma.tokenUsage.*`, потому что
 * Prisma Client генерируется отдельной командой (`prisma generate`) и в момент
 * написания этого кода ещё не был пересобран под новую модель — raw SQL
 * работает с любой версией сгенерированного клиента.
 */
@Injectable()
export class TokenBudgetService {
  private readonly logger = new Logger(TokenBudgetService.name);
  private readonly dailyLimit: number;
  private readonly dailyDeviceLimit: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    // Дефолт 200_000 токенов/день — щедро для отладки, но не даёт "прожечь" ключ незаметно
    const configured = Number(this.config.get('DAILY_TOKEN_LIMIT'));
    this.dailyLimit = Number.isFinite(configured) && configured > 0 ? configured : 200_000;

    // Per-device лимит: один активный тестер не должен сжигать общий бюджет.
    // Дефолт 50_000 ≈ 25–30 игровых шагов в день — достаточно для теста.
    const perDevice = Number(this.config.get('DAILY_TOKEN_LIMIT_PER_DEVICE'));
    this.dailyDeviceLimit = Number.isFinite(perDevice) && perDevice > 0 ? perDevice : 50_000;
  }

  /** Ключ текущих суток в UTC, формат YYYY-MM-DD — используется как первичный ключ записи. */
  private todayKey(): string {
    return new Date().toISOString().slice(0, 10);
  }

  /** Сколько токенов уже потрачено сегодня. */
  async getTodayUsage(): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ tokensUsed: number }[]>`
      SELECT "tokensUsed" FROM "TokenUsage" WHERE "date" = ${this.todayKey()}
    `;
    return rows[0]?.tokensUsed ?? 0;
  }

  /** Сколько токенов уже потратило устройство сегодня. */
  async getTodayDeviceUsage(deviceId: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ tokensUsed: number }[]>`
      SELECT "tokensUsed" FROM "DeviceTokenUsage"
      WHERE "date" = ${this.todayKey()} AND "deviceId" = ${deviceId}
    `;
    return rows[0]?.tokensUsed ?? 0;
  }

  /**
   * Проверяет, есть ли ещё запас бюджета. Вызывать ДО запроса к AI —
   * чтобы не тратить время на сетевой запрос, который всё равно придётся отклонить.
   *
   * Два уровня: глобальный (защита кошелька) и per-device (честное
   * распределение бюджета между тестерами).
   *
   * @param deviceId устройство, для которого проверяем персональный лимит
   * @throws TokenBudgetExceededException если любой из лимитов достигнут
   */
  async assertBudgetAvailable(deviceId?: string): Promise<void> {
    const used = await this.getTodayUsage();
    if (used >= this.dailyLimit) {
      this.logger.warn(`Суточный бюджет токенов исчерпан: ${used}/${this.dailyLimit}`);
      throw new TokenBudgetExceededException(used, this.dailyLimit);
    }

    if (deviceId) {
      const deviceUsed = await this.getTodayDeviceUsage(deviceId);
      if (deviceUsed >= this.dailyDeviceLimit) {
        this.logger.warn(`Суточный лимит устройства ${deviceId} исчерпан: ${deviceUsed}/${this.dailyDeviceLimit}`);
        throw new TokenBudgetExceededException(deviceUsed, this.dailyDeviceLimit);
      }
    }
  }

  /**
   * Прибавляет фактически потраченные токены к счётчику текущего дня.
   * Ошибки записи намеренно не пробрасываются наверх — игрок не должен
   * получать 500-ку только потому, что не удалось обновить счётчик учёта.
   */
  async recordUsage(tokens: number, deviceId?: string): Promise<void> {
    if (!tokens || tokens <= 0) return;

    try {
      await this.prisma.$executeRaw`
        INSERT INTO "TokenUsage" ("id", "date", "tokensUsed", "updatedAt")
        VALUES (${randomUUID()}, ${this.todayKey()}, ${tokens}, NOW())
        ON CONFLICT ("date")
        DO UPDATE SET "tokensUsed" = "TokenUsage"."tokensUsed" + ${tokens}, "updatedAt" = NOW()
      `;

      // Персональный счётчик устройства — той же upsert-схемой
      if (deviceId) {
        await this.prisma.$executeRaw`
          INSERT INTO "DeviceTokenUsage" ("id", "date", "deviceId", "tokensUsed", "updatedAt")
          VALUES (${randomUUID()}, ${this.todayKey()}, ${deviceId}, ${tokens}, NOW())
          ON CONFLICT ("date", "deviceId")
          DO UPDATE SET "tokensUsed" = "DeviceTokenUsage"."tokensUsed" + ${tokens}, "updatedAt" = NOW()
        `;
      }
    } catch (err) {
      this.logger.warn(`Не удалось записать расход токенов: ${err.message}`);
    }
  }

  /** Текущий суточный лимит (для логов/диагностики). */
  get limit(): number {
    return this.dailyLimit;
  }

  /** Суточный лимит одного устройства (для логов/диагностики). */
  get deviceLimit(): number {
    return this.dailyDeviceLimit;
  }
}
