'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store, QuestBot, splitText } = require('./bot');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zyrk-bot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir);
  const messages = [];
  const telegram = { send: async (...args) => { messages.push(args); }, call: async () => ({}) };
  return { dir, store, messages, telegram };
}
const message = (text, id = 123) => ({ message: { chat: { id, type: 'private' }, from: { id }, text } });
const callback = (data, id = 123) => ({ callback_query: { id: 'callback', data, from: { id }, message: { chat: { id, type: 'private' } } } });
const result = (step = 1) => ({ sessionId: 'session', title: 'История', scene: `Сцена ${step}`, choices: ['Идти', 'Ждать', 'Позвать'], currentStep: step, totalSteps: 20, finished: false });

test('start sends a welcome image and still shows the menu if image delivery fails', async t => {
  const { store, messages, telegram } = fixture(t);
  let images = 0;
  telegram.sendWelcomeImage = async () => { images++; throw new Error('unavailable'); };
  const bot = new QuestBot(store, telegram, {});
  await bot.handle(message('/start'));
  assert.equal(images, 1);
  assert.match(messages.at(-1)[1], /Zыrk/);
  await bot.handle(message('/help'));
  assert.equal(images, 1);
});

test('returning to the menu cancels an unfinished setup', async t => {
  const { store, messages, telegram } = fixture(t);
  const bot = new QuestBot(store, telegram, {});
  for (const command of ['/start', '/help']) {
    await bot.handle(message('/new'));
    await bot.handle(message(command));
    await bot.handle(message('Привет'));
    assert.equal(store.user(123).phase, 'home');
    assert.equal(store.user(123).draft, null);
    assert.match(messages.at(-1)[1], /Zыrk/);
    assert.notEqual(messages.at(-1)[1], 'Выбери жанр:');
  }
});

test('feedback is confirmed before saving and only the owner can read it', async t => {
  const { dir, store, messages, telegram } = fixture(t);
  const bot = new QuestBot(store, telegram, {}, { feedbackAdminId: '123' });
  await bot.handle(message('/feedback', 456));
  await bot.handle(message('Интересная история!', 456));
  assert.equal(fs.existsSync(path.join(dir, 'feedback.jsonl')), false);
  const token = store.user(456).feedback.nonce;
  await bot.handle(callback(`feedback:send:${token}`, 456));
  await bot.handle(callback(`feedback:send:${token}`, 456));
  assert.equal(fs.readFileSync(path.join(dir, 'feedback.jsonl'), 'utf8').trim().split('\n').length, 1);
  await bot.handle(message('/feedbacks', 456));
  assert.match(messages.at(-1)[1], /только владельцу/);
  await bot.handle(message('/feedbacks', 123));
  assert.match(messages.at(-1)[1], /Интересная история!/);
});

test('cancelled feedback is not saved and an active game can continue', async t => {
  const { dir, store, telegram } = fixture(t);
  const user = store.user(123); user.game = result(); user.gameNonce = 'testnonce'; store.save();
  const bot = new QuestBot(store, telegram, {});
  await bot.handle(message('/feedback'));
  await bot.handle(message('Не отправлять'));
  await bot.handle(callback('feedback:cancel'));
  assert.equal(fs.existsSync(path.join(dir, 'feedback.jsonl')), false);
  assert.equal(user.game.sessionId, 'session');
  assert.equal(user.feedback, null);
});

test('finishing feedback during setup returns to the menu and preserves the active game', async t => {
  const { store, messages, telegram } = fixture(t);
  const bot = new QuestBot(store, telegram, {});
  const user = store.user(123); user.game = result(); user.gameNonce = 'testnonce';
  for (const action of ['cancel', 'send']) {
    await bot.handle(message('/new'));
    await bot.handle(message('/feedback'));
    if (action === 'send') await bot.handle(message('Тестовый отзыв'));
    await bot.handle(callback(action === 'cancel' ? 'feedback:cancel' : `feedback:send:${user.feedback.nonce}`));
    await bot.handle(message('Привет'));
    assert.equal(user.phase, 'home');
    assert.equal(user.draft, null);
    assert.equal(user.game.sessionId, 'session');
    assert.notEqual(messages.at(-1)[1], 'Выбери жанр:');
    await bot.handle(message('/continue'));
    assert.match(messages.at(-1)[1], /Сцена 1/);
  }
});

