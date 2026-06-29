import { GameState } from './game-state.interface';

// Структурированный ответ от OpenAI.
// Используем JSON mode, чтобы модель всегда возвращала валидный JSON.
export interface AiResponse {
  title?: string;         // Название истории (только в первом ответе)
  scene: string;          // Текст текущей сцены (100–250 слов)
  choices: string[];      // Три варианта выбора (пустой массив = конец игры)
  gameState: GameState;   // Обновлённое состояние игры
  finished: boolean;      // true = история завершена
}
