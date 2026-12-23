// Отправка писем. Два способа, хватает одного:
//   Gmail — через свой скрипт Google Apps Script (docs/gmail-script.gs, около 100 писем в день):
//     GMAIL_SCRIPT_URL    — адрес веб-приложения, https://script.google.com/macros/s/…/exec
//     GMAIL_SCRIPT_SECRET — тот же ключ, что в свойствах скрипта (SECRET)
//   Brevo:
//     BREVO_API_KEY  — ключ API (Brevo → SMTP & API → API Keys)
//     MAIL_FROM      — адрес отправителя, подтверждённый в Brevo (Senders)
//     MAIL_FROM_NAME — имя отправителя (по умолчанию NUMMAZA)
// Если заданы оба, работает Brevo. Без настроек письмо с кодом пишется в лог только при разработке.

const GMAIL_URL_RE = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/;

export function createMailer(env = process.env, fetchFn = fetch) {
  const val = (k) => String(env[k] || '').trim();
  const name = val('MAIL_FROM_NAME') || 'NUMMAZA';
  const brevo = val('BREVO_API_KEY') && val('MAIL_FROM');
  const url = val('GMAIL_SCRIPT_URL');
  const secret = val('GMAIL_SCRIPT_SECRET');
  const gmail = !brevo && !!secret && GMAIL_URL_RE.test(url);
  const live = !!(env.RENDER || env.DATABASE_URL || env.NODE_ENV === 'production');
  if (!brevo && !gmail && (url || secret)) {
    console.error('mail gmail: ' + (!url || !secret ? 'нужны обе переменные, GMAIL_SCRIPT_URL и GMAIL_SCRIPT_SECRET' : 'GMAIL_SCRIPT_URL должен начинаться с https://script.google.com/macros/s/ и кончаться на /exec'));
  }

  async function viaBrevo({ to, subject, text, html }) {
    const res = await fetchFn('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': val('BREVO_API_KEY'), 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { email: val('MAIL_FROM'), name }, to: [{ email: to }], subject, textContent: text, htmlContent: html }),
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) throw new Error('brevo ' + res.status + ' ' + (await res.text()).slice(0, 200));
    return { sent: true };
  }

  // Apps Script всегда отвечает 302 → 200, даже при ошибке: успех только ok:true в JSON.
  // Ключ идёт в теле, а не в адресе: при переходе по 302 тело не пересылается.
  async function viaGmail({ to, subject, text, html }) {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret, to, subject, text, html, name }),
      signal: AbortSignal.timeout(25000)
    });
    const raw = await res.text();
    let body = null;
    try { body = JSON.parse(raw); } catch { /* страница входа или ошибки Google */ }
    if (!res.ok || !body) throw new Error(`gmail ${res.status} not_json: проверьте доступ «Все» (Anyone) у веб-приложения`);
    if (body.ok !== true) throw new Error('gmail ' + String(body.error || 'unknown').slice(0, 200));
    return { sent: true };
  }

  return {
    enabled: !!(brevo || gmail),
    async send(mail) {
      if (brevo) return viaBrevo(mail);
      if (gmail) return viaGmail(mail);
      // код из письма — это доступ к аккаунту: в лог рабочего сервера он не попадает
      if (live) console.log('[mail:off] письмо не отправлено: почта не настроена, см. docs/EMAIL.md');
      else console.log(`[mail:dev] → ${mail.to} | ${mail.subject}\n${mail.text}`);
      return { dev: true };
    }
  };
}

// Письма с кодом: чёрный текст на белом, без картинок. reset — новый пароль, verify — подтверждение почты.
const T = {
  ru: {
    hello: 'Здравствуйте', expires: 'Код действует 15 минут.',
    reset: { subject: 'NUMMAZA: код для нового пароля', line: 'Ваш код для нового пароля:', note: 'Если вы не меняли пароль, просто удалите это письмо.' },
    verify: { subject: 'NUMMAZA: подтвердите почту', line: 'Ваш код для подтверждения почты:', note: 'Если вы не добавляли эту почту в NUMMAZA, просто удалите это письмо.' }
  },
  kk: {
    hello: 'Сәлеметсіз бе', expires: 'Код 15 минут жарамды.',
    reset: { subject: 'NUMMAZA: жаңа құпиясөз коды', line: 'Жаңа құпиясөз қоюға арналған код:', note: 'Құпиясөзді өзгертпеген болсаңыз, бұл хатты өшіре салыңыз.' },
    verify: { subject: 'NUMMAZA: поштаңызды растаңыз', line: 'Поштаны растау коды:', note: 'Бұл поштаны NUMMAZA-ға қоспаған болсаңыз, хатты өшіре салыңыз.' }
  },
  en: {
    hello: 'Hello', expires: 'The code works for 15 minutes.',
    reset: { subject: 'NUMMAZA: your new password code', line: 'Your code for a new password:', note: 'If you did not ask for it, just delete this email.' },
    verify: { subject: 'NUMMAZA: confirm your email', line: 'Your code to confirm this email:', note: 'If you did not add this email to NUMMAZA, just delete this message.' }
  }
};
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function codeEmail(kind, lang, name, code) {
  const t = T[lang] || T.ru;
  const k = t[kind];
  const text = `${t.hello}, ${name}!\n\n${k.line} ${code}\n\n${t.expires} ${k.note}\n\nNUMMAZA`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#000;background:#fff;max-width:460px">
<p>${escHtml(t.hello)}, ${escHtml(name)}!</p><p>${escHtml(k.line)}</p>
<p style="font-size:30px;font-weight:700;letter-spacing:6px">${code}</p>
<p style="color:#555;font-size:13px">${escHtml(t.expires)} ${escHtml(k.note)}</p><p>NUMMAZA</p></div>`;
  return { subject: k.subject, text, html };
}
export const resetEmail = (lang, name, code) => codeEmail('reset', lang, name, code);
export const verifyEmail = (lang, name, code) => codeEmail('verify', lang, name, code);
