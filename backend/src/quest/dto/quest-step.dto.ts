import { IsString, IsInt, IsOptional, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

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

  /**
   * Номер шага, НА который игрок отвечает (= currentStep на клиенте).
   * Защита от даблтапа/повтора: если сервер уже ушёл дальше —
   * вернётся 409 STEP_ALREADY_PROCESSED вместо второй генерации.
   * Optional — для обратной совместимости со старыми клиентами.
   */
  @ApiPropertyOptional({ description: 'Номер шага, на который отвечает игрок (дедуп повторных запросов)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  stepNumber?: number;
}
