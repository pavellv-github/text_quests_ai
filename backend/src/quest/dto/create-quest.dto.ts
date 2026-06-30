import { IsString, IsIn, IsInt, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/** Жанры из ТЗ. 'Случайный' обрабатывается в GameEngineService — выбирается рандомно из остальных. */
export const GENRES = [
  'Фэнтези', 'Ужасы', 'Детектив', 'Научная фантастика',
  'Приключения', 'Постапокалипсис', 'Спорт',
  'Историческое фэнтези', 'Мистика', 'Случайный',
] as const;

/**
 * Допустимые размеры истории (количество игровых развилок / сцен).
 * Малые значения (20) — для быстрого ознакомления.
 * Большие (300) — для глубокого погружения, но дороже по токенам.
 */
export const STORY_SIZES = [20, 50, 100, 200, 300] as const;

/** Уровни сложности влияют на вероятность негативных исходов в промпте. */
export const DIFFICULTIES = ['Лёгкая', 'Средняя', 'Сложная'] as const;

/**
 * DTO для создания нового квеста (POST /quest/create).
 * Валидируется автоматически через ValidationPipe в main.ts.
 */
export class CreateQuestDto {
  @ApiProperty({ description: 'Имя героя', example: 'Артём' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  heroName: string;

  @ApiProperty({ enum: GENRES })
  @IsIn(GENRES)
  genre: string;

  @ApiProperty({ enum: DIFFICULTIES })
  @IsIn(DIFFICULTIES)
  difficulty: string;

  @ApiProperty({ enum: STORY_SIZES })
  @IsInt()
  @IsIn(STORY_SIZES)
  totalSteps: number;
}
