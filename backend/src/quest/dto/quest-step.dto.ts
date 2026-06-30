import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * DTO для следующего шага квеста (POST /quest/step).
 * Клиент передаёт только ID сессии и выбранный вариант —
 * всё остальное состояние хранится на сервере в БД.
 */
export class QuestStepDto {
  @ApiProperty({ description: 'ID активной игровой сессии' })
  @IsString()
  sessionId: string;

  @ApiProperty({ description: 'Текст выбранного варианта (один из choices предыдущего ответа)' })
  @IsString()
  choice: string;
}
