import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { AiResponse } from '../quest/interfaces/ai-response.interface';
import { GameState } from '../quest/interfaces/game-state.interface';

@Injectable()
export class OpenAiService {
  private readonly logger = new Logger(OpenAiService.name);
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly mockMode: boolean;

  constructor(private config: ConfigService) {
    this.model = this.config.get('OPENAI_MODEL') || 'gpt-4o-mini';
    // Мок-режим: OPENAI_MOCK=true в .env — работает без API ключа
    this.mockMode = this.config.get('OPENAI_MOCK') === 'true';

    if (!this.mockMode) {
      this.client = new OpenAI({
        apiKey: this.config.get('OPENAI_API_KEY'),
      });
    }
  }

  async chat(systemPrompt: string, userPrompt: string): Promise<AiResponse> {
    if (this.mockMode) {
      this.logger.warn('⚠️  MOCK MODE — реальный запрос к OpenAI не выполняется');
      return this.buildMockResponse(userPrompt);
    }

    this.logger.debug(`Запрос к модели ${this.model}`);

    try {
      const completion = await this.client.chat.completions.create({
        model: this.model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.8,
        max_tokens: 1500,
      });

      const rawContent = completion.choices[0]?.message?.content;
      if (!rawContent) throw new Error('Пустой ответ от OpenAI');

      const parsed = JSON.parse(rawContent) as AiResponse;
      this.logger.debug(`Шаг получен, finished=${parsed.finished}`);
      return parsed;
    } catch (error) {
      this.logger.error('Ошибка OpenAI:', error.message);
      throw error;
    }
  }

  /**
   * Генерирует фиктивный ответ для разработки без API ключа.
   * Парсит параметры из userPrompt чтобы мок был чуть реалистичнее.
   */
  private buildMockResponse(userPrompt: string): AiResponse {
    // Извлекаем текущий шаг и максимум из prompt (если передан GameState)
    const stepMatch = userPrompt.match(/"currentStep"\s*:\s*(\d+)/);
    // Шаг 1: "Всего шагов: 50" (plain text), остальные: "maxSteps":50 (JSON)
    const maxJsonMatch = userPrompt.match(/"maxSteps"\s*:\s*(\d+)/);
    const maxTextMatch = userPrompt.match(/Всего шагов:\s*(\d+)/);
    const heroMatch = userPrompt.match(/"heroName"\s*:\s*"([^"]+)"/);
    const titleMatch = userPrompt.match(/"title"\s*:\s*"([^"]+)"/);

    const currentStep = stepMatch ? parseInt(stepMatch[1]) + 1 : 1;
    const maxSteps = maxJsonMatch
      ? parseInt(maxJsonMatch[1])
      : maxTextMatch
      ? parseInt(maxTextMatch[1])
      : 50; // безопасный fallback
    const heroName = heroMatch ? heroMatch[1] : 'Герой';
    const title = titleMatch ? titleMatch[1] : 'Тёмный лес';

    const isFirst = currentStep === 1;
    const isLast = currentStep >= maxSteps;

    // Набор тестовых сцен и вариантов
    const scenes = [
      `${heroName} стоит на развилке. Впереди — тёмный лес, слева — старый мост через реку, справа — заброшенная таверна. Ветер доносит запах дыма. Кто-то наблюдает из теней.`,
      `Тропа становится уже. Под ногами хрустят сухие ветки. Вдруг ${heroName} замечает свет в глубине леса — слабый, мерцающий, как будто кто-то держит фонарь.`,
      `Старый мост скрипит под весом. Доски прогнили, но держатся. На середине моста лежит потрёпанный дневник. Страницы покрыты неизвестными символами.`,
      `Таверна внутри пустая. Только в углу горит свеча. На стойке — кружка с чем-то горячим, как будто только что налитая. ${heroName} чувствует чужое присутствие.`,
      `Загадка решена. Путь открыт. ${heroName} делает шаг вперёд, понимая, что обратной дороги нет.`,
    ];

    const choiceSets = [
      ['Идти через лес', 'Перейти мост', 'Зайти в таверну'],
      ['Идти к свету', 'Остановиться и ждать', 'Вернуться назад'],
      ['Взять дневник', 'Оставить дневник', 'Бросить дневник в реку'],
      ['Окликнуть хозяина', 'Выпить из кружки', 'Тихо уйти'],
      ['Принять вызов', 'Попытаться договориться', 'Найти другой путь'],
    ];

    const scene = scenes[(currentStep - 1) % scenes.length];
    const choices = choiceSets[(currentStep - 1) % choiceSets.length];

    // Финальная сцена
    const finalScene = `${heroName} достиг конца пути. Всё, что было пережито — каждый выбор, каждая встреча — привело именно сюда. Тьма отступила. Впереди — рассвет. История завершена.`;

    const mockGameState: GameState = {
      genre: 'Фэнтези',
      difficulty: 'Средняя',
      heroName,
      currentStep,
      maxSteps,
      title,
      worldDescription: 'Мрачный фэнтезийный мир на грани войны между светом и тьмой.',
      globalGoal: 'Найти артефакт и остановить надвигающийся хаос.',
      characters: [
        { name: 'Старый лесник', role: 'нейтральный', status: 'жив', relation: 'незнакомец' },
      ],
      keyEvents: [`Шаг ${currentStep}: ${heroName} продолжает путь`],
      activeFlags: { hasMetStranger: false },
      inventory: [],
      recentSummary: `${heroName} продвигается по тёмному лесу, шаг ${currentStep} из ${maxSteps}.`,
    };

    return {
      title: isFirst ? title : undefined,
      scene: isLast ? finalScene : scene,
      choices: isLast ? [] : choices,
      gameState: mockGameState,
      finished: isLast,
    };
  }
}
