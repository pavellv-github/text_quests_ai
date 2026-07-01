import { ConfigService } from '@nestjs/config';
import { TokenBudgetService } from './token-budget.service';
import { TokenBudgetExceededException } from './token-budget-exceeded.exception';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Мок PrismaService — нужны только $queryRaw/$executeRaw, т.к. TokenBudgetService
 * намеренно работает через raw SQL (см. комментарий в самом сервисе).
 * Тегированный шаблон `` prisma.$queryRaw`...` `` на рантайме — это обычный вызов
 * функции с (strings, ...values), поэтому jest.fn() отлично его подменяет.
 */
function createPrismaMock() {
  return {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  } as unknown as PrismaService;
}

function createConfigMock(dailyLimit?: string | number) {
  return {
    get: jest.fn((key: string) => (key === 'DAILY_TOKEN_LIMIT' ? dailyLimit : undefined)),
  } as unknown as ConfigService;
}

describe('TokenBudgetService', () => {
  describe('лимит из конфига', () => {
    it('использует значение DAILY_TOKEN_LIMIT из .env, если оно корректно', () => {
      const service = new TokenBudgetService(createPrismaMock(), createConfigMock('50000'));
      expect(service.limit).toBe(50_000);
    });

    it('падает на дефолт 200000, если переменная не задана', () => {
      const service = new TokenBudgetService(createPrismaMock(), createConfigMock(undefined));
      expect(service.limit).toBe(200_000);
    });

    it.each(['0', '-100', 'not-a-number', ''])(
      'падает на дефолт 200000 при некорректном значении "%s"',
      (badValue) => {
        const service = new TokenBudgetService(createPrismaMock(), createConfigMock(badValue));
        expect(service.limit).toBe(200_000);
      },
    );
  });

  describe('getTodayUsage', () => {
    it('возвращает tokensUsed из первой строки ответа', async () => {
      const prisma = createPrismaMock();
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ tokensUsed: 12345 }]);

      const service = new TokenBudgetService(prisma, createConfigMock());
      await expect(service.getTodayUsage()).resolves.toBe(12345);
    });

    it('возвращает 0, если записи за сегодня ещё нет', async () => {
      const prisma = createPrismaMock();
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([]);

      const service = new TokenBudgetService(prisma, createConfigMock());
      await expect(service.getTodayUsage()).resolves.toBe(0);
    });
  });

  describe('assertBudgetAvailable', () => {
    it('не бросает исключение, пока лимит не достигнут', async () => {
      const prisma = createPrismaMock();
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ tokensUsed: 100 }]);

      const service = new TokenBudgetService(prisma, createConfigMock('1000'));
      await expect(service.assertBudgetAvailable()).resolves.toBeUndefined();
    });

    it('бросает TokenBudgetExceededException, когда расход равен лимиту', async () => {
      const prisma = createPrismaMock();
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ tokensUsed: 1000 }]);

      const service = new TokenBudgetService(prisma, createConfigMock('1000'));
      await expect(service.assertBudgetAvailable()).rejects.toBeInstanceOf(TokenBudgetExceededException);
    });

    it('бросает TokenBudgetExceededException, когда расход превысил лимит', async () => {
      const prisma = createPrismaMock();
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ tokensUsed: 1500 }]);

      const service = new TokenBudgetService(prisma, createConfigMock('1000'));
      await expect(service.assertBudgetAvailable()).rejects.toBeInstanceOf(TokenBudgetExceededException);
    });
  });

  describe('recordUsage', () => {
    it('ничего не пишет в БД, если tokens <= 0', async () => {
      const prisma = createPrismaMock();
      const service = new TokenBudgetService(prisma, createConfigMock());

      await service.recordUsage(0);
      await service.recordUsage(-5);

      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('вызывает upsert через $executeRaw, если tokens > 0', async () => {
      const prisma = createPrismaMock();
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(1);

      const service = new TokenBudgetService(prisma, createConfigMock());
      await service.recordUsage(250);

      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('не пробрасывает ошибку наружу, если запись в БД упала (fail-open)', async () => {
      const prisma = createPrismaMock();
      (prisma.$executeRaw as jest.Mock).mockRejectedValue(new Error('DB недоступна'));

      const service = new TokenBudgetService(prisma, createConfigMock());

      // Ключевое поведение: игрок не должен получить 500-ку из-за сбоя учёта токенов
      await expect(service.recordUsage(250)).resolves.toBeUndefined();
    });
  });
});
