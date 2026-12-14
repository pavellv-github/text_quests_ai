'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MAX_FEEDBACK_LENGTH, saveFeedback, readFeedback } = require('./feedback');

const GENRES = ['Фэнтези', 'Ужасы', 'Детектив', 'Научная фантастика', 'Приключения', 'Постапокалипсис', 'Спорт', 'Историческое фэнтези', 'Мистика', 'Случайный'];
const SIZES = [20, 50, 100, 200, 300];
const DIFFICULTIES = ['Лёгкая', 'Средняя', 'Сложная'];
const nonce = () => crypto.randomBytes(6).toString('hex');

class Store {
  constructor(directory) {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    this.file = path.join(directory, 'state.json');
    try { this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw new Error('Не удалось прочитать состояние бота; сохранённый файл не изменён.');
      this.data = { offset: 0, users: {} };
    }
    if (!this.data.users || !Number.isSafeInteger(this.data.offset)) throw new Error('Некорректный файл состояния бота.');
    // A previous process may have sent a request but died before receiving its result.
    for (const user of Object.values(this.data.users)) {
      if (user.inFlight) { user.uncertain = true; user.inFlight = false; }
    }
    this.save();
  }
  save() {
    const temp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(this.data), { mode: 0o600 });
    fs.renameSync(temp, this.file);
  }
  user(id) {
    const key = String(id);
    if (!this.data.users[key]) {
      this.data.users[key] = { deviceId: crypto.randomUUID(), phase: 'home', game: null };
      this.save();
    }
    return this.data.users[key];
  }
}

class QuestClient {
  constructor(base) {
    const url = new URL(base);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('API_BASE_URL должен быть HTTP(S) адресом API без пути.');
    this.base = url.origin;
  }
  async request(deviceId, route, payload) {
    let res;
    try {
      res = await fetch(this.base + route, {
        method: payload ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', 'x-device-id': deviceId },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
        signal: AbortSignal.timeout(490_000),
      });
    } catch { const error = new Error('Нет ответа от сервера игры.'); error.uncertain = Boolean(payload); throw error; }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(typeof body.message === 'string' ? body.message : `Ошибка сервера (${res.status}).`);
      error.status = res.status;
      // A server-side error may occur after a mutation was committed.
      error.uncertain = Boolean(payload) && (res.status >= 500 || res.status === 409);
      throw error;
    }
    return body;
  }
}

class TelegramClient {
  constructor(token) { this.base = `https://api.telegram.org/bot${token}/`; }
  async call(method, params, timeout = 40_000) {
    const response = await fetch(this.base + method, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(timeout) });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(`Telegram API: ${method} failed (${response.status})`);
    return result.result;
  }
  send(chat, message, keyboard) {
    return this.call('sendMessage', { chat_id: chat, text: message, ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}) });
  }
  async sendWelcomeImage(chat) {
    const form = new FormData();
    form.set('chat_id', String(chat));
    form.set('photo', new Blob([fs.readFileSync(path.join(__dirname, 'assets', 'welcome.jpg'))], { type: 'image/jpeg' }), 'welcome.jpg');
    const response = await fetch(this.base + 'sendPhoto', { method: 'POST', body: form, signal: AbortSignal.timeout(15000) });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error('Не удалось отправить приветственную картинку.');
    return result.result;
  }
}

function splitText(text, max = 3500) {
  const chunks = [];
  while (text.length > max) {
    let cut = text.lastIndexOf('\n', max);
    if (cut < max / 2) cut = text.lastIndexOf(' ', max);
    if (cut < max / 2) cut = max;
    // Avoid splitting UTF-16 surrogate pairs.
    if (cut < text.length && /[\uD800-\uDBFF]/.test(text[cut - 1])) cut -= 1;
    chunks.push(text.slice(0, cut));
    text = text.slice(cut).trimStart();
  }
  if (text) chunks.push(text);
  return chunks;
}

