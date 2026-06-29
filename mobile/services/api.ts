import axios from 'axios';
import { API_BASE_URL } from '@/constants';

// Axios instance с базовым URL и таймаутом 30 секунд
// (генерация может занять до 5 секунд, плюс сетевые задержки)
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

// ─── Типы ───────────────────────────────────────────────────────────────────

export interface CreateQuestParams {
  heroName: string;
  genre: string;
  difficulty: string;
  totalSteps: number;
}

export interface QuestStepResponse {
  sessionId: string;
  title: string;
  scene: string;
  choices: string[];     // Пустой массив = финальная сцена
  currentStep: number;
  totalSteps: number;
  finished: boolean;
}

export interface QuestSession {
  id: string;
  title: string;
  genre: string;
  difficulty: string;
  heroName: string;
  totalSteps: number;
  currentStep: number;
  finished: boolean;
  createdAt: string;
}

export interface QuestHistoryStep {
  stepNumber: number;
  sceneText: string;
  choiceMade: string | null;
}

export interface QuestHistory extends QuestSession {
  steps: QuestHistoryStep[];
}

// ─── API-функции ─────────────────────────────────────────────────────────────

/**
 * Создаёт новый квест и возвращает первую сцену.
 */
export async function createQuest(params: CreateQuestParams): Promise<QuestStepResponse> {
  const res = await api.post<QuestStepResponse>('/quest/create', params);
  return res.data;
}

/**
 * Отправляет выбор игрока и получает следующую сцену.
 */
export async function makeStep(sessionId: string, choice: string): Promise<QuestStepResponse> {
  const res = await api.post<QuestStepResponse>('/quest/step', { sessionId, choice });
  return res.data;
}

/**
 * Загружает полный текст квеста для чтения.
 */
export async function getQuestHistory(sessionId: string): Promise<QuestHistory> {
  const res = await api.get<QuestHistory>(`/quest/history/${sessionId}`);
  return res.data;
}

/**
 * Загружает список всех квестов.
 */
export async function getQuestSessions(): Promise<QuestSession[]> {
  const res = await api.get<QuestSession[]>('/quest/sessions');
  return res.data;
}
