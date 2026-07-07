import { Controller, Post, Get, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { QuestService } from './quest.service';
import { CreateQuestDto } from './dto/create-quest.dto';
import { QuestStepDto } from './dto/quest-step.dto';
import { DeviceId, DEVICE_ID_HEADER } from '../common/decorators/device-id.decorator';

/**
 * QuestController — HTTP-слой квестов.
 *
 * Намеренно тонкий: только маршрутизация и swagger-документация.
 * Вся бизнес-логика в QuestService → GameEngineService.
 *
 * Все эндпоинты требуют заголовок x-device-id (см. DeviceId-декоратор) —
 * по нему изолируются данные устройств и считаются лимиты.
 *
 * Эндпоинты:
 *   POST /quest/create   — создать новый квест
 *   POST /quest/step     — следующий шаг
 *   GET  /quest/history/:id — полный текст квеста
 *   GET  /quest/sessions    — список сессий устройства
 */
@ApiTags('quest')
@ApiHeader({
  name: DEVICE_ID_HEADER,
  description: 'Анонимный идентификатор устройства (uuid, генерируется клиентом)',
  required: true,
})
@Controller('quest')
export class QuestController {
  constructor(private readonly questService: QuestService) {}

  /**
   * Создаёт новый квест.
   * Первый запрос к AI — занимает 2–5 секунд.
   * Возвращает sessionId, название истории, первую сцену и три варианта выбора.
   */
  @Post('create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Создать новый квест' })
  @ApiResponse({ status: 201, description: 'Квест создан, первая сцена готова' })
  @ApiResponse({ status: 400, description: 'Некорректные параметры или нет x-device-id' })
  @ApiResponse({ status: 402, description: 'У AI-провайдера закончились токены/баланс (AI_QUOTA_EXCEEDED)' })
  @ApiResponse({ status: 429, description: 'Лимит запросов к AI или исчерпан суточный бюджет токенов (DAILY_TOKEN_BUDGET_EXCEEDED)' })
  @ApiResponse({ status: 504, description: 'AI не ответил вовремя' })
  create(@Body() dto: CreateQuestDto, @DeviceId() deviceId: string) {
    return this.questService.create(dto, deviceId);
  }

  /**
   * Принимает выбор игрока и возвращает следующую сцену.
   * Дедуп: клиент передаёт stepNumber — номер шага, на который отвечает.
   * Повторный/конкурентный запрос на тот же шаг получит 409 (STEP_ALREADY_PROCESSED).
   */
  @Post('step')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Следующий шаг (выбор игрока)' })
  @ApiResponse({ status: 200, description: 'Следующая сцена сгенерирована' })
  @ApiResponse({ status: 400, description: 'Квест уже завершён' })
  @ApiResponse({ status: 402, description: 'У AI-провайдера закончились токены/баланс (AI_QUOTA_EXCEEDED)' })
  @ApiResponse({ status: 404, description: 'Сессия не найдена' })
  @ApiResponse({ status: 409, description: 'Шаг уже обработан — дубль запроса (STEP_ALREADY_PROCESSED)' })
  @ApiResponse({ status: 429, description: 'Лимит запросов к AI или исчерпан суточный бюджет токенов (DAILY_TOKEN_BUDGET_EXCEEDED)' })
  step(@Body() dto: QuestStepDto, @DeviceId() deviceId: string) {
    return this.questService.step(dto, deviceId);
  }

  /**
   * Возвращает полный текст прохождения — все сцены и выборы по порядку.
   * Работает как для завершённых, так и для активных квестов.
   * Чужая сессия отдаёт 404 — не раскрываем факт её существования.
   */
  @Get('history/:id')
  @ApiOperation({ summary: 'Полный текст квеста' })
  @ApiResponse({ status: 200, description: 'Список шагов квеста' })
  @ApiResponse({ status: 404, description: 'Квест не найден' })
  getHistory(@Param('id') id: string, @DeviceId() deviceId: string) {
    return this.questService.getHistory(id, deviceId);
  }

  /**
   * Список сессий ТЕКУЩЕГО устройства (для экрана «История прохождений»).
   * Отсортирован по дате создания — новые первыми.
   */
  @Get('sessions')
  @ApiOperation({ summary: 'Список квестов устройства' })
  getSessions(@DeviceId() deviceId: string) {
    return this.questService.getSessions(deviceId);
  }
}
