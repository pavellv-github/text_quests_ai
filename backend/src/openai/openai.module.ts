import { Module } from '@nestjs/common';
import { OpenAiService } from './openai.service';
import { TokenBudgetModule } from '../token-budget/token-budget.module';

@Module({
  imports: [TokenBudgetModule], // нужен TokenBudgetService для проверки/учёта суточного лимита
  providers: [OpenAiService],
  exports: [OpenAiService],
})
export class OpenAiModule {}
