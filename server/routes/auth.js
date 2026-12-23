// Регистрация, вход, обновление токенов, выход, профиль аккаунта, удаление аккаунта.
import express from 'express';
import crypto from 'node:crypto';
import { resetEmail, verifyEmail } from '../mail.js';
import { hashPassword, verifyPassword, DUMMY_HASH, newToken, sha256, normLogin, validPassword } from '../security.js';

const ACCESS_MS = 15 * 60 * 1000;           // 15 минут
const REFRESH_MS = 30 * 24 * 3600 * 1000;   // 30 дней
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

async function issueSession(db, userId, userAgent, sessionId) {
  const access = newToken();
  const refresh = newToken();
  const now = Date.now();
  const params = [sha256(access), new Date(now + ACCESS_MS), sha256(refresh), new Date(now + REFRESH_MS)];
  if (sessionId) {
    await db.query('UPDATE sessions SET access_hash=$1, access_expires=$2, refresh_hash=$3, refresh_expires=$4 WHERE id=$5', [...params, sessionId]);
  } else {
    await db.query('INSERT INTO sessions(user_id, access_hash, access_expires, refresh_hash, refresh_expires, user_agent) VALUES ($5,$1,$2,$3,$4,$6)', [...params, userId, String(userAgent || '').slice(0, 200)]);
  }
  return { accessToken: access, refreshToken: refresh, accessExpiresIn: ACCESS_MS / 1000 };
}

const publicUser = (u) => ({ id: u.id, name: u.name, login: u.login, email: u.email || (u.login.includes('@') ? u.login : null), emailVerified: !!u.email_verified, avatar: u.avatar || null, createdAt: u.created_at });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_MS = 15 * 60 * 1000;     // срок кода из письма
const CODE_GAP_MS = 60 * 1000;      // не чаще одного письма в минуту
const CODE_TRIES = 5;
const CODE_PER_HOUR = 5;            // писем в час: вместе с CODE_TRIES ограничивает подбор
const FORGOT_MIN_MS = 300;          // ответ /auth/forgot не быстрее этого — по времени не узнать об аккаунте
const AVATAR_MAX = 60 * 1024;

const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const codeHash = (key, code) => sha256(key + ':' + code);
const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const pickLang = (lang) => (['ru', 'kk', 'en'].includes(lang) ? lang : 'ru');

// Только data:image/(jpeg|webp|png);base64: правильный base64, до 60 КБ, первые байты соответствуют типу
function validAvatar(v) {
  if (typeof v !== 'string' || v.length > 90_000) return false;
  const m = /^data:image\/(jpeg|webp|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
  if (!m) return false;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.toString('base64') !== m[2] || buf.length > AVATAR_MAX) return false;
  const hex = buf.subarray(0, 12).toString('hex');
  if (m[1] === 'jpeg') return hex.startsWith('ffd8ff');
  if (m[1] === 'png') return hex.startsWith('89504e470d0a1a0a');
  return hex.startsWith('52494646') && hex.slice(16) === '57454250'; // RIFF....WEBP
}

// Записать новый код одним запросом. false — слишком часто (минута между письмами, не больше 5 в час).
async function putCode(db, table, keyCol, cols, also = 'false') {
  const now = Date.now();
  const names = Object.keys(cols);
  const params = [...Object.values(cols), new Date(now + CODE_MS), new Date(now), new Date(now - CODE_GAP_MS), new Date(now - 3600_000)];
  const [exp, at, gap, hour] = [1, 2, 3, 4].map((i) => '$' + (names.length + i));
  const { rows } = await db.query(
    `INSERT INTO ${table} AS t (${names.join(',')}, expires, created_at, window_start, attempts, sends)
     VALUES (${names.map((_, i) => '$' + (i + 1)).join(',')}, ${exp}, ${at}, ${at}, 0, 1)
     ON CONFLICT (${keyCol}) DO UPDATE SET ${names.filter((c) => c !== keyCol).map((c) => c + '=EXCLUDED.' + c).join(', ')},
       expires=EXCLUDED.expires, created_at=EXCLUDED.created_at, attempts=0,
       sends=CASE WHEN t.window_start <= ${hour} THEN 1 ELSE t.sends+1 END,
       window_start=CASE WHEN t.window_start <= ${hour} THEN EXCLUDED.window_start ELSE t.window_start END
     WHERE (t.created_at <= ${gap} AND (t.window_start <= ${hour} OR t.sends < ${CODE_PER_HOUR})) OR ${also}
     RETURNING 1`, params);
  return rows.length > 0;
}

