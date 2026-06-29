// Компактное состояние игры — передаётся модели вместо полной истории.
// Это главный инструмент экономии токенов: история на 300 шагов
// помещается в ~500 токенов вместо ~30 000.

export interface Character {
  name: string;
  role: string;       // Роль (союзник, враг, нейтральный)
  status: string;     // Текущий статус (жив, мёртв, пропал)
  relation: string;   // Отношение к герою
}

export interface GameState {
  genre: string;
  difficulty: string;
  heroName: string;
  currentStep: number;
  maxSteps: number;
  title: string;
  worldDescription: string;   // Краткое описание мира (создаётся один раз)
  globalGoal: string;         // Главная цель истории
  characters: Character[];
  keyEvents: string[];        // Ключевые события (до 10 последних)
  activeFlags: Record<string, boolean>; // Сюжетные флаги (isBetrayed, hasSword, etc.)
  inventory: string[];        // Инвентарь героя
  recentSummary: string;      // Краткое резюме последних 3–5 сцен
}
