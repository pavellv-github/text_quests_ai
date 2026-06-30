import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Обёртка над PrismaClient для интеграции с жизненным циклом NestJS.
 *
 * Подключается к БД при старте модуля и отключается при остановке —
 * это предотвращает утечки соединений при hot-reload в разработке
 * и корректно закрывает пул при деплое.
 *
 * Зарегистрирован как @Global() в PrismaModule — инжектировать
 * PrismaService можно в любой сервис без дополнительных импортов.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
