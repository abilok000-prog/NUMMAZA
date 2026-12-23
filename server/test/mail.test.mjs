// Отправка писем: Brevo, Gmail через Apps Script, режим без настроек и сам скрипт docs/gmail-script.gs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createMailer, resetEmail } from '../mail.js';

const URL_OK = 'https://script.google.com/macros/s/AKfy_test-1/exec';
const GMAIL = { GMAIL_SCRIPT_URL: URL_OK, GMAIL_SCRIPT_SECRET: 's3cret-key' };
const BREVO = { BREVO_API_KEY: 'k', MAIL_FROM: 'a@b.kz' };
const mail = { to: 'user@mail.kz', ...resetEmail('ru', 'Айдана', '123456') };

async function quiet(fn) {
  const { log, error } = console;
  const lines = [];
  console.log = console.error = (...a) => lines.push(a.join(' '));
  try { await fn(); } finally { console.log = log; console.error = error; }
  return lines.join('\n');
}

// Настоящий скрипт с подставными службами Google
function script({ secret = 's3cret-key', quota = 100, fail = '' } = {}) {
  const props = secret ? { SECRET: secret } : {};
  const sent = [];
  const logs = [];
  const ctx = vm.createContext({
    console: { log: (s) => logs.push(s) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    Utilities: { getUuid: () => crypto.randomUUID() },
    MailApp: { getRemainingDailyQuota: () => quota, sendEmail: (m) => { if (fail) throw new Error(fail); sent.push(m); } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => s }) }
  });
  vm.runInContext(readFileSync(new URL('../../docs/gmail-script.gs', import.meta.url), 'utf8'), ctx);
  return { props, sent, logs, setup: () => ctx.setup(), post: (contents) => ctx.doPost({ postData: { contents } }) };
}

// Как у Google: POST /exec → 302 → GET с ответом 200
async function google(s, fn) {
  let answer = '';
  const seen = [];
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; }).on('end', () => {
      seen.push({ method: req.method, url: req.url, body });
      if (req.method === 'POST') { answer = s.post(body); res.writeHead(302, { location: '/echo' }).end(); } else res.end(answer);
    });
  }).listen(0);
  const local = `http://127.0.0.1:${srv.address().port}/exec`;
  try { await fn((url, opts) => { assert.equal(url, URL_OK); return fetch(local, opts); }, seen); } finally { srv.close(); srv.closeAllConnections(); }
}

test('Gmail: письмо проходит через редирект и скрипт, ключ только в теле POST', async () => {
  const s = script();
  await google(s, async (f, seen) => {
    const m = createMailer(GMAIL, f);
    assert.equal(m.enabled, true);
    assert.deepEqual(await m.send(mail), { sent: true });
    assert.deepEqual(seen.map((x) => x.method), ['POST', 'GET']);
    assert.ok(!seen.some((x) => x.url.includes('s3cret')) && !seen[1].body);
  });
  assert.equal(s.sent.length, 1);
  assert.deepEqual({ ...s.sent[0] }, { to: mail.to, subject: mail.subject, body: mail.text, htmlBody: mail.html, name: 'NUMMAZA' });
});

test('Gmail: ошибка скрипта при статусе 200 — это ошибка отправки', async () => {
  for (const [opts, re] of [[{ secret: 'другой' }, /bad_secret/], [{ secret: '' }, /no_secret/], [{ quota: 0 }, /quota/], [{ fail: 'Service down' }, /send_failed Service down/]]) {
    const s = script(opts);
    await google(s, (f) => assert.rejects(createMailer(GMAIL, f).send(mail), re));
    assert.equal(s.sent.length, 0);
  }
});

test('Gmail: страница входа, статус 500 и пустой ответ — ошибка без ключа и кода в тексте', async () => {
  for (const [body, status] of [['<html>Sign in</html>', 200], ['{"ok":true}', 500], ['null', 200], ['{}', 200]]) {
    await assert.rejects(createMailer(GMAIL, async () => new Response(body, { status })).send(mail),
      (e) => /^gmail /.test(e.message) && !/s3cret|123456|user@mail/.test(e.message));
  }
});

test('скрипт: чужой ключ, плохой JSON, несколько получателей и пустые поля не проходят', () => {
  const s = script();
  const err = (m) => JSON.parse(s.post(typeof m === 'string' ? m : JSON.stringify(m))).error;
  const ok = { secret: 's3cret-key', to: 'a@b.kz', subject: 'x', text: 'y', html: 'z' };
  assert.equal(err('не json'), 'bad_json');
  assert.equal(err('null'), 'bad_secret');
  assert.equal(err({ ...ok, secret: undefined }), 'bad_secret');
  for (const to of ['a@b.kz,c@d.kz', 'a@b.kz c@d.kz', 'нет', '', ['a@b.kz'], undefined]) assert.equal(err({ ...ok, to }), 'bad_to');
  for (const k of ['subject', 'text', 'html']) assert.equal(err({ ...ok, [k]: '' }), 'bad_fields');
  assert.equal(s.sent.length, 0);
  assert.equal(err(ok), undefined);
  assert.equal(s.sent[0].name, 'NUMMAZA');
});

test('скрипт: setup создаёт длинный ключ один раз и не пишет его в журнал', () => {
  const s = script({ secret: '' });
  s.setup();
  const key = s.props.SECRET;
  assert.match(key, /^[0-9a-f]{64}$/);
  s.setup();
  assert.equal(s.props.SECRET, key);
  assert.ok(!s.logs.join().includes(key));
});

test('Brevo работает как раньше и важнее Gmail, если заданы оба', async () => {
  const calls = [];
  const m = createMailer({ ...GMAIL, ...BREVO }, async (url, o) => { calls.push([url, o]); return new Response('{}', { status: 201 }); });
  assert.deepEqual(await m.send(mail), { sent: true });
  assert.equal(calls[0][0], 'https://api.brevo.com/v3/smtp/email');
  assert.equal(calls[0][1].headers['api-key'], 'k');
  assert.deepEqual(JSON.parse(calls[0][1].body), { sender: { email: 'a@b.kz', name: 'NUMMAZA' }, to: [{ email: mail.to }], subject: mail.subject, textContent: mail.text, htmlContent: mail.html });
  await assert.rejects(createMailer(BREVO, async () => new Response('нет', { status: 401 })).send(mail), /brevo 401/);
});

test('неполные или неверные настройки: почта выключена, в логе понятная причина', async () => {
  for (const env of [{ GMAIL_SCRIPT_URL: URL_OK }, { GMAIL_SCRIPT_SECRET: 'x' }, { ...GMAIL, GMAIL_SCRIPT_URL: URL_OK.replace('/exec', '/dev') }, { ...GMAIL, GMAIL_SCRIPT_URL: 'https://evil.kz/macros/s/a/exec' }]) {
    const out = await quiet(() => assert.equal(createMailer(env).enabled, false));
    assert.match(out, /mail gmail: .*GMAIL_SCRIPT_URL/);
    assert.ok(!out.includes('s3cret'));
  }
  assert.equal(createMailer({ ...GMAIL, GMAIL_SCRIPT_URL: ` ${URL_OK}\n` }).enabled, true);
});

test('без настроек код виден только при разработке, на рабочем сервере — нет', async () => {
  assert.match(await quiet(() => createMailer({}).send(mail)), /123456/);
  for (const env of [{ RENDER: 'true' }, { DATABASE_URL: 'postgres://x' }, { NODE_ENV: 'production' }]) {
    const out = await quiet(() => createMailer(env).send(mail));
    assert.match(out, /mail:off/);
    assert.ok(!/123456|user@mail/.test(out));
  }
});
