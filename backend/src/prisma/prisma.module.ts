import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// Global — PrismaService доступен во всём приложении без импорта модуля
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
