'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { saveFeedback, readFeedback } = require('./feedback');

async function temporaryDirectory(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'zyrk-feedback-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return directory;
}

test('stores private JSONL records without identity and reads latest first', async (t) => {
  const dir = await temporaryDirectory(t);
  assert.deepEqual(await readFeedback(dir), []);
  await saveFeedback(dir, '  Отличная игра\nСпасибо!  ');
  await saveFeedback(dir, 'Ещё отзыв');
  const file = path.join(dir, 'feedback.jsonl');
  const lines = (await fs.readFile(file, 'utf8')).trimEnd().split('\n').map(JSON.parse);
  assert.equal(lines.length, 2);
  assert.deepEqual(Object.keys(lines[0]).sort(), ['createdAt', 'text']);
  assert.equal(lines[0].text, 'Отличная игра\nСпасибо!');
  assert.ok(!Number.isNaN(Date.parse(lines[0].createdAt)));
  assert.equal((await fs.stat(file)).mode & 0o777, 0o600);
  assert.deepEqual((await readFeedback(dir, 1)).map(r => r.text), ['Ещё отзыв']);
  assert.deepEqual((await readFeedback(dir)).map(r => r.text), ['Ещё отзыв', 'Отличная игра\nСпасибо!']);
});

test('rejects invalid feedback and record limits', async (t) => {
  const dir = await temporaryDirectory(t);
  await assert.rejects(saveFeedback(dir, '  '), RangeError);
  await assert.rejects(saveFeedback(dir, '🐈'.repeat(2001)), RangeError);
  await assert.rejects(saveFeedback(dir, null), TypeError);
  await assert.rejects(readFeedback(dir, 51), RangeError);
  await assert.rejects(fs.stat(path.join(dir, 'feedback.jsonl')), { code: 'ENOENT' });
});
