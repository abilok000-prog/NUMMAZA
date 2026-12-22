// Numa на ИИ: вопросы, которые ассистент на устройстве не понял, уходят сюда.
// Провайдер — Groq (GROQ_API_KEY), если ключ задан, иначе Gemini (GEMINI_API_KEY).
// Ключи — только в переменных окружения (в репозиторий не попадают).
// С устройства приходит краткая сводка (суммы по категориям, цели и т. п.), а не сами операции.
import express from 'express';
import { requireAuth } from './auth.js';

const MAX_Q = 500;
const MAX_CTX = 4096;
const USER_LIMIT = 30;           // запросов на пользователя
const USER_WINDOW = 10 * 60_000; // за 10 минут
const DAY = 24 * 3600_000;
const RETRY = new Set([404, 429, 500, 503]); // модель убрали, лимит или перегрузка — пробуем запасную
const LANGS = { ru: 'русском', kk: 'казахском', en: 'английском' };
// Напоминание о языке в конце вопроса, на самом этом языке: без него модели часто отвечают по-русски или по-английски
const LANG_TAIL = { ru: 'Отвечай только на русском языке.', kk: 'Жауапты тек қазақ тілінде жаз (Answer only in Kazakh).', en: 'Answer only in English.' };

export function buildPrompt(q, lang, ctx) {
  const langName = LANGS[lang] || LANGS.ru;
  const system = 'Ты Numa — помощник по личному бюджету в приложении NUMMAZA (Казахстан, деньги в тенге ₸). ' +
    `Отвечай на ${langName} языке, коротко и по-дружески. Опирайся только на данные пользователя из JSON ниже; если данных не хватает, так и скажи. ` +
    'Не давай индивидуальных инвестиционных рекомендаций и не советуй конкретные ценные бумаги или криптовалюту. ' +
    'Верни только JSON вида {"lead":"главный вывод одной-двумя фразами","facts":["до 3 коротких фактов с цифрами"],"next":"что сделать дальше, одной фразой"}.';
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: 'Данные пользователя: ' + JSON.stringify(ctx || {}) + '\n\nВопрос: ' + q + '\n\n' + (LANG_TAIL[lang] || LANG_TAIL.ru) }] }],
    // Лимит с запасом: в него входят и «мысли» модели, при 600 ответ обрывался на середине.
    // temperature не задаём — для Gemini 3.x Google советует значение по умолчанию.
    generationConfig: { maxOutputTokens: 2048, responseMimeType: 'application/json' }
  };
}

// Тот же запрос в формате OpenAI (Groq)
export function buildChat(q, lang, ctx, model) {
  const g = buildPrompt(q, lang, ctx);
  const body = {
    model,
    messages: [{ role: 'system', content: g.systemInstruction.parts[0].text }, { role: 'user', content: g.contents[0].parts[0].text }],
    temperature: 0.4, max_tokens: 1200, response_format: { type: 'json_object' }
  };
  if (/^openai\/gpt-oss/.test(model)) body.reasoning_effort = 'low'; // рассуждающая модель: меньше задержка и токенов
  return body;
}

export function parseAnswer(data) {
  return parseText((data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join(''));
}
export function parseChat(data) {
  return parseText(data?.choices?.[0]?.message?.content || '');
}

export function parseText(raw) {
  const text = String(raw || '').trim();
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

/** @param {{ groqKey?: string, groqModel?: string, apiKey?: string, model?: string, fallbackModel?: string, dailyLimit?: number, fetch?: typeof fetch }} opts */
export function numaRouter(db, opts = {}) {
  const r = express.Router();
  const groqKey = () => (opts.groqKey !== undefined ? opts.groqKey : process.env.GROQ_API_KEY) || '';
  const geminiKey = () => (opts.apiKey !== undefined ? opts.apiKey : process.env.GEMINI_API_KEY) || '';
  const key = () => groqKey() || geminiKey();
  const provider = () => (groqKey() ? 'groq' : 'gemini');
  const groqModel = opts.groqModel || process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
  const model = opts.model || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const fallbackModel = opts.fallbackModel ?? process.env.GEMINI_FALLBACK_MODEL ?? 'gemini-flash-lite-latest';
  // Общий потолок вопросов в сутки на весь сервер — защита бюджета (счётчик обнуляется и при перезапуске)
  const dailyLimit = opts.dailyLimit ?? (Number(process.env.AI_DAILY_LIMIT) || 200);
  let day = { n: 0, reset: 0 };
  const doFetch = opts.fetch || fetch;
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, USER_WINDOW).unref();

  r.get('/numa/status', (req, res) => res.json(key() ? { ai: true, provider: provider() } : { ai: false }));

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

    if (day.reset < now) day = { n: 0, reset: now + DAY };
    if (++day.n > dailyLimit) return res.status(429).json({ error: 'ai_limit' });

    const p = provider();
    const gemini = (m) => doFetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey() },
      body: JSON.stringify(buildPrompt(question, lang, ctx)),
      signal: AbortSignal.timeout(20_000)
    });
    try {
      let g = p === 'groq'
        ? await doFetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + groqKey() },
          body: JSON.stringify(buildChat(question, lang, ctx, groqModel)),
          signal: AbortSignal.timeout(15_000)
        })
        : await gemini(model);
      if (p === 'gemini' && RETRY.has(g.status) && fallbackModel && fallbackModel !== model) {
        console.warn('gemini', model, g.status, '→', fallbackModel);
        g = await gemini(fallbackModel);
      }
      if (!g.ok) {
        console.warn(p, g.status, (await g.text().catch(() => '')).slice(0, 300));
        return res.status(502).json({ error: g.status === 429 ? 'ai_quota' : 'ai_failed' });
      }
      const data = await g.json();
      const ans = p === 'groq' ? parseChat(data) : parseAnswer(data);
      if (!ans) return res.status(502).json({ error: 'ai_empty' });
      res.json(Object.assign(ans, { by: p === 'groq' ? 'Groq' : 'Gemini' }));
    } catch (e) {
      console.warn(p, e.message);
      res.status(502).json({ error: 'ai_failed' });
    }
  });
  return r;
}
