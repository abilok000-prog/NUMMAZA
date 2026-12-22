// Отправка писем через Brevo (бесплатно до 300 писем в день, отправитель — ваш проверенный адрес, свой домен не нужен).
//   BREVO_API_KEY  — ключ API (Brevo → SMTP & API → API Keys)
//   MAIL_FROM      — адрес отправителя, подтверждённый в Brevo (Senders)
//   MAIL_FROM_NAME — имя отправителя (по умолчанию NUMMAZA)
// Без ключа письмо только пишется в лог сервера (разработка).

export function createMailer(env = process.env) {
  const key = env.BREVO_API_KEY;
  const from = env.MAIL_FROM;
  const name = env.MAIL_FROM_NAME || 'NUMMAZA';
  return {
    enabled: !!(key && from),
    async send({ to, subject, text, html }) {
      if (!key || !from) {
        console.log(`[mail:dev] → ${to} | ${subject}\n${text}`);
        return { dev: true };
      }
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { email: from, name }, to: [{ email: to }], subject, textContent: text, htmlContent: html }),
        signal: AbortSignal.timeout(10000)
      });
      if (!res.ok) throw new Error('brevo ' + res.status + ' ' + (await res.text()).slice(0, 200));
      return { sent: true };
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
