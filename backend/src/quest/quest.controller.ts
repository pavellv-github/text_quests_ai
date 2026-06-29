import {
  Controller, Post, Get, Body, Param, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { QuestService } from './quest.service';
import { CreateQuestDto } from './dto/create-quest.dto';
import { QuestStepDto } from './dto/quest-step.dto';

@ApiTags('quest')
@Controller('quest')
export class QuestController {
  constructor(private readonly questService: QuestService) {}

  /**
   * POST /quest/create
   * Создаёт новый квест и возвращает первую сцену.
   */
  @Post('create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Создать новый квест' })
  create(@Body() dto: CreateQuestDto) {
    return this.questService.create(dto);
  }

  /**
   * POST /quest/step
   * Принимает выбор игрока и возвращает следующую сцену.
   */
  @Post('step')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Следующий шаг' })
  step(@Body() dto: QuestStepDto) {
    return this.questService.step(dto);
  }

  /**
   * GET /quest/history/:id
   * Возвращает полный текст завершённого квеста.
   */
  @Get('history/:id')
  @ApiOperation({ summary: 'Полный текст квеста' })
  getHistory(@Param('id') id: string) {
    return this.questService.getHistory(id);
  }

  /**
   * GET /quest/sessions
   * Список всех сессий (для экрана «История прохождений»).
   */
  @Get('sessions')
  @ApiOperation({ summary: 'Список квестов' })
  getSessions() {
    return this.questService.getSessions();
  }
}