// Пиктограмма — только подпись кнопки: в движок отправляется исходный выбор.
function choiceEmoji(choice) {
  const text = choice.toLowerCase().replace(/ё/g, 'е');
  const rules = [
    [/(поговор|спрос|расспрос|диалог|обратиться|позва|крик|ответи|сказа|убеди|переговор)/u, '💬'],
    [/(атаков|напас|напад|сраж|удар|вступить в бой|дракат|оружи|схватк)/u, '⚔️'],
    [/(спрят|скрыт|укрыт|затаит|притаит)/u, '🤫'],
    [/(убег|сбеж|спастись бегством|отступ|отойти назад)/u, '🏃'],
    [/(осмотр|рассмотр|изуч|исслед|огляд|вгляд|присмотр|провер|внимательн.*посмотр)/u, '🔍'],
    [/(откры|отпер|отпират|ключ|двер|замок)/u, '🔑'],
    [/(магия|маги[юейи]|заклинан|колдов|чар[ыа])/u, '✨'],
    [/(искать|поиск|разыск|отыск|найти)/u, '🔎'],
    [/(взять|поднят|подобр|собрат|полож|использ|предмет|инвентар)/u, '🎒'],
    [/(ждат|подожд|выждат|переждат|остатьс|отдохн)/u, '⏳'],
    [/(идти|пойти|направ|отправ|продолж|следоват|двинут|войти|покинут|двигат)/u, '🚶'],
  ];
  return rules.find(([pattern]) => pattern.test(text))?.[1] ?? '➡️';
}

