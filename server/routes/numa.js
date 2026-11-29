// Numa на Gemini: вопросы, которые ассистент на устройстве не понял, уходят сюда.
// Ключ — только в переменной окружения GEMINI_API_KEY (в репозиторий не попадает).
// С устройства приходит краткая сводка (суммы по категориям, цели и т. п.), а не сами операции.
import express from 'express';
import { requireAuth } from './auth.js';

const MAX_Q = 500;
const MAX_CTX = 4096;
const USER_LIMIT = 30;           // запросов на пользователя
const USER_WINDOW = 10 * 60_000; // за 10 минут
const LANGS = { ru: 'русском', kk: 'казахском', en: 'английском' };

export function buildPrompt(q, lang, ctx) {
  const langName = LANGS[lang] || LANGS.ru;
  const system = 'Ты Numa — помощник по личному бюджету в приложении NUMMAZA (Казахстан, деньги в тенге ₸). ' +
    `Отвечай на ${langName} языке, коротко и по-дружески. Опирайся только на данные пользователя из JSON ниже; если данных не хватает, так и скажи. ` +
    'Не давай индивидуальных инвестиционных рекомендаций и не советуй конкретные ценные бумаги или криптовалюту. ' +
    'Верни только JSON вида {"lead":"главный вывод одной-двумя фразами","facts":["до 3 коротких фактов с цифрами"],"next":"что сделать дальше, одной фразой"}.';
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: 'Данные пользователя: ' + JSON.stringify(ctx || {}) + '\n\nВопрос: ' + q }] }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 600, responseMimeType: 'application/json' }
  };
}

export function parseAnswer(data) {
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!text) return null;
  let j = null;
  try { j = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch (e) { j = null; }
  const str = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
  if (!j || typeof j !== 'object') return { lead: str(text, 1200), facts: [], next: '' };
  return {
    lead: str(j.lead, 1200) || str(text, 1200),
    facts: Array.isArray(j.facts) ? j.facts.map((f) => str(f, 300)).filter(Boolean).slice(0, 3) : [],
    next: str(j.next, 300)
  };
}

/** @param {{ apiKey?: string, model?: string, fetch?: typeof fetch }} opts */
export function numaRouter(db, opts = {}) {
  const r = express.Router();
  const key = () => (opts.apiKey !== undefined ? opts.apiKey : process.env.GEMINI_API_KEY) || '';
  const model = opts.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const doFetch = opts.fetch || fetch;
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, USER_WINDOW).unref();

  r.get('/numa/status', (req, res) => res.json({ ai: !!key() }));

  r.post('/numa', requireAuth(db), async (req, res) => {
    if (!key()) return res.status(503).json({ error: 'ai_off' });
    const { q, lang, ctx } = req.body || {};
    const question = typeof q === 'string' ? q.trim() : '';
    if (!question || question.length > MAX_Q) return res.status(400).json({ error: 'validation' });
    if (ctx !== undefined && (ctx === null || typeof ctx !== 'object' || JSON.stringify(ctx).length > MAX_CTX)) return res.status(400).json({ error: 'validation' });

    const now = Date.now();
    let h = hits.get(req.userId);
    if (!h || h.reset < now) { h = { n: 0, reset: now + USER_WINDOW }; hits.set(req.userId, h); }
    if (++h.n > USER_LIMIT) {
      res.set('Retry-After', String(Math.ceil((h.reset - now) / 1000)));
      return res.status(429).json({ error: 'rate_limited' });
    }

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const g = await doFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key() },
        body: JSON.stringify(buildPrompt(question, lang, ctx)),
        signal: AbortSignal.timeout(15_000)
      });
      if (!g.ok) {
        console.warn('gemini', g.status, (await g.text().catch(() => '')).slice(0, 300));
        return res.status(502).json({ error: 'ai_failed' });
      }
      const ans = parseAnswer(await g.json());
      if (!ans) return res.status(502).json({ error: 'ai_empty' });
      res.json(ans);
    } catch (e) {
      console.warn('gemini', e.message);
      res.status(502).json({ error: 'ai_failed' });
    }
  });
  return r;
}
