// Тесты 1.6: имя и фото, виды sync cat/rep, подтверждение почты, сброс пароля без утечек.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../db.js';
import { createApp } from '../app.js';
import { createMailer, resetEmail, verifyEmail } from '../mail.js';

const mails = [];
let mailFails = false;
const mailer = { enabled: true, async send(m) { if (mailFails) throw new Error('brevo 500'); mails.push(m); return { sent: true }; } };

let db, server, base;
before(async () => {
  db = await openDb({ pglite: true });
  server = createApp(db, { authLimit: 1000, mailer, forgotMinMs: 80 }).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await db.close(); });

async function call(method, path, body, token) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const reg = async (login, name = 'Айдана') => (await call('POST', '/api/auth/register', { name, login, password: 'nummaza2026' })).body;
const codeFrom = (m) => /(\d{6})/.exec(m.text)[1];
const other = (code) => (code === '000000' ? '111111' : '000000');
// сдвигаем время выдачи кодов в прошлое
const wait = (table, minutes = 2) => db.query(`UPDATE ${table} SET created_at=created_at - interval '${minutes} minutes', window_start=window_start - interval '${minutes} minutes'`);

const url = (type, bytes) => `data:image/${type};base64,${Buffer.from(bytes).toString('base64')}`;
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1];
const WEBP = [...Buffer.from('RIFF'), 1, 0, 0, 0, ...Buffer.from('WEBPVP8 ')];

test('профиль: имя и фото, проверки, удаление', async () => {
  const u = await reg('+77020000001');
  assert.equal(u.user.avatar, null);
  const put = (b, t = u.accessToken) => call('PUT', '/api/me/profile', b, t);
  assert.equal((await put({ name: 'x' }, null)).status, 401);
  assert.equal((await put({ name: '  Ерлан  ' })).body.user.name, 'Ерлан');
  for (const name of ['', '   ', 'а'.repeat(41), 5]) assert.equal((await put({ name })).status, 400, String(name));
  assert.equal((await put({ name: 'а'.repeat(40) })).status, 200);
  for (const [type, bytes] of [['jpeg', JPEG], ['png', PNG], ['webp', WEBP]]) assert.equal((await put({ avatar: url(type, bytes) })).status, 200, type);
  const big = url('jpeg', Buffer.concat([Buffer.from(JPEG), Buffer.alloc(60 * 1024 - JPEG.length)]));
  assert.equal((await put({ avatar: big })).status, 200, 'ровно 60 КБ проходит');
  const bad = [
    url('jpeg', Buffer.concat([Buffer.from(JPEG), Buffer.alloc(60 * 1024)])),
    url('svg+xml', Buffer.from('<svg/>')), url('gif', Buffer.from('GIF89a')),
    url('png', JPEG), url('jpeg', PNG), url('webp', Buffer.from('RIFF0000WAVE')),
    url('jpeg', JPEG) + '!', 'data:image/jpeg;base64,/9j/4AA', 'data:image/jpeg;base64,/9j/ 4A==', 'data:image/jpeg,abc', 'https://x.kz/a.jpg', 7
  ];
  for (const avatar of bad) assert.equal((await put({ avatar })).status, 400, String(avatar).slice(0, 40));
  const me = (await call('GET', '/api/me', undefined, u.accessToken)).body.user;
  assert.equal(me.avatar, big, 'после отказов фото прежнее');
  assert.equal((await put({ name: 'Айдана' })).body.user.avatar, big, 'смена имени фото не трогает');
  assert.equal((await put({ avatar: null })).body.user.avatar, null);
});

test('семья: в участниках есть фото', async () => {
  const u = await reg('+77020000002');
  await call('PUT', '/api/me/profile', { avatar: url('png', PNG) }, u.accessToken);
  const f = await call('POST', '/api/family', { name: 'Семья' }, u.accessToken);
  assert.equal(f.status, 201);
  assert.equal(f.body.members[0].avatar, url('png', PNG));
});

test('синхронизация принимает свои категории и ежемесячные операции', async () => {
  const u = await reg('+77020000003');
  const changes = ['cat', 'rep'].map((kind) => ({ kind, id: kind + '1', data: { id: kind + '1' }, updatedAt: 1 }));
  const s = await call('POST', '/api/sync', { v: 2, cursor: 0, changes }, u.accessToken);
  assert.equal(s.body.applied, 2);
  assert.deepEqual(s.body.changes.map((c) => c.kind), ['cat', 'rep']);
});