class QuestBot {
  constructor(store, telegram, api, options = {}) {
    this.store = store; this.telegram = telegram; this.api = api; this.queues = new Map();
    this.progressIntervalMs = options.progressIntervalMs ?? 4000;
    this.feedbackAdminId = String(options.feedbackAdminId ?? process.env.FEEDBACK_ADMIN_ID ?? '');
  }
  async send(chat, message, keyboard) {
    const chunks = splitText(message);
    for (let i = 0; i < chunks.length; i++) await this.telegram.send(chat, chunks[i], i === chunks.length - 1 ? keyboard : undefined);
  }
  menu(user) {
    const buttons = [];
    if (user?.game && !user.game.finished && !user.uncertain && !user.inFlight && Array.isArray(user.game.choices) && user.game.choices.length > 0) {
      buttons.push({ text: 'Продолжить', callback_data: 'menu:continue' });
    }
    buttons.push({ text: 'Мои истории', callback_data: 'menu:history' });
    return [[{ text: 'Новое приключение', callback_data: 'menu:new' }], buttons, [{ text: '💬 Обратная связь', callback_data: 'menu:feedback' }]];
  }
  options(prefix, values) { return values.map((value, i) => [{ text: String(value), callback_data: `${prefix}:${i}` }]); }
  clearSetup(user) { user.phase = 'home'; user.draft = null; user.setupNonce = null; }
  async home(chat, user) { await this.send(chat, 'Zыrk — истории, в которых решаешь ты. Выбери жанр, создай героя и отправляйся в приключение. Каждый выбор влияет на историю.', this.menu(user)); }
  async feedbackStart(chat, user) {
    user.feedback = { mode: 'write' }; this.store.save();
    await this.send(chat, `Напиши отзыв (до ${MAX_FEEDBACK_LENGTH} символов). Он сохранится на сервере и будет доступен владельцу бота.`, [[{ text: 'Отмена', callback_data: 'feedback:cancel' }]]);
  }
  async feedbackList(chat, userId) {
    if (!this.feedbackAdminId || String(userId) !== this.feedbackAdminId) return this.send(chat, 'Команда доступна только владельцу бота.');
    try {
      const records = await readFeedback(path.dirname(this.store.file), 10);
      if (!records.length) return this.send(chat, 'Отзывов пока нет.');
      for (const record of records) await this.send(chat, `📝 ${record.createdAt}\n\n${record.text}`);
    } catch { await this.send(chat, 'Не удалось прочитать отзывы. Попробуй позже.'); }
  }
  async setup(chat, user) {
    // Нельзя возобновлять старую сессию с неизвестным результатом и старыми кнопками.
    if (user.uncertain || user.inFlight) user.game = null;
    user.gameNonce = nonce();
    user.phase = 'name'; user.draft = {}; user.feedback = null; user.uncertain = false; user.inFlight = false; this.store.save();
    await this.send(chat, 'Как зовут героя? Напиши имя — до 50 символов.');
  }
  async showGame(chat, user) {
    if (user.uncertain || user.inFlight) return this.send(chat, 'Результат предыдущего запроса неизвестен. Открой /history, чтобы проверить историю. Для нового приключения отправь /new. Продолжить старую сессию сейчас нельзя.');
    const game = user.game;
    if (!game) return this.send(chat, 'Активного приключения нет. Начни новое через /new.');
    if (user.phase !== 'home') { user.phase = 'home'; this.store.save(); }
    const heading = `${game.title}\nСцена ${game.currentStep} из ${game.totalSteps}\n\n${game.scene}`;
    if (game.finished) return this.send(chat, `${heading}\n\nИстория завершена.`, this.menu(user));
    const keyboard = game.choices.map((choice, index) => [{ text: `${choiceEmoji(choice)} ${choice}`, callback_data: `g:${user.gameNonce}:${index}` }]);
    await this.send(chat, heading, keyboard);
  }
  progress(chat, choice) {
    const opening = ['✨ Зажигаю огни нового приключения…', '📖 Открываю первую страницу истории…', '🗺️ Намечаю путь в неизвестность…'];
    const continuation = ['🔮 Спрашиваю у карт, что тебя ждёт…', '🌙 Прислушиваюсь к шёпоту этой истории…', '🎲 Судьба обдумывает следующий ход…', '🕯️ Заглядываю за поворот сюжета…', '📖 Переворачиваю страницу приключения…'];
    const selected = typeof choice === 'string' ? choice.replace(/\s+/gu, ' ').trim().slice(0, 120) : '';
    const frames = selected ? continuation : opening;
    let frame = Math.floor(Math.random() * frames.length);
    const firstText = selected ? `⏳ Твой выбор: «${selected}». Узнаю, к чему он приведёт…` : frames[frame];
    const showWaitHintAt = Date.now() + 12_000;
    let stopped = false;
    let editing = false;
    let messageId;
    let timer;
    // Progress is best-effort: a slow or unavailable Telegram must not delay the API request.
    const call = (method, params) => Promise.resolve().then(() => this.telegram.call(method, params, 5000)).catch(() => undefined);
    const cleanup = () => {
      if (messageId === undefined) return;
      const id = messageId;
      messageId = undefined;
      void call('deleteMessage', { chat_id: chat, message_id: id });
    };
    const schedule = () => {
      timer = setTimeout(async () => {
        if (stopped) return;
        editing = true;
        frame = (frame + 1) % frames.length;
        const hint = Date.now() >= showWaitHintAt ? '\nЛокальной модели может понадобиться несколько минут.' : '';
        await call('editMessageText', { chat_id: chat, message_id: messageId, text: frames[frame] + hint });
        editing = false;
        if (stopped) cleanup();
        else schedule();
      }, this.progressIntervalMs);
      timer.unref?.();
    };
    void call('sendMessage', { chat_id: chat, text: firstText }).then((message) => {
      if (!Number.isInteger(message?.message_id)) return;
      messageId = message.message_id;
      if (stopped) cleanup();
      else schedule();
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      if (!editing) cleanup();
    };
  }
  async generate(chat, user, route, body) {
    // Persist before sending: after a crash we must never automatically replay a mutation.
    user.inFlight = true; user.uncertain = false; this.store.save();
    const stopProgress = this.progress(chat, route === '/quest/step' ? body.choice : undefined);
    try {
      const result = await this.api.request(user.deviceId, route, body);
      if (!result || typeof result.sessionId !== 'string' || typeof result.scene !== 'string' || !Array.isArray(result.choices) || !Number.isInteger(result.currentStep) || typeof result.finished !== 'boolean') {
        const error = new Error('Сервер вернул неполный ответ.'); error.uncertain = true; throw error;
      }
      stopProgress();
      user.game = result; user.gameNonce = nonce(); user.phase = 'home'; user.inFlight = false; this.store.save();
      await this.showGame(chat, user);
    } catch (error) {
      stopProgress();
      user.inFlight = false; user.uncertain = Boolean(error.uncertain); this.store.save();
      const ending = user.uncertain
        ? ' Результат неизвестен: проверь /history. Повторять этот шаг нельзя; начни новую историю через /new.'
        : ' Попробуй позже. /start — меню.';
      await this.send(chat, `${error.message || 'Не удалось создать историю.'}${ending}`);
    }
  }
  async history(chat, user) {
    try {
      const sessions = await this.api.request(user.deviceId, '/quest/sessions');
      if (!Array.isArray(sessions)) throw new Error('Сервер вернул некорректную историю.');
      if (!sessions.length) return this.send(chat, 'Историй пока нет.', this.menu(user));
      user.historyIds = sessions.map(s => s.id); user.historyNonce = nonce(); this.store.save();
      const buttons = sessions.map((s, i) => [{ text: `${s.title || 'Без названия'} · ${s.currentStep}/${s.totalSteps}`, callback_data: `h:${user.historyNonce}:${i}:0` }]);
      await this.send(chat, 'Последние истории:', buttons);
    } catch (error) { await this.send(chat, error.message || 'Не удалось загрузить истории.'); }
  }
  async historyDetail(chat, user, index, page = 0) {
    const id = user.historyIds?.[index];
    if (!id) return this.send(chat, 'Список устарел. Открой /history ещё раз.');
    try {
      const history = await this.api.request(user.deviceId, `/quest/history/${encodeURIComponent(id)}`);
      if (!Array.isArray(history.steps) || !Number.isInteger(page) || page < 0 || page >= Math.max(1, Math.ceil(history.steps.length / 3))) throw new Error('Страница истории недоступна.');
      const count = Math.max(1, Math.ceil(history.steps.length / 3));
      const steps = history.steps.slice(page * 3, page * 3 + 3);
      const navigation = [];
      if (page > 0) navigation.push({ text: '← Назад', callback_data: `h:${user.historyNonce}:${index}:${page - 1}` });
      if (page + 1 < count) navigation.push({ text: 'Далее →', callback_data: `h:${user.historyNonce}:${index}:${page + 1}` });
      await this.send(chat, `${history.title}\n${history.genre} · ${history.difficulty}\nСтраница ${page + 1} из ${count}\n\n${steps.map(s => `Сцена ${s.stepNumber}\n${s.sceneText}${s.choiceMade ? `\nВыбор: ${s.choiceMade}` : ''}`).join('\n\n')}`, navigation.length ? [navigation] : undefined);
    } catch (error) { await this.send(chat, error.message || 'Не удалось загрузить историю.'); }
  }
  async handle(update) {
    const callback = update.callback_query;
    const message = callback?.message || update.message;
    if (!message || message.chat?.type !== 'private') return;
    const sender = callback?.from || message.from;
    if (!sender || String(sender.id) !== String(message.chat.id)) return;
    const chat = message.chat.id;
    const user = this.store.user(sender.id);
    if (callback) {
      const data = callback.data || '';
      if (data === 'menu:new') return this.setup(chat, user);
      if (data === 'menu:continue') { user.feedback = null; this.store.save(); return this.showGame(chat, user); }
      if (data === 'menu:history') { user.feedback = null; this.store.save(); return this.history(chat, user); }
      if (data === 'menu:feedback') return this.feedbackStart(chat, user);
      if (data === 'feedback:cancel') {
        user.feedback = null; this.clearSetup(user); this.store.save();
        await this.send(chat, 'Отзыв отменён.'); return this.home(chat, user);
      }
      if (data.startsWith('feedback:send:')) {
        if (user.feedback?.mode !== 'confirm' || data !== `feedback:send:${user.feedback.nonce}`) return this.send(chat, 'Эта кнопка устарела. Открой /feedback заново.');
        try { await saveFeedback(path.dirname(this.store.file), user.feedback.text); }
        catch { return this.send(chat, 'Не удалось сохранить отзыв. Попробуй отправить ещё раз.'); }
        user.feedback = null; this.clearSetup(user); this.store.save();
        await this.send(chat, 'Спасибо! Отзыв сохранён.'); return this.home(chat, user);
      }
      const [kind, token, rawIndex, rawPage] = data.split(':');
      const index = Number(rawIndex);
      if (!Number.isInteger(index) || index < 0) return;
      if (kind === 'g') {
        if (user.feedback || user.phase !== 'home' || user.uncertain || user.inFlight || !user.game || user.game.finished || token !== user.gameNonce || index >= user.game.choices.length) return this.send(chat, 'Эта кнопка устарела. Отправь /continue или /history.');
        return this.generate(chat, user, '/quest/step', { sessionId: user.game.sessionId, choice: user.game.choices[index], stepNumber: user.game.currentStep });
      }
      if (kind === 'h') return token === user.historyNonce ? this.historyDetail(chat, user, index, Number(rawPage)) : this.send(chat, 'Список устарел. Открой /history.');
      if (kind !== 's' || token !== user.setupNonce) return;
      if (user.phase === 'genre' && index < GENRES.length) {
        user.draft.genre = GENRES[index]; user.phase = 'difficulty'; user.setupNonce = nonce(); this.store.save();
        return this.send(chat, 'Выбери сложность:', this.options(`s:${user.setupNonce}`, DIFFICULTIES));
      }
      if (user.phase === 'difficulty' && index < DIFFICULTIES.length) {
        user.draft.difficulty = DIFFICULTIES[index]; user.phase = 'size'; user.setupNonce = nonce(); this.store.save();
        return this.send(chat, 'Выбери количество сцен:', this.options(`s:${user.setupNonce}`, SIZES));
      }
      if (user.phase === 'size' && index < SIZES.length) {
        user.draft.totalSteps = SIZES[index]; user.phase = 'home'; this.store.save();
        return this.generate(chat, user, '/quest/create', user.draft);
      }
      return this.send(chat, 'Эта кнопка устарела. Отправь /new, чтобы начать заново.');
    }
    const value = typeof message.text === 'string' ? message.text.trim() : '';
    const command = value.split(/\s/)[0].split('@')[0].toLowerCase();
    if (command === '/feedback') return this.feedbackStart(chat, user);
    if (command === '/feedbacks') return this.feedbackList(chat, sender.id);
    if (command === '/start' || command === '/help') {
      user.feedback = null; this.clearSetup(user); this.store.save();
      if (command === '/start' && typeof this.telegram.sendWelcomeImage === 'function') await this.telegram.sendWelcomeImage(chat).catch(() => {});
      return this.home(chat, user);
    }
    if (command === '/new') return this.setup(chat, user);
    if (command === '/continue') { user.feedback = null; this.store.save(); return this.showGame(chat, user); }
    if (command === '/history') { user.feedback = null; this.store.save(); return this.history(chat, user); }
    if (user.feedback?.mode === 'write') {
      if (!value || Array.from(value).length > MAX_FEEDBACK_LENGTH || value.startsWith('/')) return this.send(chat, `Напиши отзыв от 1 до ${MAX_FEEDBACK_LENGTH} символов.`);
      user.feedback = { mode: 'confirm', text: value, nonce: nonce() }; this.store.save();
      return this.send(chat, `Твой отзыв:\n\n${value}\n\nСохранить для владельца бота?`, [[{ text: 'Отправить', callback_data: `feedback:send:${user.feedback.nonce}` }, { text: 'Отмена', callback_data: 'feedback:cancel' }]]);
    }
    if (user.phase === 'name') {
      if (!value || Array.from(value).length > 50 || value.startsWith('/')) return this.send(chat, 'Напиши имя героя: от 1 до 50 символов.');
      user.draft.heroName = value; user.phase = 'genre'; user.setupNonce = nonce(); this.store.save();
      return this.send(chat, 'Выбери жанр:', this.options(`s:${user.setupNonce}`, GENRES));
    }
    await this.home(chat, user);
  }
  dispatch(update) {
    if (update.callback_query) this.telegram.call('answerCallbackQuery', { callback_query_id: update.callback_query.id }).catch(() => {});
    const id = update.callback_query?.from?.id || update.message?.from?.id;
    if (!id) return;
    const previous = this.queues.get(id) || Promise.resolve();
    const next = previous.catch(() => {}).then(() => this.handle(update)).catch(() => console.error('Ошибка обработки обновления Telegram.'));
    this.queues.set(id, next);
    next.finally(() => { if (this.queues.get(id) === next) this.queues.delete(id); });
  }
  async poll() {
    for (;;) {
      try {
        const updates = await this.telegram.call('getUpdates', { offset: this.store.data.offset, timeout: 25, allowed_updates: ['message', 'callback_query'] });
        for (const update of updates) {
          if (!Number.isSafeInteger(update.update_id) || update.update_id < this.store.data.offset) continue;
          this.store.data.offset = update.update_id + 1; this.store.save();
          this.dispatch(update);
        }
      } catch { console.error('Не удалось получить обновления Telegram. Повтор через 5 секунд.'); await new Promise(resolve => setTimeout(resolve, 5000)); }
    }
  }
}

if (require.main === module) {
  const token = process.env.BOT_TOKEN;
  if (!token) throw new Error('Укажите BOT_TOKEN.');
  const store = new Store(process.env.DATA_DIR || path.join(__dirname, 'data'));
  const api = new QuestClient(process.env.API_BASE_URL || 'http://127.0.0.1:3000');
  new QuestBot(store, new TelegramClient(token), api).poll();
}
module.exports = { Store, QuestClient, QuestBot, splitText };
