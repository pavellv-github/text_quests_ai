import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';

/**
 * GET /health — проверка живости для хостинга (Railway/Fly/Render)
 * и мониторинга. Проверяет не только процесс, но и доступность БД —
 * «зелёный» health при мёртвом Postgres бесполезен.
 *
 * @SkipThrottle — health-чеки платформы ходят часто, глобальный
 * rate limit не должен их душить.
 */
@ApiTags('health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Живость сервиса и доступность БД' })
  async check() {
    try {
      // Самый дешёвый запрос к Postgres — проверяет соединение целиком
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({ status: 'error', db: 'down' });
    }
    return { status: 'ok', db: 'up' };
  }
}
