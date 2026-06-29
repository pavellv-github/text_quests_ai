import { Injectable } from '@nestjs/common';
import { GameState } from '../quest/interfaces/game-state.interface';

/**
 * PromptBuilder — отвечает за формирование промптов для OpenAI.
 *
 * Ключевая идея: системный промпт содержит правила и схему JSON,
 * а пользовательский промпт — только компактный GameState + действие.
 * Это сокращает расход токенов в ~10–15 раз по сравнению с передачей
 * полного текста истории на каждом шаге.
 */
@Injectable()
export class PromptBuilderService {
  /**
   * Системный промпт: правила нарратора, формат ответа, ограничения.
   * Передаётся на каждом шаге (кешируется OpenAI как prefix cache).
   */
  buildSystemPrompt(genre: string, difficulty: string, totalSteps: number): string {
    const difficultyRules = {
      'Лёгкая': 'Последствия выборов мягкие, плохие исходы редки. Фокус на атмосфере.',
      'Средняя': 'Выборы имеют реальные последствия. Часть решений ведёт к неудачам.',
      'Сложная': 'Каждый выбор важен. Плохие исходы часты. Нужно внимательно читать.',
    };

    return `Ты — нарратор интерактивного текстового квеста на русском языке.

ЖАНР: ${genre}
СЛОЖНОСТЬ: ${difficulty}
${difficultyRules[difficulty] || ''}

ПРАВИЛА НАРРАТОРА:
- История полностью вымышлена: никаких реальных людей, городов, брендов, исторических событий
- Все объекты, места и имена придуманы
- Поддерживай единый сюжет и не противоречь предыдущим событиям
- Учитывай gameState: все персонажи, флаги, инвентарь и события
- Текст сцены: 100–250 слов, живо и атмосферно
- Три варианта выбора: короткие (3–8 слов), разнообразные, значимые
- История ДОЛЖНА завершиться ровно к шагу maxSteps — следи за оставшимися шагами
- На последнем шаге (currentStep === maxSteps): финальная сцена с итогом всех решений, choices = [], finished = true

СТРУКТУРА ОТВЕТА (строго JSON):
{
  "title": "Название истории",       // только на шаге 1, иначе опускай
  "scene": "Текст сцены...",
  "choices": ["Вариант 1", "Вариант 2", "Вариант 3"],
  "gameState": {
    "genre": "...",
    "difficulty": "...",
    "heroName": "...",
    "currentStep": число,
    "maxSteps": ${totalSteps},
    "title": "...",
    "worldDescription": "Краткое описание мира (1–2 предложения)",
    "globalGoal": "Главная цель сюжета",
    "characters": [{ "name": "...", "role": "...", "status": "...", "relation": "..." }],
    "keyEvents": ["событие 1", ...],  // не более 10 последних
    "activeFlags": { "ключ": true/false },
    "inventory": ["предмет1"],
    "recentSummary": "Краткое резюме последних 3–5 сцен (2–3 предложения)"
  },
  "finished": false
}`;
  }

  /**
   * Промпт для первого шага — создаёт мир, завязку и начальные три варианта.
   */
  buildFirstStepPrompt(heroName: string, genre: string, difficulty: string, totalSteps: number): string {
    return `Начни новый ${genre}-квест.
Имя героя: ${heroName}
Сложность: ${difficulty}
Всего шагов: ${totalSteps}

Придумай:
1. Оригинальное название истории (поле title)
2. Захватывающую стартовую сцену
3. Три варианта выбора
4. Заполни gameState (currentStep = 1, maxSteps = ${totalSteps})`;
  }

  /**
   * Промпт для каждого следующего шага.
   * Передаём только GameState и выбор — НЕ всю историю.
   */
  buildNextStepPrompt(gameState: GameState, choice: string): string {
    const stepsLeft = gameState.maxSteps - gameState.currentStep;

    return `ТЕКУЩЕЕ СОСТОЯНИЕ ИГРЫ:
${JSON.stringify(gameState, null, 0)}

ВЫБОР ИГРОКА: "${choice}"

Шаг ${gameState.currentStep + 1} из ${gameState.maxSteps}.
Осталось шагов: ${stepsLeft}.
${stepsLeft <= 3 ? '⚠️ ИСТОРИЯ ДОЛЖНА ЗАВЕРШИТЬСЯ ЧЕРЕЗ ' + stepsLeft + ' ШАГА. Начинай подводить к финалу.' : ''}
${stepsLeft === 1 ? '🔴 ЭТО ПОСЛЕДНИЙ ШАГ. Напиши финальную сцену, choices = [], finished = true.' : ''}

Продолжи историю, учитывая выбор игрока.`;
  }
}
