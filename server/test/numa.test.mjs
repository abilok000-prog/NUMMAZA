// Numa на Gemini: авторизация, нет ключа, разбор ответа, лимит на пользователя.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../db.js';
import { createApp } from '../app.js';
import { parseAnswer, parseChat, buildPrompt } from '../routes/numa.js';

const calls = [];
const ANSWER = '{"lead":"Траты в норме","facts":["Кафе: 12 000 ₸","Такси: 5 000 ₸"],"next":"Отложите 10 000 ₸ на цель"}';
const aiFetch = async (url, init) => {
  const body = JSON.parse(init.body);
  calls.push({ url, init, body });
  const q = body.contents ? body.contents[0].parts[0].text : body.messages[1].content;
  if (q.includes('устарела') && url.includes('gemini-test')) return new Response('no longer available', { status: 404 });
  if (q.includes('сломай')) return new Response('boom', { status: 500 });
  if (url.includes('groq.com')) return Response.json({ choices: [{ message: { role: 'assistant', content: ANSWER } }] });
  return Response.json({ candidates: [{ content: { parts: [{ text: ANSWER }] } }] });
};

let db, s1, s2, s3, base, baseOff, baseGroq;
before(async () => {
  db = await openDb({ pglite: true });
  s1 = createApp(db, { authLimit: 1000, ai: { groqKey: '', apiKey: 'TEST-KEY', model: 'gemini-test', fetch: aiFetch } }).listen(0);
  s2 = createApp(db, { authLimit: 1000, ai: { groqKey: '', apiKey: '' } }).listen(0);
  s3 = createApp(db, { authLimit: 1000, ai: { groqKey: 'GROQ-TEST', groqModel: 'llama-test', apiKey: 'TEST-KEY', fetch: aiFetch } }).listen(0);
  base = `http://127.0.0.1:${s1.address().port}`;
  baseOff = `http://127.0.0.1:${s2.address().port}`;
  baseGroq = `http://127.0.0.1:${s3.address().port}`;
});
after(async () => { s1.close(); s2.close(); s3.close(); await db.close(); });

async function call(b, method, path, body, token) {
  const res = await fetch(b + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

test('Numa: статус, авторизация, нет ключа', async () => {
  assert.deepEqual((await call(base, 'GET', '/api/numa/status')).body, { ai: true, provider: 'gemini' });
  assert.deepEqual((await call(baseGroq, 'GET', '/api/numa/status')).body, { ai: true, provider: 'groq' });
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
  assert.equal(r.body.by, 'Gemini');
  const c = calls.at(-1);
  assert.match(c.url, /models\/gemini-test:generateContent$/);
  assert.equal(c.init.headers['x-goog-api-key'], 'TEST-KEY');
  assert.match(c.body.systemInstruction.parts[0].text, /казахском/);
  assert.match(c.body.contents[0].parts[0].text, /қазақ тілінде/);
  assert.match(c.body.contents[0].parts[0].text, /"spent":50000/);
  assert.equal((await call(base, 'POST', '/api/numa', { q: 'сломай' }, u.accessToken)).status, 502);
});

test('Numa: Groq, если задан его ключ', async () => {
  const u = (await call(baseGroq, 'POST', '/api/auth/register', { name: 'Асель', login: '+77010000004', password: 'nummaza2026' })).body;
  const r = await call(baseGroq, 'POST', '/api/numa', { q: 'что выгоднее — ипотека или аренда?', lang: 'ru', ctx: { spent: 1000 } }, u.accessToken);
  assert.equal(r.status, 200);
  assert.equal(r.body.lead, 'Траты в норме');
  assert.equal(r.body.by, 'Groq');
  const c = calls.at(-1);
  assert.equal(c.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(c.init.headers.Authorization, 'Bearer GROQ-TEST');
  assert.equal(c.body.model, 'llama-test');
  assert.deepEqual(c.body.response_format, { type: 'json_object' });
  assert.match(c.body.messages[0].content, /русском/);
  assert.match(c.body.messages[1].content, /"spent":1000/);
  assert.match(c.body.messages[1].content, /Отвечай только на русском языке\.$/);
  assert.equal((await call(baseGroq, 'POST', '/api/numa', { q: 'сломай' }, u.accessToken)).status, 502);
  assert.equal(parseChat({}), null);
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

test('Numa: модель Gemini убрали — отвечает запасная; общий лимит на сутки', async () => {
  const u = (await call(base, 'POST', '/api/auth/register', { name: 'Дана', login: '+77010000009', password: 'nummaza2026' })).body;
  const r = await call(base, 'POST', '/api/numa', { q: 'модель устарела?' }, u.accessToken);
  assert.equal(r.status, 200);
  assert.match(calls.at(-1).url, /gemini-flash-lite-latest/);
  const s = createApp(db, { authLimit: 1000, ai: { groqKey: '', apiKey: 'K', dailyLimit: 1, fetch: aiFetch } }).listen(0);
  const b = `http://127.0.0.1:${s.address().port}`;
  assert.equal((await call(b, 'POST', '/api/numa', { q: 'раз' }, u.accessToken)).status, 200);
  assert.deepEqual((await call(b, 'POST', '/api/numa', { q: 'два' }, u.accessToken)).body, { error: 'ai_limit' });
  s.close();
});

test('Старый APK не может зарегистрироваться, пока не обновится (иначе сотрёт траты на телефоне)', async () => {
  const reg = (body) => fetch(base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'null' }, body: JSON.stringify(body) });
  const me = { name: 'Нур', login: '+77010000010', password: 'nummaza2026' };
  assert.equal((await reg(me)).status, 426);
  assert.equal((await reg({ ...me, v: 2 })).status, 201);
});