test('почта: код на новый адрес, старый работает до подтверждения, занятую нельзя', async () => {
  const u = await reg('+77020000004');
  const set = (email) => call('PUT', '/api/me/email', { v: 2, email, lang: 'en' }, u.accessToken);
  const verify = (code) => call('POST', '/api/me/email/verify', { code }, u.accessToken);
  assert.equal((await verify('123456')).body.error, 'code_expired');
  assert.equal((await set('old@mail.kz')).body.pending, true);
  assert.match(mails.at(-1).subject, /confirm your email/);
  const code = codeFrom(mails.at(-1));
  assert.ok(!JSON.stringify((await db.query('SELECT * FROM email_codes')).rows).includes(code), 'код хранится только хэшем');
  assert.equal((await set('old@mail.kz')).status, 429, 'повтор не раньше чем через минуту');
  assert.equal((await verify(code)).body.user.emailVerified, true);
  assert.equal((await verify(code)).body.error, 'code_expired', 'код одноразовый');
  await wait('email_codes');
  const next = await set('new@mail.kz');
  assert.equal(next.body.user.email, 'old@mail.kz');
  const c2 = codeFrom(mails.at(-1));
  await call('POST', '/api/auth/forgot', { login: '+77020000004' });
  assert.equal(mails.at(-1).to, 'old@mail.kz', 'до подтверждения восстановление идёт на старую');
  for (let i = 4; i >= 0; i--) assert.equal((await verify(other(c2))).body.attemptsLeft, i);
  assert.equal((await verify(c2)).body.error, 'code_expired', 'после 5 ошибок код сгорает');
  await wait('email_codes');
  await set('new@mail.kz');
  await db.query("UPDATE email_codes SET expires=now() - interval '1 second'");
  assert.equal((await verify(codeFrom(mails.at(-1)))).body.error, 'code_expired', '15 минут прошли');

  await reg('taken@mail.kz');
  assert.equal((await set('Taken@mail.kz')).body.error, 'email_taken', 'чужой логин');
  const v = await reg('+77020000005');
  assert.equal((await call('PUT', '/api/me/email', { v: 2, email: 'old@mail.kz' }, v.accessToken)).status, 409, 'чужая почта восстановления');
  const removed = await set('');
  assert.equal(removed.body.user.email, null);
  assert.equal(removed.body.user.emailVerified, false);
});

test('почта: не больше 5 писем в час; ошибка отправки не заставляет ждать', async () => {
  const u = await reg('+77020000006');
  const set = () => call('PUT', '/api/me/email', { v: 2, email: 'limit@mail.kz' }, u.accessToken);
  mailFails = true;
  assert.equal((await set()).status, 502);
  mailFails = false;
  for (let i = 0; i < 4; i++) { assert.equal((await set()).status, 200, 'письмо ' + i); await db.query("UPDATE email_codes SET created_at=created_at - interval '2 minutes'"); }
  assert.equal((await set()).status, 429);
  await wait('email_codes', 61);
  assert.equal((await set()).status, 200);
});

test('почта, сохранённая до 1.6 без подтверждения, восстанавливает пароль', async () => {
  const u = await reg('+77020000007');
  await db.query("UPDATE users SET email='legacy@mail.kz' WHERE id=$1", [u.user.id]);
  await call('POST', '/api/auth/forgot', { login: '+77020000007' });
  assert.equal(mails.at(-1).to, 'legacy@mail.kz');
  const me = (await call('GET', '/api/me', undefined, u.accessToken)).body.user;
  assert.deepEqual([me.email, me.emailVerified], ['legacy@mail.kz', false]);
  const ok = await call('POST', '/api/auth/reset', { login: '+77020000007', code: codeFrom(mails.at(-1)), password: 'newpass2026' });
  assert.equal(ok.status, 200);
  assert.equal((await call('POST', '/api/auth/refresh', { refreshToken: u.refreshToken })).status, 401, 'старый refresh отозван');
});

test('сброс пароля: по ответам не узнать, есть ли аккаунт', async () => {
  await reg('real@test.kz');
  await reg('+77020000008'); // без почты
  const logins = ['real@test.kz', '+77020000008', 'ghost@test.kz'];
  const run = async () => {
    const out = [];
    for (const login of logins) {
      const t = Date.now();
      const f = await call('POST', '/api/auth/forgot', { login });
      assert.ok(Date.now() - t >= 75, 'ответ не быстрее порога: ' + login);
      const tries = [];
      for (let i = 0; i < 6; i++) tries.push(await call('POST', '/api/auth/reset', { login, code: '000000', password: 'newpass2026' }));
      out.push(JSON.stringify([f, tries]));
    }
    return out;
  };
  const ok = await run();
  assert.equal(new Set(ok).size, 1, ok.join('\n'));
  mailFails = true;
  await wait('reset_codes');
  const failed = await run();
  mailFails = false;
  assert.deepEqual(failed, ok, 'ошибка Brevo ничего не меняет');
});