// Засчитать попытку ввода (атомарно, чтобы параллельные запросы не обошли лимит). null — кода нет или он сгорел.
async function takeTry(db, table, keyCol, key) {
  const { rows } = await db.query(`UPDATE ${table} SET attempts=attempts+1 WHERE ${keyCol}=$1 AND attempts < ${CODE_TRIES} AND expires > now() RETURNING *`, [key]);
  return rows[0] || null;
}

// Проверка access-токена: кладёт req.userId и req.sessionId
export function requireAuth(db) {
  return async (req, res, next) => {
    const m = /^Bearer\s+(\S+)$/.exec(req.get('authorization') || '');
    if (!m) return res.status(401).json({ error: 'unauthorized' });
    const { rows } = await db.query('SELECT id, user_id FROM sessions WHERE access_hash=$1 AND access_expires > now() AND revoked_at IS NULL', [sha256(m[1])]);
    if (!rows.length) return res.status(401).json({ error: 'unauthorized' });
    req.userId = rows[0].user_id;
    req.sessionId = rows[0].id;
    next();
  };
}

export function authRouter(db, opts = {}) {
  const r = express.Router();
  const mailer = opts.mailer;
  const mailOn = () => !!(mailer && mailer.enabled);
  const forgotMinMs = opts.forgotMinMs ?? FORGOT_MIN_MS;

  r.post('/auth/register', async (req, res) => {
    const { name, login, password, v } = req.body || {};
    // APK со старой веб-частью (до 1.5) при повторной регистрации стирал траты на телефоне.
    // Origin "null" — это APK; пока он не скачал обновление «по воздуху», регистрацию не принимаем.
    if (req.get('origin') === 'null' && !(Number(v) >= 2)) return res.status(426).json({ error: 'update_app' });
    const errors = {};
    const nm = typeof name === 'string' ? name.trim() : '';
    const lg = normLogin(login);
    if (!nm || nm.length > 60) errors.name = 'invalid';
    if (!lg) errors.login = 'invalid';
    if (!validPassword(password)) errors.password = 'invalid';
    if (Object.keys(errors).length) return res.status(400).json({ error: 'validation', fields: errors });
    const exists = await db.query('SELECT 1 FROM users WHERE login=$1', [lg]);
    if (exists.rows.length) return res.status(409).json({ error: 'login_taken' });
    let user;
    try {
      const { rows } = await db.query('INSERT INTO users(login, name, pass_hash) VALUES ($1,$2,$3) RETURNING *', [lg, nm, await hashPassword(password)]);
      user = rows[0];
    } catch (e) {
      if (String(e.code) === '23505') return res.status(409).json({ error: 'login_taken' });
      throw e;
    }
    const tokens = await issueSession(db, user.id, req.get('user-agent'));
    res.status(201).json({ user: publicUser(user), ...tokens });
  });

  r.post('/auth/login', async (req, res) => {
    const { login, password } = req.body || {};
    const lg = normLogin(login);
    if (!lg || typeof password !== 'string') return res.status(400).json({ error: 'validation', fields: { login: lg ? undefined : 'invalid' } });
    const { rows } = await db.query('SELECT * FROM users WHERE login=$1', [lg]);
    const user = rows[0];
    if (!user) {
      await verifyPassword(password, DUMMY_HASH); // одинаковое время ответа
      return res.status(401).json({ error: 'bad_credentials' });
    }
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      return res.status(423).json({ error: 'locked', minutes: Math.ceil((new Date(user.locked_until) - Date.now()) / 60000) });
    }
    if (!(await verifyPassword(password, user.pass_hash))) {
      const fails = user.failed_logins + 1;
      if (fails >= MAX_FAILS) {
        await db.query('UPDATE users SET failed_logins=0, locked_until=$2 WHERE id=$1', [user.id, new Date(Date.now() + LOCK_MS)]);
        return res.status(423).json({ error: 'locked', minutes: LOCK_MS / 60000 });
      }
      await db.query('UPDATE users SET failed_logins=$2 WHERE id=$1', [user.id, fails]);
      return res.status(401).json({ error: 'bad_credentials', attemptsLeft: MAX_FAILS - fails });
    }
    await db.query('UPDATE users SET failed_logins=0, locked_until=NULL WHERE id=$1', [user.id]);
    const tokens = await issueSession(db, user.id, req.get('user-agent'));
    res.json({ user: publicUser(user), ...tokens });
  });

  // Ротация: старый refresh-токен после обмена перестаёт работать
  r.post('/auth/refresh', async (req, res) => {
    const token = (req.body || {}).refreshToken;
    if (typeof token !== 'string') return res.status(400).json({ error: 'validation' });
    const { rows } = await db.query('SELECT id, user_id FROM sessions WHERE refresh_hash=$1 AND refresh_expires > now() AND revoked_at IS NULL', [sha256(token)]);
    if (!rows.length) return res.status(401).json({ error: 'unauthorized' });
    const tokens = await issueSession(db, rows[0].user_id, null, rows[0].id);
    res.json(tokens);
  });

  r.post('/auth/logout', requireAuth(db), async (req, res) => {
    await db.query('UPDATE sessions SET revoked_at=now() WHERE id=$1', [req.sessionId]);
    res.json({ ok: true });
  });

  r.get('/me', requireAuth(db), async (req, res) => {
    const { rows } = await db.query('SELECT * FROM users WHERE id=$1', [req.userId]);
    if (!rows.length) return res.status(401).json({ error: 'unauthorized' });
    res.json({ user: publicUser(rows[0]) });
  });

  // Имя и фото. Передаются только меняемые поля; avatar: null — убрать фото.
  r.put('/me/profile', requireAuth(db), async (req, res) => {
    const { name, avatar } = req.body || {};
    const errors = {};
    const nm = typeof name === 'string' ? name.trim() : '';
    if (name !== undefined && (!nm || [...nm].length > 40)) errors.name = 'invalid';
    if (avatar !== undefined && avatar !== null && !validAvatar(avatar)) errors.avatar = 'invalid';
    if (Object.keys(errors).length) return res.status(400).json({ error: 'validation', fields: errors });
    const { rows } = await db.query(
      'UPDATE users SET name=COALESCE($2, name), avatar=CASE WHEN $3::boolean THEN $4 ELSE avatar END WHERE id=$1 RETURNING *',
      [req.userId, name === undefined ? null : nm, avatar !== undefined, avatar ?? null]);
    res.json({ user: publicUser(rows[0]) });
  });

  const emailTaken = async (email, userId) =>
    (await db.query('SELECT 1 FROM users WHERE id<>$2 AND (login=$1 OR email=$1) LIMIT 1', [email, userId])).rows.length > 0;
  const takenReply = (res) => res.status(409).json({ error: 'email_taken', fields: { email: 'taken' } });
  // Гасим выданные коды; строки остаются, чтобы не обнулялся лимит писем
  const expireCodes = (table, userId) => db.query(`UPDATE ${table} SET expires=now() WHERE user_id=$1`, [userId]);

  // Почта для восстановления пароля. Новый адрес вступает в силу только после кода из письма. Пустая строка — убрать.
  r.put('/me/email', requireAuth(db), async (req, res) => {
    const { email: raw, lang } = req.body || {};
    const email = typeof raw === 'string' ? raw.trim().toLowerCase() : null;
    if (email === null || (email && (!EMAIL_RE.test(email) || email.length > 120))) return res.status(400).json({ error: 'validation', fields: { email: 'invalid' } });
    // В версии 1.5 нет поля для кода из письма: лучше ошибка, чем «сохранено» без почты
    if (email && (req.body || {}).v !== 2) return res.status(400).json({ error: 'update_app' });
    let user = (await db.query('SELECT * FROM users WHERE id=$1', [req.userId])).rows[0];
    const done = (pending) => res.json({ ok: true, mail: mailOn(), pending, user: publicUser(user) });
    if (!email) {
      user = (await db.query('UPDATE users SET email=NULL, email_verified=false WHERE id=$1 RETURNING *', [req.userId])).rows[0];
      await expireCodes('email_codes', req.userId);
      await expireCodes('reset_codes', req.userId);
      return done(false);
    }
    if (await emailTaken(email, req.userId)) return takenReply(res);
    if (user.email_verified && user.email === email) return done(false);
    const code = newCode();
    // на тот же адрес с другого аккаунта — тоже не чаще раза в минуту
    const busy = await db.query('SELECT 1 FROM email_codes WHERE email=$1 AND user_id<>$2 AND created_at > $3', [email, req.userId, new Date(Date.now() - CODE_GAP_MS)]);
    if (busy.rows.length || !(await putCode(db, 'email_codes', 'user_id', { user_id: req.userId, email, code_hash: codeHash(req.userId, code) }))) {
      res.set('Retry-After', String(CODE_GAP_MS / 1000));
      return res.status(429).json({ error: 'rate_limited', retryAfter: CODE_GAP_MS / 1000 });
    }
    try {
      if (mailer) await mailer.send({ to: email, ...verifyEmail(pickLang(lang), user.name, code) });
    } catch (e) {
      console.error('mail', e.message);
      // письмо не ушло — не заставляем ждать минуту
      await db.query('UPDATE email_codes SET expires=now(), created_at=$2 WHERE user_id=$1', [req.userId, new Date(0)]);
      return res.status(502).json({ error: 'mail_failed' });
    }
    done(true);
  });

  r.post('/me/email/verify', requireAuth(db), async (req, res) => {
    const code = String((req.body || {}).code || '').trim();
    if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'bad_code' });
    const row = await takeTry(db, 'email_codes', 'user_id', req.userId);
    if (!row) return res.status(400).json({ error: 'code_expired' });
    if (!sameHash(codeHash(req.userId, code), row.code_hash)) return res.status(400).json({ error: 'bad_code', attemptsLeft: CODE_TRIES - row.attempts });
    if (await emailTaken(row.email, req.userId)) return takenReply(res);
    let user;
    try {
      user = (await db.query('UPDATE users SET email=$2, email_verified=true WHERE id=$1 RETURNING *', [req.userId, row.email])).rows[0];
    } catch (e) {
      if (String(e.code) === '23505') return takenReply(res);
      throw e;
    }
    await expireCodes('email_codes', req.userId);
    await expireCodes('reset_codes', req.userId); // код, посланный на старый адрес, больше не действует
    res.json({ user: publicUser(user) });
  });

  // Забыли пароль: код на почту. Тело, статус и время ответа не зависят от того, есть ли аккаунт и ушло ли письмо.
  r.post('/auth/forgot', async (req, res) => {
    const started = Date.now();
    const { login, lang } = req.body || {};
    const lg = normLogin(login);
    if (!lg) return res.status(400).json({ error: 'validation', fields: { login: 'invalid' } });
    const user = (await db.query('SELECT * FROM users WHERE login=$1', [lg])).rows[0];
    const email = user && (user.email || (user.login.includes('@') ? user.login : null));
    const code = newCode();
    await db.query('DELETE FROM reset_codes WHERE expires < now() AND window_start < $1', [new Date(Date.now() - 3600_000)]);
    // без аккаунта или почты хеш случайный: такой код не подойдёт никогда
    const stored = await putCode(db, 'reset_codes', 'login', { login: lg, user_id: email ? user.id : null, code_hash: email ? codeHash(lg, code) : sha256(newToken()) },
      't.user_id IS NULL AND EXCLUDED.user_id IS NOT NULL'); // почту только что добавили — «пустая» строка письму не мешает
    if (stored && email && mailer) {
      // не ждём почту: ни ошибка, ни задержка не должны отличать существующий аккаунт
      Promise.resolve()
        .then(() => mailer.send({ to: email, ...resetEmail(pickLang(lang), user.name, code) }))
        .catch((e) => console.error('mail', e.message));
    }
    const wait = forgotMinMs - (Date.now() - started);
    if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
    res.json({ ok: true, mail: mailOn() });
  });

  // Новый пароль по коду из письма: все старые сессии закрываются, устройство сразу входит
  r.post('/auth/reset', async (req, res) => {
    const { login, code, password } = req.body || {};
    const lg = normLogin(login);
    if (!lg || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) return res.status(400).json({ error: 'bad_code' });
    if (!validPassword(password)) return res.status(400).json({ error: 'validation', fields: { password: 'invalid' } });
    const row = await takeTry(db, 'reset_codes', 'login', lg);
    if (!row) return res.status(400).json({ error: 'code_expired' });
    if (!sameHash(codeHash(lg, code.trim()), row.code_hash) || !row.user_id) return res.status(400).json({ error: 'bad_code', attemptsLeft: CODE_TRIES - row.attempts });
    // код одноразовый: гасим до смены пароля, второй параллельный запрос его уже не найдёт
    const used = await db.query("UPDATE reset_codes SET expires=now(), code_hash='' WHERE login=$1 AND code_hash=$2 RETURNING 1", [lg, row.code_hash]);
    if (!used.rows.length) return res.status(400).json({ error: 'code_expired' });
    const { rows } = await db.query('UPDATE users SET pass_hash=$2, failed_logins=0, locked_until=NULL WHERE id=$1 RETURNING *', [row.user_id, await hashPassword(password)]);
    await db.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [row.user_id]);
    const tokens = await issueSession(db, row.user_id, req.get('user-agent'));
    res.json({ user: publicUser(rows[0]), ...tokens });
  });

  // Удаление аккаунта: сессии и все записи удаляются каскадно
  r.delete('/me', requireAuth(db), async (req, res) => {
    await db.query('DELETE FROM users WHERE id=$1', [req.userId]);
    res.json({ ok: true });
  });

  return r;
}