test('setup and quest step use a persistent user ID and reject stale callbacks', async t => {
  const { dir, store, messages, telegram } = fixture(t);
  const requests = [];
  const api = { request: async (id, route, body) => { requests.push({ id, route, body }); return result(route.endsWith('step') ? 2 : 1); } };
  const bot = new QuestBot(store, telegram, api);
  await bot.handle(message('/new'));
  await bot.handle(message('Павел'));
  let user = store.user(123);
  await bot.handle(callback(`s:${user.setupNonce}:0`));
  await bot.handle(callback(`s:${user.setupNonce}:1`));
  await bot.handle(callback(`s:${user.setupNonce}:0`));
  assert.equal(requests[0].route, '/quest/create');
  assert.deepEqual(requests[0].body, { heroName: 'Павел', genre: 'Фэнтези', difficulty: 'Средняя', totalSteps: 20 });
  const old = `g:${user.gameNonce}:0`;
  await bot.handle(callback(old));
  await bot.handle(callback(old));
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1].body, { sessionId: 'session', choice: 'Идти', stepNumber: 1 });
  assert.equal(requests[0].id, requests[1].id);
  assert.notEqual(store.user(123).deviceId, store.user(456).deviceId);
  const reloaded = new Store(dir);
  assert.equal(reloaded.user(123).deviceId, user.deviceId);
  assert.equal(reloaded.user(123).game.currentStep, 2);
  assert.ok(messages.some(([, text]) => text.includes('устарела')));
});

test('menu offers continuation only for an available unfinished adventure', async t => {
  const { store, messages, telegram } = fixture(t);
  const bot = new QuestBot(store, telegram, { request: async () => [] });
  const buttons = () => messages.at(-1)[2].flat().map(button => button.callback_data);
  const user = store.user(123);
  await bot.handle(message('/start'));
  assert.ok(!buttons().includes('menu:continue'));
  user.game = result();
  await bot.handle(message('/start'));
  assert.ok(buttons().includes('menu:continue'));
  user.uncertain = true;
  await bot.handle(message('/start'));
  assert.ok(!buttons().includes('menu:continue'));
  user.uncertain = false; user.inFlight = true;
  await bot.handle(message('/start'));
  assert.ok(!buttons().includes('menu:continue'));
  user.inFlight = false; user.game = { ...result(), finished: true, choices: [] };
  await bot.handle(message('/start'));
  assert.ok(!buttons().includes('menu:continue'));
  await bot.showGame(123, user);
  assert.ok(!buttons().includes('menu:continue'));
  user.game = result();
  await bot.handle(message('/history'));
  assert.ok(buttons().includes('menu:continue'));
});

test('choice buttons carry relevant icons without changing the submitted choice', async t => {
  const { store, messages, telegram } = fixture(t);
  const requests = [];
  const bot = new QuestBot(store, telegram, { request: async (...args) => { requests.push(args); return result(2); } });
  const user = store.user(123);
  user.game = { ...result(), choices: ['Поговорить с путником', 'Осмотреть дверь', 'Идти в лес'] };
  user.gameNonce = 'aabbcc';
  await bot.showGame(123, user);
  const choices = messages.at(-1)[2].flat();
  assert.deepEqual(choices.map(button => button.text), ['💬 Поговорить с путником', '🔍 Осмотреть дверь', '🚶 Идти в лес']);
  await bot.handle(callback(choices[0].callback_data));
  assert.equal(requests[0][2].choice, 'Поговорить с путником');
});

test('starting a new setup invalidates old choice buttons while preserving a resumable game', async t => {
  const { store, telegram } = fixture(t);
  const requests = [];
  const bot = new QuestBot(store, telegram, { request: async (...args) => { requests.push(args); return result(2); } });
  const user = store.user(123);
  user.game = result(); user.gameNonce = 'aabbcc';
  await bot.handle(message('/new'));
  await bot.handle(callback('g:aabbcc:0'));
  assert.equal(requests.length, 0);
  await bot.handle(message('/continue'));
  await bot.handle(callback(`g:${user.gameNonce}:0`));
  assert.equal(requests.length, 1);
  assert.equal(requests[0][2].choice, 'Идти');

  user.uncertain = true;
  await bot.handle(message('/new'));
  assert.equal(user.game, null);
});

test('uncertain mutations are never retried, including after process restart', async t => {
  const { dir, store, telegram } = fixture(t);
  const user = store.user(123);
  user.game = result(); user.gameNonce = 'aabbcc'; store.save();
  let calls = 0;
  const bot = new QuestBot(store, telegram, { request: async () => { calls++; const e = new Error('timeout'); e.uncertain = true; throw e; } });
  await bot.handle(callback('g:aabbcc:0'));
  await bot.handle(callback('g:aabbcc:0'));
  assert.equal(calls, 1);
  assert.equal(user.uncertain, true);
  user.inFlight = true; user.uncertain = false; store.save();
  const restored = new Store(dir);
  assert.equal(restored.user(123).uncertain, true);
  assert.equal(restored.user(123).inFlight, false);
});

test('private chats only and long scenes are split without breaking emoji', async t => {
  const { store, telegram, messages } = fixture(t);
  const bot = new QuestBot(store, telegram, { request: async () => { throw Error('unexpected'); } });
  await bot.handle({ message: { chat: { id: -10, type: 'group' }, from: { id: 123 }, text: '/start' } });
  assert.equal(messages.length, 0);
  const source = `${'a'.repeat(3499)}😀${'b'.repeat(100)}`;
  const chunks = splitText(source);
  assert.equal(chunks.join(''), source);
  assert.ok(chunks.every(part => part.length <= 3500));
});