test('сброс пароля: лимит писем в час и ограничение попыток при параллельных запросах', async () => {
  await reg('flood@test.kz');
  const before = mails.length;
  for (let i = 0; i < 7; i++) {
    assert.equal((await call('POST', '/api/auth/forgot', { login: 'flood@test.kz' })).status, 200);
    await db.query("UPDATE reset_codes SET created_at=created_at - interval '2 minutes'");
  }
  assert.equal(mails.length - before, 5);
  const code = codeFrom(mails.at(-1));
  const res = await Promise.all(Array.from({ length: 12 }, () => call('POST', '/api/auth/reset', { login: 'flood@test.kz', code: other(code), password: 'newpass2026' })));
  assert.equal(res.filter((r) => r.body.error === 'bad_code').length, 5);
  assert.equal((await call('POST', '/api/auth/reset', { login: 'flood@test.kz', code, password: 'newpass2026' })).body.error, 'code_expired');
});

test('письма без бирюзового; без настроек Brevo mail:false', async () => {
  for (const lang of ['ru', 'kk', 'en']) for (const make of [resetEmail, verifyEmail]) {
    const m = make(lang, '<b>', '123456');
    assert.ok(m.subject && m.text.includes('123456'));
    assert.ok(!/0B6E64|#1b2422/i.test(m.html) && !m.html.includes('<b>'));
  }
  const log = console.log;
  const lines = [];
  console.log = (s) => lines.push(s);
  const s2 = createApp(db, { authLimit: 1000, mailer: createMailer({}), forgotMinMs: 0 }).listen(0);
  const prev = base;
  base = `http://127.0.0.1:${s2.address().port}`;
  try {
    const u = await reg('+77020000009');
    const r = await call('PUT', '/api/me/email', { v: 2, email: 'dev@mail.kz' }, u.accessToken);
    assert.deepEqual([r.body.mail, r.body.pending], [false, true]);
    assert.equal((await call('POST', '/api/auth/forgot', { login: 'nobody@mail.kz' })).body.mail, false);
    assert.match(lines.join('\n'), /dev@mail\.kz[\s\S]*\d{6}/, 'код только в логе');
    assert.ok(!JSON.stringify(r.body).includes(/(\d{6})/.exec(lines.join('\n'))[1]));
  } finally { console.log = log; base = prev; s2.close(); }
});

test('версия 1.5: своих категорий не видит, но и не портит их', async () => {
  const u = await reg('+77020000077');
  const sync = (body) => call('POST', '/api/sync', { cursor: 0, changes: [], ...body }, u.accessToken).then((r) => r.body.changes);
  await sync({ v: 2, changes: [
    { kind: 'cat', id: 'c_x', data: { id: 'c_x', name: 'Гараж' }, updatedAt: 1 },
    { kind: 'envelope', id: 'c_x', data: { limit: 5 }, updatedAt: 1 },
    { kind: 'rule', id: 'гараж', data: { cat: 'c_x' }, updatedAt: 1 },
    { kind: 'tx', id: 't1', data: { id: 't1', amount: -5, cat: 'c_x' }, updatedAt: 1 },
    { kind: 'tx', id: 't2', data: { id: 't2', amount: 5, cat: 'c_x' }, updatedAt: 1 }] });
  const old = await sync({});
  assert.deepEqual(old.map((c) => [c.kind, c.id, c.data.cat]), [['rule', 'гараж', 'other'], ['tx', 't1', 'other'], ['tx', 't2', 'other_in']]);
  await sync({ changes: [{ kind: 'tx', id: 't1', data: { id: 't1', amount: -7, cat: 'other' }, updatedAt: 2 }, { kind: 'tx', id: 't2', data: { id: 't2', amount: 5, cat: 'salary' }, updatedAt: 2 }] });
  const now = await sync({ v: 2 });
  const byId = Object.fromEntries(now.filter((c) => c.kind === 'tx').map((c) => [c.id, c.data]));
  assert.deepEqual([byId.t1.amount, byId.t1.cat, byId.t2.cat], [-7, 'c_x', 'salary']);
  assert.ok(now.some((c) => c.kind === 'cat'));
});

test('версия 1.5: привязка почты отвечает «обновите приложение», а не ложным успехом', async () => {
  const u = await reg('+77020000078');
  const sent = mails.length;
  const r = await call('PUT', '/api/me/email', { email: 'old-app@mail.kz' }, u.accessToken);
  assert.deepEqual([r.status, r.body.error, mails.length], [400, 'update_app', sent]);
});
