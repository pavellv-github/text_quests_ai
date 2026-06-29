import { create } from 'zustand';
import { QuestStepResponse } from '@/services/api';

/**
 * useQuestStore — хранит состояние текущего прохождения.
 *
 * Не персистим в MMKV: если пользователь закрыл приложение во время квеста,
 * он попадёт на экран настройки нового квеста. Сохранение в середине — за рамками MVP.
 */
interface QuestState {
  // Текущая активная сессия
  sessionId: string | null;
  title: string;
  scene: string;
  choices: string[];
  currentStep: number;
  totalSteps: number;
  finished: boolean;

  // Параметры квеста (для экрана завершения / истории)
  heroName: string;
  genre: string;
  difficulty: string;

  // Действия
  setQuestSetup: (params: { heroName: string; genre: string; difficulty: string; totalSteps: number }) => void;
  setCurrentStep: (response: QuestStepResponse) => void;
  resetQuest: () => void;
}

const initialState = {
  sessionId: null,
  title: '',
  scene: '',
  choices: [],
  currentStep: 0,
  totalSteps: 0,
  finished: false,
  heroName: '',
  genre: '',
  difficulty: '',
};

export const useQuestStore = create<QuestState>((set) => ({
  ...initialState,

  setQuestSetup: (params) =>
    set({
      heroName: params.heroName,
      genre: params.genre,
      difficulty: params.difficulty,
      totalSteps: params.totalSteps,
    }),

  // Обновляем состояние после каждого ответа от API
  setCurrentStep: (response: QuestStepResponse) =>
    set({
      sessionId: response.sessionId,
      title: response.title,
      scene: response.scene,
      choices: response.choices,
      currentStep: response.currentStep,
      totalSteps: response.totalSteps,
      finished: response.finished,
    }),

  resetQuest: () => set(initialState),
}));
