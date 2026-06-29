import { IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class QuestStepDto {
  @ApiProperty({ description: 'ID игровой сессии' })
  @IsString()
  sessionId: string;

  @ApiProperty({ description: 'Текст выбранного варианта' })
  @IsString()
  choice: string;
}
