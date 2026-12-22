/* NUMMAZA 1.6 — профиль: имя и фото, почта для восстановления, «Мои данные», синхронизация, сброс пароля.
   Подключается к app.js через NZ.ext, как more.js. */
(function () {
  'use strict';
  const NZ = window.NZ;
  const EXT = NZ.ext;
  const app = () => NZ.app;
  const S = () => NZ.app.state;
  const ui = () => NZ.app.ui;
  const t = (...a) => NZ.t(...a);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const icon = (n, s) => NZ.icon(n, s);
  const serverOn = () => !!(NZ.api && NZ.api.enabled() && S().account && S().account.server && S().session);
  const RESEND_MS = 60000;
  const AVA_MAX = 60 * 1024; // как на сервере
  const AVA = 256;

  /* ================= АВАТАР ================= */
  const AVA_RE = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
  const validAva = (v) => typeof v === 'string' && AVA_RE.test(v);
  // Содержимое кружка: фото, а если его нет или строка подозрительная — первая буква имени
  NZ.avatarInner = function (who) {
    const p = who || S().account || {};
    return validAva(p.avatar) ? '<img src="' + p.avatar + '" alt="">' : esc((Array.from(String(p.name || '?').trim())[0] || '?').toUpperCase());
  };
  NZ.avatarHtml = (size, who) => '<span class="ava' + (size ? ' ava-' + size : '') + '" aria-hidden="true">' + NZ.avatarInner(who) + '</span>';

  /* ---------- Имя, фото и почта с сервера (чтобы совпадали на всех устройствах) ---------- */
  let meAt = 0; let meGen = 0; let meBusy = false;
  function applyUser(u) {
    const a = S().account;
    if (!a || !u || u.id !== a.userId) return false;
    const next = { name: u.name, avatar: u.avatar || null, email: u.email || null, emailVerified: !!u.emailVerified };
    if (Object.keys(next).every((k) => a[k] === next[k])) return false;
    Object.assign(a, next);
    NZ.save(S());
    return true;
  }
  // Не чаще раза в maxAge (по умолчанию 5 минут)
  NZ.refreshMe = async function (maxAge) {
    if (meBusy || !serverOn() || navigator.onLine === false || Date.now() - meAt < (maxAge === undefined ? 5 * 60000 : maxAge)) return;
    meBusy = true;
    const gen = meGen;
    try {
      const r = await NZ.api.call('/me');
      meAt = Date.now();
      if (gen === meGen && applyUser(r.user)) NZ.sync.safeRender(); // пока ждали, профиль не меняли здесь
    } catch (e) { /* без сети — в следующий раз */ }
    meBusy = false;
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && NZ.app) NZ.refreshMe(); });

  /* ================= ЭКРАН «ПРОФИЛЬ» ================= */
  function viewProfile() {
    const s = S();
    const a = s.account;
    const masked = a.login.indexOf('@') > 0 ? a.login.replace(/^(.).*(@.*)$/, '$1•••$2') : a.login.replace(/^(\+7\d)\d{5}(\d{4})$/, '$1•• ••• $2');
    const theme = ['light', 'dark', 'system'].map((k) => '<button type="button" data-a="theme" data-v="' + k + '" aria-pressed="' + (s.profile.theme === k) + '">' + esc(t('c.' + k)) + '</button>').join('');
    const fam = s.family && s.family.family;
    NZ.refreshMe(30000);
    return '<header class="page-head"><h1 class="h2">' + esc(t('prof.title')) + '</h1></header>' +
      '<section class="me-head">' + NZ.avatarHtml('xl') + '<h2 class="h3">' + esc(a.name) + '</h2><p class="small muted">' + esc(masked) + '</p><button type="button" class="btn btn-sm" data-a="meEdit">' + esc(t('me.edit')) + '</button></section>' +
      emailCard() +
      '<section class="card stack-14"><h2 class="small muted">' + esc(t('prof.budget')) + '</h2><label class="field"><span>' + esc(t('prof.income')) + '</span><input id="p-income" inputmode="numeric" data-ch="income" value="' + esc(String(s.profile.income || '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')) + '"></label><label class="field"><span>' + esc(t('prof.payday')) + '</span><select id="p-payday" data-ch="payday">' + Array.from({ length: 28 }, (_, i) => '<option value="' + (i + 1) + '" ' + (s.profile.payday === i + 1 ? 'selected' : '') + '>' + (i + 1) + '</option>').join('') + '</select></label></section>' +
      '<section class="card stack-14"><h2 class="small muted">' + esc(t('prof.appearance')) + '</h2><div class="field"><span>' + esc(t('c.theme')) + '</span><div class="seg seg-full" role="group" aria-label="' + esc(t('c.theme')) + '">' + theme + '</div></div><div class="field"><span>' + esc(t('c.lang')) + '</span>' + app().langSwitch().replace('seg-sm', 'seg-full') + '</div></section>' +
      EXT.notifCard() +
      EXT.profileCards.map((f) => f()).join('') +
      '<section class="card stack-10"><h2 class="small muted">' + esc(t('prof.data')) + '</h2>' +
      (serverOn() ? '<a class="li li-link" href="#family"><span class="grow">' + esc(t('fam.title')) + (fam ? ' · ' + esc(fam.name) : '') + '</span>' + icon('chev', 16) + '</a>' : '') +
      '<button type="button" class="li li-link" data-a="myData"><span class="grow">' + esc(t('me.data')) + '</span>' + icon('chev', 16) + '</button></section>' +
      '<button type="button" class="btn btn-lg btn-danger-t" data-a="logout">' + esc(t('prof.logout')) + '</button>' +
      '<button type="button" class="link center" data-a="news">' + esc(t('news.link') + ' ' + NZ.VERSION) + '</button><p class="small muted center">' + esc(t('prof.version')) + '</p>' +
      (NZ.api && NZ.api.enabled() && s.sync ? syncCard() : '');
  }
  EXT.views.profile = viewProfile;

  // Самая последняя строка: когда синхронизировано; по нажатию — подробности и кнопка
  function syncCard() {
    const sy = S().sync;
    const d = new Date(sy.lastAt);
    const last = sy.lastAt ? t('prof.syncOk', String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')) : t('prof.syncNever');
    const line = navigator.onLine === false ? t('prof.syncOffline') : sy.error ? t('prof.syncErr') : last;
    const more = [];
    if (line !== last) more.push(last);
    more.push(sy.outbox.length ? t('prof.syncPending', sy.outbox.length) : t('me.syncClean'));
    return '<div class="sync-foot"><button type="button" class="link small" data-a="syncToggle" aria-expanded="' + !!ui().syncOpen + '">' + esc(line) + '</button>' +
      (ui().syncOpen ? '<div class="stack-10" id="sync-status" role="status"><p class="small muted">' + more.map(esc).join('<br>') + '</p><button type="button" class="btn btn-sm" data-a="syncNow">' + esc(t('prof.syncNow')) + '</button></div>' : '') + '</div>';
  }
  EXT.actions.syncToggle = () => {
    ui().syncOpen = !ui().syncOpen; app().render();
    const el = document.getElementById('sync-status');
    if (el) el.scrollIntoView({ block: 'nearest' });
  };

  /* ---------- «Мои данные» ---------- */
  EXT.actions.myData = () => app().openSheet('myData');
  EXT.sheets.myData = function () {
    const s = S();
    const rules = Object.keys(s.rules);
    const row = (a, label, ic) => '<button type="button" class="li li-link" data-a="' + a + '"><span class="grow">' + esc(label) + '</span>' + (ic ? icon(ic, 16) : '') + '</button>';
    return [t('me.data'), '<div class="stack-6">' + row('exportCsv', t('exp.btn'), 'upload') +
      '<details' + (ui().rulesOpen ? ' open' : '') + '><summary class="li li-link" data-a="rulesToggle"><span class="grow">' + esc(t('prof.rules')) + ' · ' + rules.length + '</span></summary>' +
      (rules.length ? '<ul class="list">' + rules.map((k) => '<li class="li"><span class="grow">' + esc(k) + ' → ' + esc(NZ.catName(s.rules[k])) + '</span><button type="button" class="icon-btn icon-btn-sm" data-a="ruleDel" data-v="' + esc(k) + '" aria-label="' + esc(t('prof.ruleDel')) + '">' + icon('trash', 16) + '</button></li>').join('') + '</ul>' : '<p class="small muted">' + esc(t('prof.rulesNone')) + '</p>') + '</details>' +
      row('clearChat', t('prof.clearChat')) +
      (s.demo ? row('rmDemo', t('home.demoRm')) : '') +
      '<a class="li li-link danger-row" href="#delete"><span class="grow">' + esc(t('prof.delAcc')) + '</span></a></div>'];
  };
  // <details> открывает браузер сам (по ссылке data-a клик не отменяется); помним, чтобы не закрылся при перерисовке
  EXT.actions.rulesToggle = () => { ui().rulesOpen = !ui().rulesOpen; };

  /* ================= «ИЗМЕНИТЬ ПРОФИЛЬ» ================= */
  EXT.actions.meEdit = () => app().openSheet('me', { name: S().account.name, avatar: S().account.avatar || null });
  EXT.sheets.me = function () {
    const d = ui().sheetData;
    const c = d.crop;
    if (c) queueMicrotask(paint);
    const hasPhoto = !!(c || validAva(d.avatar));
    return [t('me.edit'), '<form class="stack-14" data-form="me" novalidate>' +
      (c ? '<canvas id="ava-crop" class="ava-crop" width="' + AVA + '" height="' + AVA + '" tabindex="0" role="img" aria-label="' + esc(t('me.cropL')) + '"></canvas>' +
        '<label class="field"><span>' + esc(t('me.zoom')) + '</span><input id="ava-zoom" type="range" min="1" max="4" step="0.05" value="' + c.z + '" data-in="avaZoom"></label><p class="small muted">' + esc(t('me.cropHint')) + '</p>'
        : '<div class="me-preview">' + NZ.avatarHtml('xl', { name: d.name, avatar: d.avatar }) + '</div>') +
      '<div class="me-photo"><label class="btn btn-sm file-btn"><input type="file" id="ava-file" accept="image/*" data-ch="avaFile">' + esc(t(hasPhoto ? 'me.other' : 'me.pick')) + '</label>' +
      (hasPhoto ? '<button type="button" class="btn btn-sm btn-danger-t" data-a="avaRemove">' + esc(t('me.remove')) + '</button>' : '') + '</div>' +
      '<label class="field"><span>' + esc(t('me.nick')) + '</span><input id="me-name" maxlength="40" autocomplete="nickname" data-in="meName" value="' + esc(d.name) + '"></label>' +
      (d.err ? '<p class="err-box" role="alert">' + esc(d.err) + '</p>' : '') +
      '<button type="submit" class="btn btn-primary btn-lg" ' + (d.busy ? 'disabled' : '') + '>' + esc(t('c.save')) + '</button></form>'];
  };
  EXT.input.meName = (el) => { ui().sheetData.name = el.value; };
  EXT.actions.avaRemove = () => { const d = ui().sheetData; d.crop = null; d.avatar = null; d.err = ''; app().renderSheet(); };

  // Читаем файл с учётом поворота из EXIF; нечитаемый (например HEIC в Chrome) — ошибка
  async function readImage(file) {
    let img;
    if (window.createImageBitmap) img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    else {
      const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
      img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    }
    if (!img.width || !img.height) throw new Error('empty');
    // большое фото сразу уменьшаем, чтобы перетаскивание не тормозило
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
    const g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, cv.width, cv.height);
    if (img.close) img.close();
    return cv;
  }
  EXT.change.avaFile = async function (el) {
    const file = el.files && el.files[0];
    const d = ui().sheetData;
    if (!file || !d) return;
    d.err = '';
    try {
      const img = await readImage(file);
      const k = AVA / Math.min(img.width, img.height);
      d.crop = { img, z: 1, x: (AVA - img.width * k) / 2, y: (AVA - img.height * k) / 2 };
    } catch (e) { d.crop = null; d.err = t('me.errRead'); }
    if (ui().sheetData !== d) return; // лист уже закрыли
    app().renderSheet();
  };
  const scaleOf = (c) => (AVA / Math.min(c.img.width, c.img.height)) * c.z;
  function clamp(c) {
    const k = scaleOf(c);
    c.x = Math.min(0, Math.max(AVA - c.img.width * k, c.x));
    c.y = Math.min(0, Math.max(AVA - c.img.height * k, c.y));
  }
  function draw(cv, c) {
    const g = cv.getContext('2d');
    const k = scaleOf(c);
    g.fillStyle = '#fff'; g.fillRect(0, 0, AVA, AVA); // у JPEG нет прозрачности
    g.imageSmoothingQuality = 'high';
    g.drawImage(c.img, c.x, c.y, c.img.width * k, c.img.height * k);
  }
  const crop = () => (ui().sheet === 'me' && ui().sheetData.crop) || null;
  function paint() { const cv = document.getElementById('ava-crop'); const c = crop(); if (cv && c) draw(cv, c); }
  function move(dx, dy) { const c = crop(); c.x += dx; c.y += dy; clamp(c); paint(); }
  EXT.input.avaZoom = (el) => {
    const c = crop();
    const k0 = scaleOf(c);
    c.z = Math.min(4, Math.max(1, +el.value || 1));
    const k = scaleOf(c) / k0; // масштаб вокруг центра кадра
    c.x = AVA / 2 - (AVA / 2 - c.x) * k; c.y = AVA / 2 - (AVA / 2 - c.y) * k;
    clamp(c); paint();
  };
  let drag = null;
  document.addEventListener('pointerdown', (e) => {
    if (e.target.id !== 'ava-crop') return;
    drag = { x: e.clientX, y: e.clientY };
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* старый браузер */ }
    e.preventDefault(); e.target.focus();
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.target.id !== 'ava-crop' || !crop()) return;
    const k = AVA / e.target.getBoundingClientRect().width;
    move((e.clientX - drag.x) * k, (e.clientY - drag.y) * k);
    drag = { x: e.clientX, y: e.clientY };
  });
  ['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, () => { drag = null; }));
  document.addEventListener('keydown', (e) => {
    if (e.target.id !== 'ava-crop' || !crop()) return;
    const step = e.shiftKey ? 32 : 8;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]; // фото едет за стрелкой
    if (by) { e.preventDefault(); move(by[0], by[1]); }
  });

  // Квадрат 256×256, WebP (или JPEG, если WebP не умеет) не больше 60 КБ
  function encode(c) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = AVA;
    draw(cv, c);
    for (let q = 0.9; q > 0.05; q -= 0.1) {
      let url = cv.toDataURL('image/webp', q);
      if (url.indexOf('data:image/webp') !== 0) url = cv.toDataURL('image/jpeg', q);
      if ((url.length - url.indexOf(',') - 1) * 0.75 <= AVA_MAX) return url;
    }
    return null;
  }

  EXT.forms.me = async function () {
    const d = ui().sheetData;
    const a = S().account;
    const name = document.getElementById('me-name').value.trim();
    const fail = (msg) => { d.busy = false; d.err = msg; if (ui().sheetData === d) app().renderSheet(); };
    d.name = name;
    if (!name || Array.from(name).length > 40) return fail(t('me.errName'));
    const avatar = d.crop ? encode(d.crop) : d.avatar;
    if (d.crop && !avatar) return fail(t('me.errRead'));
    const done = () => { if (ui().sheetData === d) app().closeSheet(); app().render(); app().toast(t('c.saved')); };
    if (a.server && NZ.api && NZ.api.enabled()) {
      const body = {};
      if (name !== a.name) body.name = name;
      if (avatar !== (a.avatar || null)) body.avatar = avatar;
      if (!Object.keys(body).length) { app().closeSheet(); return; }
      d.busy = true; d.err = ''; app().renderSheet();
      try {
        const r = await NZ.api.call('/me/profile', { method: 'PUT', body });
        meGen++;
        applyUser(r.user);
        done();
      } catch (e) {
        fail(e.code === 'offline' ? t('me.errOffline') : e.code === 'validation' ? t(e.data.fields && e.data.fields.name ? 'me.errName' : 'me.errPhoto') : t('me.errServer'));
      }
      return;
    }
    a.name = name; a.avatar = avatar;
    NZ.save(S());
    done();
  };

  /* ================= ПОЧТА ДЛЯ ВОССТАНОВЛЕНИЯ ================= */
  // Состояние формы живёт в памяти и привязано к аккаунту
  function mail() {
    const id = S().account.userId;
    if (!ui().mail || ui().mail.uid !== id) ui().mail = { uid: id, value: '', code: '', step: '', edit: false, err: '', note: '', until: 0, busy: false };
    return ui().mail;
  }
  const resendBtn = (action, until) => '<button type="button" class="link" data-a="' + action + '" data-until="' + until + '" ' + (until > Date.now() ? 'disabled' : '') + '>' + esc(resendText(until)) + '</button>';
  const resendText = (until) => (until > Date.now() ? t('rec.againIn', Math.ceil((until - Date.now()) / 1000)) : t('rec.again'));
  setInterval(() => {
    document.querySelectorAll('[data-until]').forEach((el) => { const u = +el.dataset.until; el.disabled = u > Date.now(); el.textContent = resendText(u); });
  }, 1000);
  const codeField = (id, key, val) => '<label class="field"><span>' + esc(t('rec.code')) + '</span><input id="' + id + '" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" data-in="' + key + '" value="' + esc(val || '') + '"></label>';

  function emailCard() {
    if (!serverOn()) return '';
    const a = S().account;
    const m = mail();
    const phone = a.login.indexOf('@') < 0;
    const head = '<section class="card stack-10" id="rec-card" aria-labelledby="rec-h"><h2 id="rec-h" class="small muted">' + esc(t('rec.section')) + '</h2>';
    const err = m.err ? '<p class="err-box" role="alert">' + esc(m.err) + '</p>' : '';
    const note = m.note ? '<p class="err-box" role="status">' + esc(m.note) + '</p>' : '';
    if (m.step === 'code') {
      return head + '<form class="stack-10" data-form="emailCode" novalidate><p class="small">' + esc(t('rec.sentTo', m.value)) + '</p>' + codeField('rec-code', 'recCode', m.code) + err +
        '<button class="btn btn-primary" type="submit" ' + (m.busy ? 'disabled' : '') + '>' + esc(t('rec.confirm')) + '</button></form><div class="row-between">' + resendBtn('emailResend', m.until) + '<button type="button" class="link" data-a="emailCancel">' + esc(t('c.cancel')) + '</button></div></section>';
    }
    if (a.email && !m.edit) {
      return head + '<p class="small">' + esc(t(a.emailVerified ? 'rec.has' : 'rec.hasNo', a.email.replace(/^(.).*(@.*)$/, '$1•••$2'))) + '</p>' + note + err +
        '<div class="row-between"><button type="button" class="link" data-a="emailEdit">' + esc(t('rec.change')) + '</button>' + (a.emailVerified ? '' : '<button type="button" class="link" data-a="emailConfirm">' + esc(t('rec.verify')) + '</button>') + '</div></section>';
    }
    return head + (phone && !a.email ? '<p class="rec-ask" role="note"><b>' + esc(t('rec.ask')) + '</b><span class="small">' + esc(t('rec.askS')) + '</span></p>' : '<p class="small muted">' + esc(t('rec.hint')) + '</p>') + note +
      '<form class="stack-10" data-form="email" novalidate><label class="field"><span>' + esc(t('rec.label')) + '</span><input id="rec-email" type="email" inputmode="email" autocomplete="email" data-in="recEmail" value="' + esc(m.value) + '" placeholder="name@mail.kz"></label>' + err +
      '<button class="btn btn-primary" type="submit" ' + (m.busy ? 'disabled' : '') + '>' + esc(t('rec.send')) + '</button></form>' +
      (m.edit ? '<button type="button" class="link" data-a="emailCancel">' + esc(t('c.cancel')) + '</button>' : '') + '</section>';
  }
  EXT.input.recEmail = (el) => { mail().value = el.value; };
  EXT.input.recCode = (el) => { mail().code = el.value; };
  const errText = (e) => (e.code === 'email_taken' ? t('rec.taken')
    : e.code === 'rate_limited' ? (e.data.retryAfter ? t('rec.wait', e.data.retryAfter) : t('auth.errRate'))
    : e.code === 'mail_failed' ? t('rec.mailFailed')
    : e.code === 'bad_code' ? t('rec.badCode', e.data.attemptsLeft)
    : e.code === 'code_expired' ? t('rec.expired')
    : e.code === 'validation' ? t('rec.errEmail')
    : e.code === 'offline' ? t('auth.errOffline') : t('auth.errServer'));
  async function sendEmail(email) {
    const m = mail();
    if (m.busy) return;
    m.busy = true; m.err = ''; m.note = ''; app().render();
    try {
      const r = await NZ.api.call('/me/email', { method: 'PUT', body: { email, lang: NZ.lang } });
      meGen++;
      applyUser(r.user);
      if (r.pending && r.mail) { Object.assign(m, { step: 'code', value: email.trim().toLowerCase(), code: '', until: Date.now() + RESEND_MS }); }
      else if (r.pending) { Object.assign(m, { step: '', edit: false, note: t('rec.mailOff') }); } // письмо не ушло: ничего не привязано
      else { Object.assign(m, { step: '', edit: false, value: '' }); app().toast(t('rec.saved')); }
    } catch (e) {
      m.err = errText(e);
      if (e.code === 'rate_limited' && e.data.retryAfter) m.until = Date.now() + e.data.retryAfter * 1000;
    }
    m.busy = false; app().render();
  }
  EXT.forms.email = () => {
    const v = document.getElementById('rec-email').value.trim();
    mail().value = v;
    if ((v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) || (!v && !S().account.email)) { mail().err = t('rec.errEmail'); app().render(); return; }
    return sendEmail(v); // пустая строка — убрать почту
  };
  EXT.forms.emailCode = async function () {
    const m = mail();
    const code = document.getElementById('rec-code').value.replace(/\D/g, '');
    if (m.busy) return;
    if (code.length !== 6) { m.err = t('rec.need6'); app().render(); return; }
    m.busy = true; m.err = ''; app().render();
    try {
      const r = await NZ.api.call('/me/email/verify', { method: 'POST', body: { code } });
      meGen++;
      applyUser(r.user);
      Object.assign(m, { step: '', edit: false, value: '', code: '', busy: false });
      app().render(); app().toast(t('rec.saved'));
      return;
    } catch (e) { m.err = errText(e); }
    m.busy = false; app().render();
  };
  Object.assign(EXT.actions, {
    emailEdit: () => { Object.assign(mail(), { edit: true, err: '', note: '', value: '' }); app().render(); },
    emailCancel: () => { Object.assign(mail(), { edit: false, step: '', err: '', note: '', value: '', code: '' }); app().render(); },
    emailConfirm: () => sendEmail(S().account.email),
    emailResend: () => sendEmail(mail().value)
  });

  /* ================= «ЗАБЫЛИ ПАРОЛЬ?» ================= */
  EXT.sheets.forgotServer = function () {
    const d = ui().sheetData;
    const err = d.err ? '<p class="err-box" role="alert">' + esc(d.err) + '</p>' : '';
    const back = '<button type="button" class="link" data-a="forgotBack">' + esc(t('rec.otherLogin')) + '</button>';
    if (d.step === 'off') return [t('rec.title'), '<div class="stack-14"><p>' + esc(t('rec.off')) + '</p><button type="button" class="btn btn-primary btn-lg" data-a="closeSheet" data-autofocus>' + esc(t('news.ok')) + '</button></div>'];
    if (d.step !== 'code') return [t('rec.title'), '<form class="stack-14" data-form="forgot1" novalidate><p class="muted">' + esc(t('rec.s1')) + '</p><label class="field"><span>' + esc(t('auth.login')) + '</span><input id="fg-login" data-autofocus autocomplete="username" data-in="fgLogin" value="' + esc(d.login === undefined ? ui().authLogin || '' : d.login) + '" placeholder="' + esc(t('auth.loginPh')) + '"></label>' + err + '<button class="btn btn-primary btn-lg" type="submit" ' + (d.busy ? 'disabled' : '') + '>' + esc(t('rec.send')) + '</button></form>'];
    return [t('rec.title'), '<form class="stack-14" data-form="forgot2" novalidate><p class="muted">' + esc(t('rec.s2')) + '</p>' + codeField('fg-code', 'fgCode', d.code) + '<label class="field"><span>' + esc(t('rec.newPw')) + '</span><input id="fg-pw" type="password" autocomplete="new-password" data-in="fgPw" value="' + esc(d.pw || '') + '"><span class="hint">' + esc(t('auth.pwHint')) + '</span></label>' + err + '<button class="btn btn-primary btn-lg" type="submit" ' + (d.busy ? 'disabled' : '') + '>' + esc(t('rec.reset')) + '</button></form><div class="row-between">' + resendBtn('forgotResend', d.until) + back + '</div>'];
  };
  EXT.input.fgLogin = (el) => { ui().sheetData.login = el.value; };
  EXT.input.fgCode = (el) => { ui().sheetData.code = el.value; };
  EXT.input.fgPw = (el) => { ui().sheetData.pw = el.value; };
  EXT.actions.forgotBack = () => { Object.assign(ui().sheetData, { step: '', err: '', code: '', pw: '' }); app().renderSheet(); };
  async function askCode(d) {
    d.busy = true; d.err = ''; app().renderSheet();
    try {
      const r = await NZ.api.pub('/auth/forgot', { method: 'POST', body: { login: d.login, lang: NZ.lang } });
      // mail зависит только от настройки сервера, а не от того, есть ли аккаунт
      d.step = r.mail === false ? 'off' : 'code';
      d.until = Date.now() + RESEND_MS;
    } catch (e) { d.err = e.code === 'validation' ? t('auth.errLogin') : e.code === 'offline' ? t('auth.errOffline') : e.code === 'rate_limited' ? t('auth.errRate') : t('auth.errServer'); }
    d.busy = false; app().renderSheet();
  }
  EXT.forms.forgot1 = () => { const d = ui().sheetData; d.login = document.getElementById('fg-login').value.trim(); if (!d.busy) return askCode(d); };
  EXT.actions.forgotResend = () => { const d = ui().sheetData; if (!d.busy) return askCode(d); };
  EXT.forms.forgot2 = async function () {
    const d = ui().sheetData;
    d.code = document.getElementById('fg-code').value.replace(/\D/g, '');
    d.pw = document.getElementById('fg-pw').value;
    if (d.busy) return;
    if (d.code.length !== 6) { d.err = t('rec.need6'); app().renderSheet(); return; }
    if (d.pw.length < 8 || !/[a-zа-яәғқңөұүһі]/i.test(d.pw) || !/\d/.test(d.pw)) { d.err = t('auth.errPw'); app().renderSheet(); return; }
    d.busy = true; d.err = ''; app().renderSheet();
    try {
      const r = await NZ.api.pub('/auth/reset', { method: 'POST', body: { login: d.login, code: d.code, password: d.pw } });
      const user = NZ.api.adopt(r);
      app().closeSheet();
      await app().serverAuthDone('in', user);
      app().toast(t('rec.done'));
      return;
    } catch (e) {
      d.err = e.code === 'validation' ? t('auth.errPw') : errText(e);
    }
    d.busy = false; app().renderSheet();
  };
})();