test('history is paginated without automatically sending a long story', async t => {
  const { store, messages, telegram } = fixture(t);
  const api = { request: async (_id, route) => route === '/quest/sessions'
    ? [{ id: 'one', title: 'История', currentStep: 10, totalSteps: 20 }]
    : { title: 'История', genre: 'Фэнтези', difficulty: 'Средняя', steps: Array.from({ length: 10 }, (_, i) => ({ stepNumber: i + 1, sceneText: `Текст ${i + 1}` })) } };
  const bot = new QuestBot(store, telegram, api);
  await bot.handle(message('/history'));
  const user = store.user(123);
  await bot.handle(callback(`h:${user.historyNonce}:0:0`));
  assert.match(messages.at(-1)[1], /Страница 1 из 4/);
  assert.doesNotMatch(messages.at(-1)[1], /Сцена 4/);
  await bot.handle(callback(`h:${user.historyNonce}:0:1`));
  assert.match(messages.at(-1)[1], /Сцена 4/);
});

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test('continuation confirms the choice immediately and shows the wait hint from 12 seconds', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const { store, telegram } = fixture(t);
  const calls = [];
  telegram.call = async (method, params) => {
    calls.push({ method, params });
    return method === 'sendMessage' ? { message_id: 42 } : true;
  };
  const bot = new QuestBot(store, telegram, {});
  const stop = bot.progress(123, 'Открыть дверь');
  await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'sendMessage');
  assert.match(calls[0].params.text, /«Открыть дверь»/);
  assert.doesNotMatch(calls[0].params.text, /несколько минут/);
  for (const seconds of [4, 8, 12, 16]) {
    const previousCount = calls.length;
    t.mock.timers.tick(4000);
    await flush();
    assert.equal(calls.length, previousCount + 1);
    const { method, params } = calls.at(-1);
    assert.equal(method, 'editMessageText');
    assert.notEqual(params.text, calls.at(-2).params.text);
    assert.equal(params.text.includes('несколько минут'), seconds >= 12);
  }
  stop();
});

test('progress edits one message without overlapping and stops after the API responds', async t => {
  const { store, messages, telegram } = fixture(t);
  const calls = [];
  let finishEdit;
  let finishRequest;
  telegram.call = async (method, params) => {
    calls.push({ method, params });
    if (method === 'sendMessage') return { message_id: 42 };
    if (method === 'editMessageText') return new Promise(resolve => { finishEdit = resolve; });
    return true;
  };
  const bot = new QuestBot(store, telegram, { request: () => new Promise(resolve => { finishRequest = resolve; }) }, { progressIntervalMs: 10 });
  const user = store.user(123);
  const run = bot.generate(123, user, '/quest/create', {});
  await delay(50);
  assert.equal(calls.filter(item => item.method === 'editMessageText').length, 1);
  assert.equal(calls.find(item => item.method === 'editMessageText').params.message_id, 42);
  finishRequest(result());
  await run;
  assert.equal(user.game.currentStep, 1);
  assert.ok(messages.some(([, text]) => text.includes('Сцена 1')));
  assert.equal(calls.filter(item => item.method === 'deleteMessage').length, 0);
  finishEdit(true);
  await delay(30);
  assert.equal(calls.filter(item => item.method === 'deleteMessage').length, 1);
  assert.equal(calls.filter(item => item.method === 'editMessageText').length, 1);
});

test('progress is removed on API error and failures in Telegram do not prevent generation', async t => {
  const { store, telegram } = fixture(t);
  const calls = [];
  telegram.call = async method => { calls.push(method); if (method === 'sendMessage') return { message_id: 7 }; return true; };
  const user = store.user(123);
  const bot = new QuestBot(store, telegram, { request: async () => { await delay(1); throw new Error('Сбой'); } }, { progressIntervalMs: 10 });
  await bot.generate(123, user, '/quest/create', {});
  await delay(5);
  assert.deepEqual(calls, ['sendMessage', 'deleteMessage']);
  assert.equal(user.inFlight, false);

  let callsToApi = 0;
  telegram.call = async () => { throw new Error('Telegram unavailable'); };
  const bot2 = new QuestBot(store, telegram, { request: async () => { callsToApi++; return result(); } });
  await bot2.generate(123, user, '/quest/create', {});
  assert.equal(callsToApi, 1);
  assert.equal(user.game.currentStep, 1);
  assert.equal(user.uncertain, false);
});

test('a late progress message is removed even if generation has already finished', async t => {
  const { store, telegram } = fixture(t);
  let finishSend;
  const methods = [];
  telegram.call = (method) => {
    methods.push(method);
    if (method === 'sendMessage') return new Promise(resolve => { finishSend = resolve; });
    return Promise.resolve(true);
  };
  const bot = new QuestBot(store, telegram, { request: async () => result() });
  await bot.generate(123, store.user(123), '/quest/create', {});
  finishSend({ message_id: 1 });
  await delay(5);
  assert.deepEqual(methods, ['sendMessage', 'deleteMessage']);
});
