import { IsString, IsIn, IsInt, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Жанры из ТЗ
export const GENRES = [
  'Фэнтези', 'Ужасы', 'Детектив', 'Научная фантастика',
  'Приключения', 'Постапокалипсис', 'Спорт',
  'Историческое фэнтези', 'Мистика', 'Случайный',
] as const;

// Допустимые размеры истории (количество развилок)
export const STORY_SIZES = [20, 50, 100, 200, 300] as const;

export const DIFFICULTIES = ['Лёгкая', 'Средняя', 'Сложная'] as const;

export class CreateQuestDto {
  @ApiProperty({ description: 'Имя героя', example: 'Артём' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  heroName: string;

  @ApiProperty({ enum: GENRES, description: 'Жанр квеста' })
  @IsIn(GENRES)
  genre: string;

  @ApiProperty({ enum: DIFFICULTIES, description: 'Сложность' })
  @IsIn(DIFFICULTIES)
  difficulty: string;

  @ApiProperty({ enum: STORY_SIZES, description: 'Количество шагов' })
  @IsInt()
  @IsIn(STORY_SIZES)
  totalSteps: number;
}
