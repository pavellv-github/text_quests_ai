import { Module } from '@nestjs/common';
import { TokenBudgetService } from './token-budget.service';

// PrismaModule и ConfigModule глобальные — импортировать их здесь не нужно.
@Module({
  providers: [TokenBudgetService],
  exports: [TokenBudgetService],
})
export class TokenBudgetModule {}
