// Синхронизация данных между устройствами.
// Устройство отправляет свои изменения и курсор; сервер применяет их по правилу
// «последняя запись (по updatedAt) побеждает» и возвращает всё, что изменилось после курсора.
import express from 'express';
import { requireAuth } from './auth.js';

export const KINDS = new Set(['tx', 'goal', 'import', 'envelope', 'rule', 'profile', 'loan', 'acc', 'cat', 'rep']);
const MAX_CHANGES = 1000;
const MAX_RECORD_BYTES = 20 * 1024;
const PAGE = 2000;

// Версия 1.5 не знает своих категорий (c_…) и падает на них. Ей отдаём «Другое», а при её правках прежнюю категорию сохраняем.
const isOwnCat = (c) => typeof c === 'string' && c.startsWith('c_');
const hasCat = (kind) => kind === 'tx' || kind === 'rule';
function forOldClient(c) {
  if (c.kind === 'cat' || c.kind === 'rep' || (c.kind === 'envelope' && isOwnCat(c.id))) return null;
  if (!hasCat(c.kind) || !c.data || !isOwnCat(c.data.cat)) return c;
  return { ...c, data: { ...c.data, cat: c.data.amount > 0 ? 'other_in' : 'other' } };
}

function validChange(c) {
  if (!c || typeof c !== 'object') return false;
  if (!KINDS.has(c.kind)) return false;
  if (typeof c.id !== 'string' || !c.id || c.id.length > 100) return false;
  if (!Number.isSafeInteger(c.updatedAt) || c.updatedAt <= 0) return false;
  if (!c.deleted && (c.data === null || typeof c.data !== 'object')) return false;
  if (!c.deleted && JSON.stringify(c.data).length > MAX_RECORD_BYTES) return false;
  return true;
}

export function syncRouter(db) {
  const r = express.Router();
  r.post('/sync', requireAuth(db), async (req, res) => {
    const { cursor = 0, changes = [], v } = req.body || {};
    const oldClient = v !== 2;
    if (!Number.isSafeInteger(Number(cursor)) || !Array.isArray(changes) || changes.length > MAX_CHANGES) return res.status(400).json({ error: 'validation' });
    const bad = changes.findIndex((c) => !validChange(c));
    if (bad >= 0) return res.status(400).json({ error: 'validation', index: bad });

    let applied = 0;
    for (const c of changes) {
      if (oldClient && !c.deleted && hasCat(c.kind) && (c.data.cat === 'other' || c.data.cat === 'other_in')) {
        const was = (await db.query('SELECT data FROM records WHERE user_id=$1 AND kind=$2 AND rec_id=$3', [req.userId, c.kind, c.id])).rows[0];
        if (was && was.data && isOwnCat(was.data.cat)) c.data = { ...c.data, cat: was.data.cat };
      }
      const { rows } = await db.query(
        `INSERT INTO records(user_id, kind, rec_id, data, updated_at, deleted)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (user_id, kind, rec_id) DO UPDATE
           SET data=EXCLUDED.data, updated_at=EXCLUDED.updated_at, deleted=EXCLUDED.deleted, seq=nextval('records_seq')
           WHERE records.updated_at < EXCLUDED.updated_at
         RETURNING seq`,
        [req.userId, c.kind, c.id, c.deleted ? null : c.data, c.updatedAt, !!c.deleted]
      );
      if (rows.length) applied++;
    }

    const { rows } = await db.query(
      'SELECT kind, rec_id, data, updated_at, deleted, seq FROM records WHERE user_id=$1 AND seq > $2 ORDER BY seq LIMIT $3',
      [req.userId, Number(cursor), PAGE + 1]
    );
    const more = rows.length > PAGE;
    const page = more ? rows.slice(0, PAGE) : rows;
    const out = page.map((x) => ({ kind: x.kind, id: x.rec_id, data: x.data, updatedAt: Number(x.updated_at), deleted: x.deleted }));
    res.json({
      applied,
      cursor: page.length ? Number(page[page.length - 1].seq) : Number(cursor),
      more,
      changes: oldClient ? out.map(forOldClient).filter(Boolean) : out
    });
  });
  return r;
}
