import { Injectable, Logger, BadGatewayException, GatewayTimeoutException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { AiResponse } from '../quest/interfaces/ai-response.interface';
import { OLLAMA_QUEST_SCHEMA } from './ollama-quest.schema';
import { TokenBudgetService } from '../token-budget/token-budget.service';

// Конфигурация поддерживаемых провайдеров.
// Groq и Mistral совместимы с OpenAI SDK — меняем только baseURL и ключ.
const PROVIDERS: Record<string, { baseURL?: string; apiKeyEnv: string; defaultModel: string }> = {
  openai:  { apiKeyEnv: 'OPENAI_API_KEY',  defaultModel: 'gpt-4o-mini' },
  groq:    { baseURL: 'https://api.groq.com/openai/v1', apiKeyEnv: 'GROQ_API_KEY',    defaultModel: 'llama-3.3-70b-versatile' },
  mistral: { baseURL: 'https://api.mistral.ai/v1',      apiKeyEnv: 'MISTRAL_API_KEY', defaultModel: 'mistral-small-latest' },
};

@Injectable()
export class OpenAiService {
  private readonly logger = new Logger(OpenAiService.name);
  private readonly client?: OpenAI;
  private readonly ollamaUrl?: string;
  private readonly ollamaTimeout: number = 120_000;
  private readonly model: string;
  private readonly provider: string;

  constructor(
    private config: ConfigService,
    private tokenBudget: TokenBudgetService,
  ) {
    this.provider = this.config.get('AI_PROVIDER') || 'groq';
    if (this.provider === 'ollama') {
      const url = new URL(this.config.get<string>('OLLAMA_BASE_URL') || 'http://127.0.0.1:11434');
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
        throw new Error('Invalid OLLAMA_BASE_URL');
      }
      this.ollamaUrl = new URL('/api/chat', url).href;
      this.model = this.config.get<string>('AI_MODEL') || 'qwen3:4b-instruct';
      const timeout = Number(this.config.get<string>('OLLAMA_TIMEOUT_MS'));
      if (Number.isInteger(timeout) && timeout >= 1000 && timeout <= 240_000) {
        this.ollamaTimeout = timeout;
      }
      this.logger.log(`Провайдер: ollama | Модель: ${this.model}`);
      return;
    }
    const cfg = PROVIDERS[this.provider] ?? PROVIDERS.groq;
    this.model = this.config.get('AI_MODEL') || cfg.defaultModel;

    const apiKey = this.config.get<string>(cfg.apiKeyEnv);
    if (!apiKey) {
      throw new Error(
        `Не задан ключ ${cfg.apiKeyEnv} для провайдера "${this.provider}". Проверьте .env.`,
      );
    }

    this.client = new OpenAI({
      apiKey,
      ...(cfg.baseURL ? { baseURL: cfg.baseURL } : {}),
    });

    this.logger.log(`Провайдер: ${this.provider} | Модель: ${this.model}`);
  }

  /**
   * Отправляет промпт агенту и возвращает распарсенный AiResponse.
   *
   * Используем JSON mode (`response_format: json_object`) — гарантирует,
   * что модель вернёт валидный JSON без лишнего текста вокруг.
   * Если JSON mode недоступен (редкие кастомные модели), extractJson()
   * достанет объект из произвольного текста как запасной вариант.
   */
  async chat(systemPrompt: string, userPrompt: string, deviceId?: string): Promise<AiResponse> {
    this.logger.debug(`Запрос → ${this.provider}/${this.model}`);

    // Проверяем собственный суточный бюджет ДО обращения к провайдеру —
    // если он уже исчерпан, нет смысла тратить время на сетевой запрос.
    // deviceId включает дополнительный персональный лимит устройства.
    await this.tokenBudget.assertBudgetAvailable(deviceId);

    let rawContent: string;
    let usedTokens: number;

    try {
      if (this.ollamaUrl) {
        ({ content: rawContent, tokens: usedTokens } = await this.chatOllama(
          this.ollamaUrl, systemPrompt, userPrompt,
        ));
      } else {
        const completion = await this.client!.chat.completions.create({
        model: this.model,
        response_format: { type: 'json_object' }, // поддерживается OpenAI, Groq, Mistral
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user',   content: userPrompt },
        ],
        temperature: 0.85, // чуть выше для разнообразия нарратива
        max_tokens: 1800,
      });

        rawContent = completion.choices[0]?.message?.content ?? '';
        usedTokens = completion.usage?.total_tokens ?? 0;
      }
      if (!rawContent) throw new Error('Агент вернул пустой ответ');

      // Учитываем фактически потраченные токены (prompt + completion) в суточном бюджете.
      // Не await'им критично — но ждём, чтобы гарантировать порядок записи при частых запросах.
      await this.tokenBudget.recordUsage(usedTokens, deviceId);
    } catch (error) {
      this.logger.error(`Ошибка API (${this.provider}): ${error.message}`);
      throw error;
    }

    // Парсим JSON; если вокруг есть текст — вырезаем объект
    const response = this.parseResponse(rawContent);

    this.validateResponse(response);
    this.logger.debug(`Шаг ${response.gameState?.currentStep}, finished=${response.finished}`);
    return response;
  }

  private async chatOllama(url: string, system: string, user: string) {
    const signal = AbortSignal.timeout(this.ollamaTimeout);
    try {
      const response = await fetch(url, {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          stream: false,
          think: false,
          format: OLLAMA_QUEST_SCHEMA,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          options: { temperature: 0.4, num_ctx: 4096, num_predict: 1400 },
        }),
      });
      if (!response.ok) {
        throw new BadGatewayException(`Локальная модель недоступна (HTTP ${response.status}).`);
      }
      const result = await response.json() as {
        message?: { content?: string };
        prompt_eval_count?: number;
        eval_count?: number;
      };
      return {
        content: result.message?.content ?? '',
        tokens: (result.prompt_eval_count ?? 0) + (result.eval_count ?? 0),
      };
    } catch (error) {
      if (signal.aborted) {
        throw new GatewayTimeoutException('Локальная модель не успела ответить.');
      }
      if (error instanceof BadGatewayException) throw error;
      throw new BadGatewayException('Не удалось получить ответ от локальной модели.');
    }
  }

  /**
   * Парсит JSON из ответа модели.
   * Если модель завернула JSON в markdown-блок или добавила текст вокруг —
   * находим первый `{` и последний `}` и берём только это.
   */
  private parseResponse(raw: string): AiResponse {
    let text = raw.trim();

    // Убираем ```json ... ``` если модель добавила markdown
    const mdMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (mdMatch) text = mdMatch[1].trim();

    // Если JSON не начинается с { — вырезаем первый объект
    const start = text.indexOf('{');
    const end   = text.lastIndexOf('}');
    if (start !== -1 && end > start) text = text.slice(start, end + 1);

    try {
      return JSON.parse(text) as AiResponse;
    } catch {
      this.logger.error('Не удалось распарсить JSON ответа агента');
      throw new BadGatewayException({ code: 'AI_PARSE_ERROR', message: 'Агент вернул невалидный JSON. Попробуйте ещё раз.' });
    }
  }

  /**
   * Базовая проверка структуры ответа.
   * Защищает от случаев когда модель пропускает обязательные поля.
   */
  private validateResponse(r: AiResponse): void {
    if (!r || typeof r !== 'object' || typeof r.scene !== 'string' || !r.scene.trim()) {
      throw new BadGatewayException({ code: 'AI_PARSE_ERROR', message: 'Агент не вернул поле scene.' });
    }
    if (!Array.isArray(r.choices) || r.choices.some((choice) => typeof choice !== 'string' || !choice.trim())) {
      throw new BadGatewayException({ code: 'AI_PARSE_ERROR', message: 'Агент не вернул поле choices.' });
    }
    const normalizedChoices = r.choices.map((choice) => choice.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('ru'));
    if (new Set(normalizedChoices).size !== normalizedChoices.length) {
      throw new BadGatewayException({ code: 'AI_PARSE_ERROR', message: 'AI вернул повторяющиеся варианты выбора. Попробуйте ещё раз.' });
    }
    const state = r.gameState;
    const stringArray = (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string');
    if (!state || typeof state !== 'object' || Array.isArray(state)
      || !Number.isInteger(state.currentStep) || state.currentStep < 1
      || !Number.isInteger(state.maxSteps) || state.maxSteps < 1
      || !['genre', 'difficulty', 'heroName', 'title', 'worldDescription', 'globalGoal', 'recentSummary']
        .every((key) => typeof state[key] === 'string' && state[key].trim())
      || !Array.isArray(state.characters) || !state.characters.every((character) =>
        character && typeof character === 'object' && ['name', 'role', 'status', 'relation']
          .every((key) => typeof character[key] === 'string'))
      || !stringArray(state.keyEvents) || !stringArray(state.inventory)
      || !state.activeFlags || typeof state.activeFlags !== 'object' || Array.isArray(state.activeFlags)
      || !Object.values(state.activeFlags).every((flag) => typeof flag === 'boolean')) {
      throw new BadGatewayException({ code: 'AI_PARSE_ERROR', message: 'AI вернул некорректное состояние истории. Попробуйте ещё раз.' });
    }
    if (typeof r.finished !== 'boolean' || (r.finished ? r.choices.length !== 0 : r.choices.length !== 3)) {
      throw new BadGatewayException({ code: 'AI_PARSE_ERROR', message: 'AI вернул некорректные варианты выбора. Попробуйте ещё раз.' });
    }
  }
}
