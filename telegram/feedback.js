'use strict';

const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');

const MAX_FEEDBACK_LENGTH = 2000;

/** Save feedback locally; user identity is not included by default. */
async function saveFeedback(directory, text) {
  if (typeof text !== 'string') throw new TypeError('Отзыв должен содержать текст.');
  const content = text.trim();
  if (!content || Array.from(content).length > MAX_FEEDBACK_LENGTH) {
    throw new RangeError(`Напиши отзыв длиной от 1 до ${MAX_FEEDBACK_LENGTH} символов.`);
  }
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, 'feedback.jsonl');
  const handle = await fs.open(file, constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | (constants.O_NOFOLLOW || 0), 0o600);
  try {
    await handle.chmod(0o600);
    await handle.writeFile(`${JSON.stringify({ createdAt: new Date().toISOString(), text: content })}\n`, 'utf8');
  } finally {
    await handle.close();
  }
}

/** Return up to 50 most recent records, newest first. */
async function readFeedback(directory, limit = 10) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new RangeError('Некорректное число отзывов.');
  let content;
  try {
    content = await fs.readFile(path.join(directory, 'feedback.jsonl'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  return content.split('\n').filter(Boolean).slice(-limit).reverse().map(JSON.parse);
}

module.exports = { MAX_FEEDBACK_LENGTH, saveFeedback, readFeedback };
