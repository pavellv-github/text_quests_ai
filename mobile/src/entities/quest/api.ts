import axios, { AxiosError } from 'axios';
import { API_BASE_URL } from '@/src/shared/config';
import { getDeviceId } from '@/src/shared/api/device';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: (() => {
    const ms = Number(process.env.EXPO_PUBLIC_API_TIMEOUT_MS);
    return Number.isInteger(ms) && ms >= 1000 && ms <= 250_000 ? ms : 35_000;
  })(),
  headers: { 'Content-Type': 'application/json' },
});

/**
 * Перехватчик запросов — подставляет x-device-id в каждый запрос.
 *
 * Сервер требует этот заголовок для изоляции данных («мои истории»
 * видны только своему устройству) и персональных лимитов токенов.
 * getDeviceId() асинхронный только при первом вызове (чтение AsyncStorage),
 * дальше отдаёт uuid из памяти — накладных расходов нет.
 */
api.interceptors.request.use(async (config) => {
  config.headers['x-device-id'] = await getDeviceId();
  return config;
});

/**
 * Перехватчик ответов — преобразует AxiosError в Error с читаемым сообщением.
 *
 * Без него TanStack Query получает "Request failed with status code 500"
 * вместо текста который сервер положил в { message }.
 */
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ message?: string; code?: string; details?: ApiErrorDetails }>) => {
    // Нет ответа от сервера (сеть, таймаут, CORS)
    if (!error.response) {
      const msg = error.code === 'ECONNABORTED'
        ? 'Сервер не ответил вовремя. Попробуйте ещё раз.'
        : 'Нет соединения с сервером. Проверьте интернет.';
      return Promise.reject(new ApiError(msg, 'NETWORK_ERROR', 0));
    }

    // Сервер ответил — берём его сообщение
    const serverMsg = error.response.data?.message;
    const code      = error.response.data?.code ?? 'SERVER_ERROR';
    const status    = error.response.status;
    const details   = error.response.data?.details;

    const msg = typeof serverMsg === 'string' && serverMsg
      ? serverMsg
      : fallbackMessage(status);

    return Promise.reject(new ApiError(msg, code, status, details));
  },
);

/** Доп. данные об ошибке лимита токенов — приходят от TokenBudgetExceededException (backend). */
export interface ApiErrorDetails {
  used?: number;
  limit?: number;
  resetAt?: string; // ISO-время, когда сбросится суточный счётчик (следующая полночь UTC)
}

/** Расширенный Error с кодом и HTTP-статусом для точной обработки на экране. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly details?: ApiErrorDetails,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isRateLimit()    { return this.status === 429 || this.code === 'AI_RATE_LIMIT'; }
  get isNetworkError() { return this.status === 0   || this.code === 'NETWORK_ERROR'; }
  get isTimeout()      { return this.status === 504 || this.code === 'AI_TIMEOUT'; }
  get isAuthError()    { return this.status === 502 && this.code === 'AI_AUTH_ERROR'; }
  get isRetryable()    { return this.isNetworkError || this.isTimeout || this.code === 'AI_PARSE_ERROR'; }

  /** Шаг уже обработан сервером — дубль запроса (даблтап или повтор после успеха). */
  get isDuplicateStep() { return this.code === 'STEP_ALREADY_PROCESSED'; }

  /** Наш собственный суточный бюджет токенов исчерпан — известно время сброса (details.resetAt). */
  get isDailyBudgetExceeded() { return this.code === 'DAILY_TOKEN_BUDGET_EXCEEDED'; }
  /** У AI-провайдера реально закончились токены/баланс — время восстановления неизвестно. */
  get isQuotaExceeded()       { return this.code === 'AI_QUOTA_EXCEEDED'; }
  /** Любая из двух ситуаций «лимит токенов исчерпан» — общий признак для роутинга на экран лимита. */
  get isTokenLimitReached()   { return this.isDailyBudgetExceeded || this.isQuotaExceeded; }
}

function fallbackMessage(status: number): string {
  const map: Record<number, string> = {
    400: 'Некорректный запрос.',
    401: 'Требуется авторизация.',
    403: 'Доступ запрещён.',
    404: 'Ресурс не найден.',
    409: 'Конфликт данных.',
    429: 'Слишком много запросов. Подождите немного.',
    500: 'Внутренняя ошибка сервера.',
    502: 'Ошибка AI-сервиса.',
    504: 'AI не ответил вовремя. Попробуйте ещё раз.',
  };
  return map[status] ?? 'Что-то пошло не так.';
}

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
  choices: string[];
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

export async function createQuest(params: CreateQuestParams): Promise<QuestStepResponse> {
  const res = await api.post<QuestStepResponse>('/quest/create', params);
  return res.data;
}

/**
 * Следующий шаг квеста.
 * @param stepNumber номер шага, НА который отвечает игрок (= currentStep).
 *   Сервер сравнивает его со своим состоянием: если уже ушёл дальше —
 *   вернёт 409 STEP_ALREADY_PROCESSED вместо повторной генерации (дедуп даблтапа).
 */
export async function makeStep(sessionId: string, choice: string, stepNumber?: number): Promise<QuestStepResponse> {
  const res = await api.post<QuestStepResponse>('/quest/step', { sessionId, choice, stepNumber });
  return res.data;
}

export async function getQuestHistory(sessionId: string): Promise<QuestHistory> {
  const res = await api.get<QuestHistory>(`/quest/history/${sessionId}`);
  return res.data;
}

export async function getQuestSessions(): Promise<QuestSession[]> {
  const res = await api.get<QuestSession[]>('/quest/sessions');
  return res.data;
}
