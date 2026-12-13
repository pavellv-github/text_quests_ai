'use strict';

// Одноразовая загрузка логотипа заставки. Токен передаётся только в BOT_TOKEN.
const { readFile } = require('node:fs/promises');
const path = require('node:path');

async function main() {
  const token = process.env.BOT_TOKEN;
  if (!token) throw new Error('Укажите BOT_TOKEN в окружении.');
  const image = await readFile(path.join(__dirname, 'assets', 'avatar.jpg'));
  const form = new FormData();
  form.set('photo', JSON.stringify({ type: 'static', photo: 'attach://image' }));
  form.set('image', new Blob([image], { type: 'image/jpeg' }), 'avatar.jpg');
  let response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/setMyProfilePhoto`, {
      method: 'POST', body: form, signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error('Не удалось связаться с Telegram.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.ok !== true || result.result !== true) {
    throw new Error(`Telegram не принял аватар (HTTP ${response.status}).`);
  }
  console.log('Аватар бота обновлён.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
