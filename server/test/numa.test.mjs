// Numa на Gemini: авторизация, нет ключа, разбор ответа, лимит на пользователя.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../db.js';
import { createApp } from '../app.js';
import { parseAnswer, buildPrompt } from '../routes/numa.js';

const calls = [];
const aiFetch = async (url, init) => {
  calls.push({ url, init, body: JSON.parse(init.body) });
  const q = calls.at(-1).body.contents[0].parts[0].text;
  if (q.includes('сломай')) return new Response('boom', { status: 500 });
  return Response.json({ candidates: [{ content: { parts: [{ text: '{"lead":"Траты в норме","facts":["Кафе: 12 000 ₸","Такси: 5 000 ₸"],"next":"Отложите 10 000 ₸ на цель"}' }] } }] });
};

let db, s1, s2, base, baseOff;
before(async () => {
  db = await openDb({ pglite: true });
  s1 = createApp(db, { authLimit: 1000, ai: { apiKey: 'TEST-KEY', model: 'gemini-test', fetch: aiFetch } }).listen(0);
  s2 = createApp(db, { authLimit: 1000, ai: { apiKey: '' } }).listen(0);
  base = `http://127.0.0.1:${s1.address().port}`;
  baseOff = `http://127.0.0.1:${s2.address().port}`;
});
after(async () => { s1.close(); s2.close(); await db.close(); });

async function call(b, method, path, body, token) {
  const res = await fetch(b + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

test('Numa: статус, авторизация, нет ключа', async () => {
  assert.deepEqual((await call(base, 'GET', '/api/numa/status')).body, { ai: true });
  assert.deepEqual((await call(baseOff, 'GET', '/api/numa/status')).body, { ai: false });
  assert.equal((await call(base, 'POST', '/api/numa', { q: 'привет' })).status, 401);
  const u = (await call(base, 'POST', '/api/auth/register', { name: 'Айдана', login: '+77010000001', password: 'nummaza2026' })).body;
  assert.equal((await call(baseOff, 'POST', '/api/numa', { q: 'привет' }, u.accessToken)).status, 503);
  assert.equal((await call(base, 'POST', '/api/numa', { q: '' }, u.accessToken)).status, 400);
  assert.equal((await call(base, 'POST', '/api/numa', { q: 'x', ctx: { big: 'a'.repeat(5000) } }, u.accessToken)).status, 400);
});

test('Numa: ответ Gemini разобран, ключ в заголовке, сводка в запросе', async () => {
  const u = (await call(base, 'POST', '/api/auth/register', { name: 'Ерлан', login: '+77010000002', password: 'nummaza2026' })).body;
  const r = await call(base, 'POST', '/api/numa', { q: 'как мне меньше тратить?', lang: 'kk', ctx: { spent: 50000 } }, u.accessToken);
  assert.equal(r.status, 200);
  assert.equal(r.body.lead, 'Траты в норме');
  assert.equal(r.body.facts.length, 2);
  const c = calls.at(-1);
  assert.match(c.url, /models\/gemini-test:generateContent$/);
  assert.equal(c.init.headers['x-goog-api-key'], 'TEST-KEY');
  assert.match(c.body.systemInstruction.parts[0].text, /казахском/);
  assert.match(c.body.contents[0].parts[0].text, /"spent":50000/);
  assert.equal((await call(base, 'POST', '/api/numa', { q: 'сломай' }, u.accessToken)).status, 502);
});

test('Numa: лимит 30 запросов на пользователя', async () => {
  const u = (await call(base, 'POST', '/api/auth/register', { name: 'Дана', login: '+77010000003', password: 'nummaza2026' })).body;
  let last = 0;
  for (let i = 0; i < 31; i++) last = (await call(base, 'POST', '/api/numa', { q: 'вопрос ' + i }, u.accessToken)).status;
  assert.equal(last, 429);
});

test('Numa: разбор необычных ответов', () => {
  assert.equal(parseAnswer({}), null);
  assert.deepEqual(parseAnswer({ candidates: [{ content: { parts: [{ text: 'Просто текст' }] } }] }), { lead: 'Просто текст', facts: [], next: '' });
  assert.equal(parseAnswer({ candidates: [{ content: { parts: [{ text: '```json\n{"lead":"Ок","facts":[1,"a","b","c","d"]}\n```' }] } }] }).facts.length, 3);
  assert.match(buildPrompt('q', 'xx').systemInstruction.parts[0].text, /русском/);
});
