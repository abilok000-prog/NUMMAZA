// NUMMAZA: отправка писем с кодом через Gmail. Как установить — docs/EMAIL.md, способ 1.
// Ключ здесь не пишем: его создаёт setup() и хранит в «Настройки проекта» → «Свойства скрипта» → SECRET.

// Запустите один раз вручную: создаст ключ и попросит разрешение отправлять письма.
function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) {
    props.setProperty('SECRET', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  }
  console.log('Готово. Ключ: Настройки проекта → Свойства скрипта → SECRET. Писем на сегодня осталось: ' + MailApp.getRemainingDailyQuota());
}

function doPost(e) {
  try {
    return reply_(send_(e));
  } catch (err) {
    return reply_({ ok: false, error: 'send_failed ' + String((err && err.message) || err).slice(0, 150) });
  }
}

function send_(e) {
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret) return { ok: false, error: 'no_secret' };
  var m;
  try { m = JSON.parse(e.postData.contents); } catch (err) { return { ok: false, error: 'bad_json' }; }
  if (!m || m.secret !== secret) return { ok: false, error: 'bad_secret' };
  // ровно один получатель: запятые и пробелы не пропускаем
  if (!text_(m.to, 120) || !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(m.to)) return { ok: false, error: 'bad_to' };
  if (!text_(m.subject, 200) || !text_(m.text, 5000) || !text_(m.html, 20000)) return { ok: false, error: 'bad_fields' };
  if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, error: 'quota' };
  MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.text, htmlBody: m.html, name: text_(m.name, 60) ? m.name : 'NUMMAZA' });
  return { ok: true };
}

function text_(v, max) {
  return typeof v === 'string' && v.length > 0 && v.length <= max;
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
