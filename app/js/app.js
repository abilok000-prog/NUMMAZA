/* NUMMAZA — интерфейс. Одна страница, маршруты через #hash, данные в localStorage. */
(function () {
  'use strict';
  const NZ = window.NZ;
  const t = (...a) => NZ.t(...a);
  const M = (n, o) => NZ.money(n, o);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const today = () => NZ.today();
  const EXT = NZ.ext;

  let S = NZ.load();
  const SERVER = () => !!(NZ.api && NZ.api.enabled());
  // На сервере аккаунт без токена = нужно войти заново
  if (SERVER() && S.account && S.account.server && !NZ.api.hasSession()) S.session = false;
  if (NZ.syncResetBase) NZ.syncResetBase(S);
  const ui = {
    route: 'home', sheet: null, sheetData: null, toast: null, showFormula: false, calYm: null, selDay: null,
    envFilter: 'all', authMode: null, pwShow: false, authErr: {}, importing: null, importResult: null, importErr: null,
    thinking: false, recapIdx: 0, hideSums: true, add: null, opsQuery: '', opsReview: false, onbErr: null, returnFocus: null
  };

  /* ---------- Иконки: единый набор NZ.ICONS (icons.js) ---------- */
  const icon = (n, s) => NZ.icon(n, s);
  const logo = (s) => '<svg width="' + s + '" height="' + s + '" viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" style="fill:var(--accent)"></rect><path d="M10 26V10l16 16V10" fill="none" style="stroke:var(--on-accent)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';

  /* ---------- Язык и тема ---------- */
  function applyPrefs() {
    NZ.lang = S.profile.lang || NZ.detectLang();
    document.documentElement.lang = NZ.lang;
    const th = S.profile.theme;
    if (th === 'light' || th === 'dark') document.documentElement.setAttribute('data-app-theme', th);
    else document.documentElement.removeAttribute('data-app-theme');
    paintBars();
  }
  // Полоса статуса и нижняя системная полоса — в цвет фона темы (--bg), значки читаемые
  let barsKey = '';
  function paintBars() {
    const dark = isDark();
    const hex = dark ? '#000000' : '#F5F5F7';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', hex);
    const n = window.NummazaNative;
    if (barsKey === hex || !n || typeof n.setBars !== 'function') return;
    barsKey = hex;
    try { n.setBars(hex, dark); } catch (e) { /* старый APK */ }
  }
  // Слабый телефон: размытие тормозит прокрутку — плавающие слои становятся сплошными
  if (navigator.deviceMemory <= 3 || (/Android/.test(navigator.userAgent) && navigator.hardwareConcurrency <= 4)) document.documentElement.classList.add('no-glass');
  const isDark = () => S.profile.theme === 'dark' || (S.profile.theme !== 'light' && ((document.documentElement.getAttribute('data-theme') === 'dark') || (!document.documentElement.getAttribute('data-theme') && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches)));
  const langSwitch = () => '<div class="seg seg-sm" role="group" aria-label="' + esc(t('c.lang')) + '">' + [['RU', 'ru'], ['ҚАЗ', 'kk'], ['EN', 'en']].map(([l, k]) => '<button type="button" data-a="lang" data-v="' + k + '" aria-pressed="' + (NZ.lang === k) + '">' + l + '</button>').join('') + '</div>';
  const themeBtn = () => '<button type="button" class="icon-btn" data-a="themeToggle" aria-label="' + esc(isDark() ? t('c.toLight') : t('c.toDark')) + '">' + icon(isDark() ? 'sun' : 'moon') + '</button>';

  /* ---------- Сохранение, тост с отменой ---------- */
  let shared = null; // файл из «Поделиться» (см. pullShared)
  function commit() { NZ.save(S); render(); }
  let toastTimer = null;
  function toast(msg, undoFn) {
    ui.toast = { msg, undo: undoFn || null };
    clearTimeout(toastTimer);
    renderToast();
    toastTimer = setTimeout(() => { ui.toast = null; renderToast(); }, 5000);
  }
  function renderToast() {
    const el = document.getElementById('toast');
    if (!el) return;
    el.innerHTML = ui.toast ? '<div class="toast-in"><span>' + esc(ui.toast.msg) + '</span>' + (ui.toast.undo ? '<button type="button" data-a="undo">' + esc(t('c.undo')) + '</button>' : '') + '</div>' : '';
  }
  // Снимок состояния для отмены
  const snapshot = () => JSON.stringify(S);
  const restore = (snap) => () => { S = JSON.parse(snap); NZ.save(S); applyPrefs(); render(); };

  /* ---------- Маршруты ---------- */
  const ROUTES = ['home', 'envelopes', 'numa', 'statements', 'goals', 'profile', 'recap', 'delete', 'ops'];
  const TABS = [['home', 'house'], ['envelopes', 'env'], ['numa', 'chat'], ['goals', 'flag'], ['ops', 'list']];
  const PARENT = { statements: 'ops', wallet: 'profile', family: 'profile', delete: 'profile' }; // куда ведёт «назад», если экран открыт сразу по ссылке
  const parentOf = (r) => PARENT[r] || 'home';
  const hashRoute = () => { const h = (location.hash || '').replace('#', ''); return ROUTES.includes(h) || EXT.views[h] ? h : 'home'; };
  const readRoute = () => { ui.route = hashRoute(); };

  /* История. В каждой записи браузера лежит {i — номер, r — экран, sheet — запись открытого листа,
     d — сколько шагов до прошлого экрана (0 — его нет), p — какой он, k и pk — ключи прокрутки}.
     Открыли лист — добавили запись, поэтому системное «назад» закрывает лист, а не экран. Закрыли крестиком —
     запись остаётся запасной: её займёт следующий лист или экран, а «назад» её пропустит. */
  let cur = { nz: 1, i: 0, r: 'home', d: 0, p: null, k: 0, pk: null };
  let histOk = true; // страница без адреса (srcdoc) не умеет pushState — тогда просто #hash
  const scrolls = {};
  function setHist(method, st, hash) {
    if (!histOk) return false;
    try { history[method](st, '', hash); cur = st; return true; } catch (e) { histOk = false; return false; }
  }
  const nextScreen = (r, i) => ({ nz: 1, i, r, d: cur.sheet ? (cur.d || 0) + 1 : 1, p: cur.r, k: i, pk: cur.k });
  function startHist() {
    readRoute();
    const st = history.state;
    if (st && st.nz && st.r === ui.route) cur = st; else setHist('replaceState', Object.assign({}, cur, { r: ui.route }));
    try { history.scrollRestoration = 'manual'; } catch (e) { /* старый браузер */ }
  }
  function enter(r, back) {
    ui.route = r; ui.sheet = null;
    if (NZ.back) NZ.back.reset();
    if (!S.session || !S.account) return;
    render();
    window.scrollTo(0, back ? scrolls[cur.k] || 0 : 0);
  }
  function go(r) {
    if (r === ui.route) { render(); return; }
    scrolls[cur.k] = window.scrollY;
    // Запись закрытого листа занимаем новым экраном — лишнего шага в истории нет
    const ok = cur.sheet ? setHist('replaceState', { nz: 1, i: cur.i, r, d: 1, p: cur.r, k: cur.i, pk: cur.k }, '#' + r) : setHist('pushState', nextScreen(r, cur.i + 1), '#' + r);
    if (ok) enter(r); else location.hash = r;
  }
  // Ровно один экран назад
  function goBack() {
    if (cur.d && histOk) { history.go(-cur.d); return; }
    const r = parentOf(ui.route);
    if (r === ui.route) return;
    if (setHist('replaceState', { nz: 1, i: cur.i, r, d: 0, p: null, k: cur.i, pk: null }, '#' + r)) enter(r); else location.hash = r;
  }
  function onNav() {
    const h = hashRoute();
    if (!histOk) { if (h !== ui.route || ui.sheet) enter(h); return; }
    let st = history.state;
    if (st && st.nz && st.i === cur.i) return; // эту запись уже показали (popstate и hashchange приходят парой)
    if (NZ.back) NZ.back.reset();
    scrolls[cur.k] = window.scrollY;
    if (!st || !st.nz) { // адрес сменили напрямую: ссылка, location.hash
      st = h === cur.r ? Object.assign({}, cur, { i: cur.i + 1, sheet: 1, d: cur.d ? cur.d + 1 : 0 }) : nextScreen(h, cur.i + 1);
      setHist('replaceState', st);
      enter(h);
      return;
    }
    const prev = cur; cur = st;
    const same = prev.sheet && st.i === prev.i - 1 && st.r === prev.r;
    if (same && ui.sheet) { closeSheet(); return; }
    if (same) { history.back(); return; } // лист уже закрыт — этот шаг для человека пустой
    enter(st.r, st.i < prev.i);
  }
  const inApp = () => !!(S.account && S.session && S.profile.onboarded && !(EXT.lock && EXT.lock.active()));
  // Системная кнопка «назад» на Android: true — обработали сами, false — можно выходить из приложения
  function onBack() {
    if (ui.sheet) { closeSheet(); return true; }
    if (S.account && S.session && !S.profile.onboarded && S.profile.onbStep) { A.onbBack(); return true; }
    if (!inApp() || ui.route === 'home') return false;
    goBack();
    return true;
  }
  // Для свайпа (back.js): прошлый экран строкой HTML и его прокрутка
  function prevScreen() {
    const r = cur.d ? cur.p : parentOf(ui.route);
    const now = ui.route;
    try { ui.route = r; return { html: screenHtml(), y: cur.d ? scrolls[cur.pk] || 0 : 0 }; } catch (e) { return null; } finally { ui.route = now; }
  }
  const canSwipeBack = () => inApp() && ui.route !== 'home' && !ui.sheet;

  /* ---------- Главный рендер ---------- */
  // Защита от повторного входа: замена innerHTML снимает фокус с поля, и его событие change может вызвать render() внутри render()
  let rendering = false; let pending = false;
  function render() {
    if (rendering) { pending = true; return; }
    rendering = true;
    try { renderNow(); } finally { rendering = false; }
    if (pending) { pending = false; render(); }
  }
  function renderNow() {
    applyPrefs();
    const app = document.getElementById('app');
    let html;
    if (!S.account || !S.session) html = viewAuth();
    else if (EXT.lock && EXT.lock.active()) html = EXT.lock.view();
    else if (!S.profile.onboarded) html = viewOnboarding();
    else html = screenHtml();
    app.innerHTML = (navigator.onLine === false ? '<div class="offline" role="status">' + icon('wifi', 16) + esc(t('c.offline')) + '</div>' : '') + html;
    renderSheet();
    renderToast();
    if (shared && S.account && S.session && !ui.importing) setTimeout(useShared, 0);
    if (ui.route === 'numa') { const log = document.getElementById('chatlog'); if (log) log.scrollTop = log.scrollHeight; }
    if (!ui.animOnce && S.account && S.session && S.profile.onboarded && ui.route === 'home') { ui.animOnce = true; introAnim(); }
  }

  const screenHtml = () => (ui.route === 'recap' ? viewRecap() : ui.route === 'delete' ? viewDelete() : shell());

  /* ---------- Заставка и анимация входа ---------- */
  // Заставка при открытии приложения: рисуется логотип, затем экран плавно растворяется.
  // Первый показ «Обзора»: карточки поднимаются по очереди, сумма «Сегодня можно» считается от нуля,
  // график плана прорисовывается слева направо. При «уменьшить движение» в системе — без анимации.
  // Автотесты (navigator.webdriver) тоже без анимации: иначе сумма читается посреди отсчёта
  const reducedMotion = () => !!(navigator.webdriver || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
  let introDelay = 0;
  (function splash() {
    if (reducedMotion() || NZ._noSplash) return;
    const el = document.createElement('div');
    el.id = 'splash';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<svg class="sp-logo" viewBox="0 0 36 36"><rect width="36" height="36" rx="10" style="fill:var(--accent)"></rect><path pathLength="1" d="M10 26V10l16 16V10" fill="none" style="stroke:var(--on-accent)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"></path></svg><span class="sp-name">nummaza</span>';
    document.body.appendChild(el);
    introDelay = 950;
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); introDelay = 0; }, introDelay);
  })();

  function introAnim() {
    const main = document.getElementById('main');
    if (!main || reducedMotion()) return;
    const delay = introDelay;
    main.style.setProperty('--intro', delay + 'ms');
    const items = [];
    Array.from(main.children).forEach((c) => { if (c.classList.contains('home-grid')) items.push(...c.children); else items.push(c); });
    items.forEach((c, i) => { c.style.setProperty('--k', Math.min(i, 8)); c.classList.add('rise'); });
    const v = main.querySelector('.safe-v');
    const target = v ? +v.getAttribute('data-count') : 0;
    if (!v || !target) return;
    v.textContent = M(0);
    const dur = 900;
    setTimeout(() => {
      const t0 = performance.now();
      const step = (now) => {
        if (!v.isConnected) return;
        const k = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - k, 3);
        v.textContent = M(k < 1 ? Math.round((target * e) / 10) * 10 : target);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, delay + 150);
  }

  function shell() {
    const tab = ui.route === 'statements' ? 'ops' : ui.route; // выписки живут внутри «Операций»
    const nav = '<nav class="tabbar" aria-label="' + esc(t('c.menu')) + '">' + '<a class="brand" href="#home">' + logo(30) + '<span>nummaza</span></a>' + TABS.map(([r, i]) => '<a href="#' + r + '" ' + (tab === r ? 'aria-current="page"' : '') + '>' + icon(i, 22) + '<span>' + esc(t('nav.' + r)) + '</span></a>').join('') + '<a class="side-only" href="#profile" ' + (ui.route === 'profile' ? 'aria-current="page"' : '') + '>' + '<span class="ava ava-sm" aria-hidden="true">' + esc((S.account.name || '?')[0].toUpperCase()) + '</span><span>' + esc(t('nav.profile')) + '</span></a></nav>';
    const fab = ['home', 'envelopes', 'ops', 'wallet', 'family'].includes(ui.route) ? '<button type="button" class="fab" data-a="openAdd" aria-label="' + esc(t('nav.add')) + '">' + icon('plus', 26) + '</button>' : '';
    const views = { home: viewHome, envelopes: viewEnvelopes, numa: viewNuma, statements: viewStatements, goals: viewGoals, profile: viewProfile, ops: viewOps };
    let html = (views[ui.route] || EXT.views[ui.route])();
    // Вложенным экранам ставим «назад» в шапку здесь, одинаково для всех
    if (['statements', 'wallet', 'family', 'profile'].includes(ui.route)) html = html.replace('<header class="page-head">', '<header class="page-head"><button type="button" class="icon-btn back-btn" data-a="back" aria-label="' + esc(t('c.back')) + '">' + icon('back', 22) + '</button>');
    return '<div class="layout">' + nav + '<main class="main" id="main">' + html + '</main>' + fab + '</div>';
  }

  /* ================= ВХОД / РЕГИСТРАЦИЯ ================= */
  function viewAuth() {
    const mode = ui.authMode || (S.account ? 'in' : 'up');
    const e = ui.authErr;
    const err = (k) => (e[k] ? '<span class="err" id="err-' + k + '">' + esc(e[k]) + '</span>' : '');
    const locked = !SERVER() && S.auth.lockedUntil > Date.now();
    const busy = ui.authBusy;
    return '<div class="solo"><div class="solo-in">' +
      '<div class="row-between"><div class="brand-row">' + logo(32) + '<b>nummaza</b></div><div class="row-gap">' + langSwitch() + themeBtn() + '</div></div>' +
      '<div class="stack-6 mt-16"><h1 class="h1">' + esc(mode === 'in' ? t('auth.titleIn') : t('auth.titleUp')) + '</h1><p class="muted">' + esc(t('auth.tagline')) + '</p></div>' +
      (shared ? '<p class="note" id="shared-note">' + icon('file', 18) + '<span>' + esc(t('st.shared', shared.name)) + '</span></p>' : '') +
      '<div class="seg seg-full" role="group" aria-label="' + esc(t('auth.mode')) + '"><button type="button" data-a="authMode" data-v="in" aria-pressed="' + (mode === 'in') + '">' + esc(t('auth.signIn')) + '</button><button type="button" data-a="authMode" data-v="up" aria-pressed="' + (mode === 'up') + '">' + esc(t('auth.signUp')) + '</button></div>' +
      '<form class="stack-14" data-form="auth" novalidate>' +
      (mode === 'up' ? '<label class="field"><span>' + esc(t('auth.name')) + '</span><input id="a-name" name="name" autocomplete="given-name" placeholder="' + esc(t('auth.namePh')) + '" value="' + esc(ui.authName || '') + '" aria-invalid="' + !!e.name + '">' + err('name') + '</label>' : '') +
      '<label class="field"><span>' + esc(t('auth.login')) + '</span><input id="a-login" name="login" autocomplete="username" inputmode="email" placeholder="' + esc(t('auth.loginPh')) + '" value="' + esc(ui.authLogin || '') + '" aria-invalid="' + !!e.login + '">' + err('login') + '</label>' +
      '<div class="field"><div class="row-between"><label for="a-pw">' + esc(t('auth.password')) + '</label>' + (mode === 'in' ? '<button type="button" class="link" data-a="forgot">' + esc(t('auth.forgot')) + '</button>' : '') + '</div><div class="pw"><input id="a-pw" name="pw" type="' + (ui.pwShow ? 'text' : 'password') + '" autocomplete="' + (mode === 'in' ? 'current-password' : 'new-password') + '" placeholder="••••••••" aria-invalid="' + !!e.pw + '"><button type="button" class="icon-btn" data-a="pwToggle" aria-pressed="' + ui.pwShow + '" aria-label="' + esc(ui.pwShow ? t('auth.hide') : t('auth.show')) + '">' + icon('eye') + '</button></div>' + (mode === 'up' && !e.pw ? '<span class="hint">' + esc(t('auth.pwHint')) + '</span>' : '') + err('pw') + '</div>' +
      (mode === 'up' ? '<label class="check"><input type="checkbox" id="a-agree" name="agree"><span>' + esc(t('auth.agree')) + '</span></label>' + err('agree') : '') +
      (e.form ? '<p class="err-box" role="alert">' + esc(e.form) + '</p>' : '') +
      '<button class="btn btn-primary btn-lg" type="submit" ' + ((locked && mode === 'in') || busy ? 'disabled' : '') + '>' + esc(busy ? (mode === 'in' ? t('auth.busyIn') : t('auth.busyUp')) : (mode === 'in' ? t('auth.ctaIn') : t('auth.ctaUp'))) + '</button></form>' +
      '<p class="note">' + icon('lock', 18) + '<span>' + esc(SERVER() ? t('auth.noteServer') : t('auth.note')) + '</span></p></div></div>';
  }
  const normLogin = (s) => {
    const v = String(s || '').trim().toLowerCase();
    if (/^\S+@\S+\.\S+$/.test(v)) return v;
    let d = v.replace(/\D/g, '');
    if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
    if (d.length === 10) d = '7' + d;
    return d.length === 11 && d[0] === '7' ? '+' + d : null;
  };
  // Регистрация и вход через сервер (app/js/api.js). Данные затем синхронизируются (app/js/sync.js).
  async function serverAuth(mode, name, login, pw) {
    ui.authBusy = true; ui.authErr = {}; render();
    let user;
    try {
      user = mode === 'up' ? await NZ.api.register(name, login, pw) : await NZ.api.login(login, pw);
    } catch (err) {
      ui.authBusy = false;
      const c = err.code;
      const f = (err.data && err.data.fields) || {};
      if (c === 'validation') ui.authErr = { name: f.name ? t('auth.errName') : undefined, login: f.login ? t('auth.errLogin') : undefined, pw: f.password ? t('auth.errPw') : undefined };
      else if (c === 'login_taken') ui.authErr = { form: t('auth.errTaken') };
      else if (c === 'bad_credentials' && S.account && S.account.server && S.account.login === login && S.txs.length) ui.authErr = { form: t('auth.errMoved') };
      else if (c === 'bad_credentials') ui.authErr = { form: err.data.attemptsLeft ? t('auth.errWrong', err.data.attemptsLeft) : t('auth.errBad') };
      else if (c === 'locked') ui.authErr = { form: t('auth.errLocked', err.data.minutes || 15) };
      else if (c === 'offline') ui.authErr = { form: t('auth.errOffline') };
      else if (c === 'rate_limited') ui.authErr = { form: t('auth.errRate') };
      else ui.authErr = { form: t('auth.errServer') };
      render(); focusFirstError(); return;
    }
    // Другой человек на этом устройстве — начинаем с чистого состояния (язык и тема остаются).
    // Вход: данные берём с сервера. Регистрация: введённое на устройстве до неё сохраняем и отправляем.
    return serverAuthDone(mode, user);
  }
  // Конец входа через сервер: состояние устройства, синхронизация, переход на «Обзор»
  async function serverAuthDone(mode, user) {
    const sameUser = !!(S.account && S.account.server && S.account.userId === user.id);
    // Тот же логин, но новый id: база сервера заменена, аккаунт создан заново. Человек тот же — данные телефона сохраняем.
    const samePerson = !sameUser && !!(S.account && S.account.server && S.account.login === user.login);
    const reset = samePerson ? false : mode === 'in' ? !sameUser : !!(S.account && S.account.server && !sameUser);
    if (reset) {
      const keep = { lang: S.profile.lang || NZ.lang, theme: S.profile.theme };
      S = NZ.defaultState();
      S.profile.lang = keep.lang; S.profile.theme = keep.theme;
    }
    if (!S.profile.lang) S.profile.lang = NZ.lang;
    S.account = { name: user.name, login: user.login, userId: user.id, server: true, email: user.email || null };
    S.session = true;
    S.sync = S.sync && sameUser ? S.sync : { cursor: 0, outbox: [], lastAt: 0, error: null, clock: 0 };
    if (samePerson) S.family = null; // семья была в старой базе
    if (mode === 'up' || samePerson) NZ.syncEnqueueAll(S); // профиль и всё введённое до регистрации — на сервер
    else NZ.syncResetBase(S);
    NZ.save(S);
    ui.authErr = {}; ui.authName = ''; ui.authLogin = ''; ui.authBusy = false;
    ui.route = 'home';
    if (location.hash !== '#home') history.replaceState(null, '', '#home');
    await NZ.sync.run(); // при входе забираем данные с сервера
    render();
  }
  async function submitAuth(form) {
    const mode = ui.authMode || (S.account ? 'in' : 'up');
    const name = form.name ? form.name.value.trim() : '';
    const login = normLogin(form.login.value);
    const pw = form.pw.value;
    ui.authName = name; ui.authLogin = form.login.value;
    const e = {};
    if (mode === 'up') {
      if (!name) e.name = t('auth.errName');
      if (!login) e.login = t('auth.errLogin');
      if (pw.length < 8 || !/[a-zа-яәғқңөұүһі]/i.test(pw) || !/\d/.test(pw)) e.pw = t('auth.errPw');
      if (!form.agree.checked) e.agree = t('auth.errAgree');
      if (!SERVER() && !Object.keys(e).length && S.account) e.form = t('auth.errExists');
      ui.authErr = e;
      if (Object.keys(e).length) { render(); focusFirstError(); return; }
      if (SERVER()) return serverAuth('up', name, login, pw);
      const salt = NZ.uid();
      S.account = { name, login, salt, hash: await NZ.hash(salt, pw), createdAt: today() };
      S.session = true;
      if (!S.profile.lang) S.profile.lang = NZ.lang;
      ui.authErr = {}; ui.authName = ''; ui.authLogin = '';
      commit();
      return;
    }
    if (SERVER()) {
      if (!login) { ui.authErr = { login: t('auth.errLogin') }; render(); focusFirstError(); return; }
      return serverAuth('in', '', login, pw);
    }
    if (S.auth.lockedUntil > Date.now()) { ui.authErr = { form: t('auth.errLocked', Math.ceil((S.auth.lockedUntil - Date.now()) / 60000)) }; render(); return; }
    if (!S.account) { ui.authErr = { form: t('auth.errNoAccount') }; render(); return; }
    if (!login) { ui.authErr = { login: t('auth.errLogin') }; render(); focusFirstError(); return; }
    const ok = login === S.account.login && (await NZ.hash(S.account.salt, pw)) === S.account.hash;
    if (!ok) {
      S.auth.fails = (S.auth.fails || 0) + 1;
      if (S.auth.fails >= 5) { S.auth.lockedUntil = Date.now() + 15 * 60000; S.auth.fails = 0; ui.authErr = { form: t('auth.errLocked', 15) }; }
      else ui.authErr = { form: t('auth.errWrong', 5 - S.auth.fails) };
      NZ.save(S); render(); return;
    }
    S.auth = { fails: 0, lockedUntil: 0 }; S.session = true; ui.authErr = {}; ui.authLogin = '';
    ui.route = 'home';
    if (location.hash !== '#home') history.replaceState(null, '', '#home');
    commit();
  }
  function focusFirstError() { const el = document.querySelector('[aria-invalid="true"]'); if (el) el.focus(); }

  /* ================= ОНБОРДИНГ ================= */
  function viewOnboarding() {
    const step = S.profile.onbStep || 0;
    const bars = [0, 1, 2, 3].map((i) => '<span class="' + (i <= step ? 'on' : '') + '"></span>').join('');
    let body = '';
    if (step === 0) {
      body = '<h2 class="h3">' + esc(t('c.lang')) + '</h2><div class="stack-10">' + [['Русский', 'RU', 'ru'], ['Қазақша', 'ҚАЗ', 'kk'], ['English', 'EN', 'en']].map(([n, c, k]) => '<button type="button" class="choice" data-a="lang" data-v="' + k + '" aria-pressed="' + (NZ.lang === k) + '"><span>' + n + '</span><span class="muted">' + c + '</span></button>').join('') + '</div>' +
        '<h2 class="h3 mt-16">' + esc(t('c.theme')) + '</h2><div class="grid-3">' + ['light', 'dark', 'system'].map((k) => '<button type="button" class="choice choice-col" data-a="theme" data-v="' + k + '" aria-pressed="' + (S.profile.theme === k) + '"><span class="prev prev-' + k + '" aria-hidden="true"><i></i><b></b></span>' + esc(t('c.' + k)) + '</button>').join('') + '</div>';
    } else if (step === 1) {
      const inc = S.profile.income || '';
      body = '<label class="field"><span>' + esc(t('onb.incomeL')) + '</span><input id="o-income" class="input-xl" inputmode="numeric" autocomplete="off" data-in="income" value="' + (inc ? esc(String(inc).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')) : '') + '" placeholder="650 000" aria-invalid="' + !!ui.onbErr + '">' + (ui.onbErr ? '<span class="err">' + esc(ui.onbErr) + '</span>' : '') + '</label>' +
        '<fieldset class="field"><legend>' + esc(t('onb.paydayL')) + '</legend><div class="chips-6">' + [1, 5, 10, 15, 20, 25].map((d) => '<button type="button" class="chip-btn" data-a="payday" data-v="' + d + '" aria-pressed="' + (S.profile.payday === d) + '">' + d + '</button>').join('') + '</div><span class="hint">' + esc(t('onb.payHint', S.profile.payday)) + '</span></fieldset>' +
        '<div class="ok-box"><span>' + esc(t('onb.estL')) + '</span><b id="o-est">' + (inc ? '≈ ' + M(Math.floor((inc * 0.85) / 30 / 100) * 100) : '—') + '</b></div>';
    } else if (step === 2) {
      const gi = ui.onbGoal == null ? 0 : ui.onbGoal;
      const defT = [Math.max(300000, (S.profile.income || 300000) * 3), 350000, 480000];
      body = '<div class="stack-10">' + t('onb.goals').map(([n, d], i) => '<button type="button" class="choice choice-left" data-a="onbGoal" data-v="' + i + '" aria-pressed="' + (gi === i) + '"><b>' + esc(n) + '</b><span class="muted">' + esc(d) + '</span></button>').join('') + '</div>' +
        (gi !== 3 ? '<div class="grid-2"><label class="field"><span>' + esc(t('onb.goalAmt')) + '</span><input id="o-gamt" inputmode="numeric" value="' + esc(String(ui.onbGoalAmt || defT[gi])) + '"></label><label class="field"><span>' + esc(t('onb.goalMonths')) + '</span><input id="o-gm" inputmode="numeric" value="' + esc(String(ui.onbGoalMonths || 12)) + '"></label></div>' : '');
    } else {
      body = importBlock(true) + '<button type="button" class="link center" data-a="onbSkip">' + esc(t('onb.skip')) + '</button>';
    }
    const titles = [[t('onb.t0'), t('onb.s0')], [t('onb.t1'), t('onb.s1')], [t('onb.t2'), t('onb.s2')], [t('onb.t3'), t('onb.s3')]][step];
    return '<div class="solo"><div class="solo-in">' +
      '<div class="row-between">' + (step ? '<button type="button" class="link" data-a="onbBack">' + icon('back', 18) + esc(t('c.back')) + '</button>' : '<div class="brand-row">' + logo(28) + '<b>nummaza</b></div>') + '<span class="muted small">' + esc(t('onb.step', step + 1)) + '</span></div>' +
      '<div class="progress" role="progressbar" aria-valuemin="1" aria-valuemax="4" aria-valuenow="' + (step + 1) + '" aria-label="' + esc(t('onb.step', step + 1)) + '">' + bars + '</div>' +
      '<div class="stack-6 mt-16"><h1 class="h1">' + esc(titles[0]) + '</h1><p class="muted">' + esc(titles[1]) + '</p></div>' +
      '<div class="stack-14">' + body + '</div>' +
      (step < 3 ? '<button type="button" class="btn btn-primary btn-lg mt-auto" data-a="onbNext">' + esc(t('c.next')) + '</button>' : '') +
      '</div></div>';
  }
  function onbNext() {
    const step = S.profile.onbStep || 0;
    if (step === 1) {
      const v = parseInt((document.getElementById('o-income').value || '').replace(/\D/g, ''), 10) || 0;
      if (v <= 0) { ui.onbErr = t('onb.errIncome'); render(); document.getElementById('o-income').focus(); return; }
      ui.onbErr = null; S.profile.income = v;
    }
    if (step === 2) {
      const gi = ui.onbGoal == null ? 0 : ui.onbGoal;
      S.goals = S.goals.filter((g) => !g.fromOnb);
      if (gi !== 3) {
        const target = parseInt((document.getElementById('o-gamt').value || '').replace(/\D/g, ''), 10) || 0;
        const months = Math.min(120, Math.max(1, parseInt((document.getElementById('o-gm').value || '').replace(/\D/g, ''), 10) || 12));
        if (target > 0) S.goals.push(newGoal(t('onb.goals')[gi][0], target, 0, months, true));
      }
    }
    S.profile.onbStep = step + 1;
    commit();
  }
  function newGoal(name, target, saved, months, fromOnb) {
    const d = NZ.parseISO(today()); d.setMonth(d.getMonth() + months);
    return { id: NZ.uid(), name, target, saved, startSaved: saved, monthly: Math.ceil((target - saved) / months / 1000) * 1000, deadline: NZ.iso(d), createdAt: today(), history: [], milestones: [], fromOnb: !!fromOnb };
  }
  function finishOnb() { S.profile.onboarded = true; S.profile.onbStep = 0; if (!Object.keys(S.envelopes).length && S.txs.length) S.envelopes = NZ.suggestLimits(S, today()); location.hash = 'home'; ui.route = 'home'; commit(); }

  /* ================= ОБЗОР ================= */
  function viewHome() {
    const td = today();
    const s = NZ.safeToday(S, td);
    const name = S.account.name;
    const parts = [];
    parts.push('<header class="page-head"><div><p class="muted">' + esc(t('home.hello', name)) + '</p><h1 class="h2">' + esc(NZ.fmtDate(td, true)) + '</h1></div><div class="row-gap">' + themeBtn() + '<a class="ava" href="#profile" aria-label="' + esc(t('nav.profile')) + '">' + esc(name[0].toUpperCase()) + '</a></div></header>');
    parts.push(updateBanner() || iosBanner());
    if (S.demo) parts.push('<div class="banner"><span>' + esc(t('home.demo')) + '</span><button type="button" class="link" data-a="rmDemo">' + esc(t('home.demoRm')) + '</button></div>');
    const prevYm = NZ.addMonths(NZ.ym(td), -1);
    const ms = NZ.monthStats(S, prevYm);
    if (ms.count >= 10 && !S.dismissed['recap:' + prevYm]) parts.push('<div class="banner banner-ink"><span>' + esc(t('home.recap', NZ.monthName(prevYm))) + '</span><span class="row-gap"><a class="btn btn-sm btn-on-ink" href="#recap" data-a="openRecap" data-v="' + prevYm + '">' + esc(t('home.recapOpen')) + '</a><button type="button" class="icon-btn icon-btn-sm" data-a="dismiss" data-v="recap:' + prevYm + '" aria-label="' + esc(t('c.close')) + '">' + icon('close', 16) + '</button></span></div>');

    const noData = !S.txs.length;
    // Карточка «Сегодня можно»
    const formula = ui.showFormula ? '<dl class="formula">' +
      frow(t('home.fIncome'), M(s.income)) + frow('− ' + t('home.fUpcoming'), M(s.upcoming)) + frow('− ' + t('home.fSavings'), M(s.savings)) + frow('− ' + t('home.fSpent'), M(s.spentBefore)) +
      frow('÷ ' + t('home.fDays'), String(s.daysLeft)) + frow('= ' + t('home.fPerDay'), M(Math.max(0, s.perDay))) + frow('− ' + t('home.fToday'), M(s.spentToday)) + '</dl>' : '';
    parts.push('<section class="safe" aria-labelledby="safe-h"><button type="button" class="safe-btn" data-a="formula" aria-expanded="' + ui.showFormula + '"><span id="safe-h" class="safe-l">' + esc(t('home.safe')) + '</span><span class="safe-v" data-count="' + s.value + '">' + M(s.value) + '</span><span class="safe-s">' + esc(S.profile.income ? t('home.daysLeft', t('c.days', s.daysLeft), M(Math.max(0, s.leftTotal))) : t('home.noIncome')) + '</span>' +
      (s.raw < 0 ? '<span class="safe-over">' + esc(t('home.overspend', M(-s.raw), t('c.days', Math.max(1, s.daysLeft - 1)), M(s.perDayCut))) + '</span>' : '') +
      '<span class="safe-how">' + esc(t('home.how')) + ' ' + icon('chev', 14) + '</span></button>' + formula +
      '<div class="safe-mini"><div><span>' + esc(t('home.spent')) + '</span><b>' + M(NZ.sum(NZ.spendIn(S.txs, s.period.start, NZ.addDays(td, 1)), (x) => -x.amount)) + '</b></div><div><span>' + esc(t('home.toGoals')) + '</span><b>' + M(s.savings) + '</b></div></div></section>');

    parts.push('<a class="ask" href="#numa">' + icon('chat') + '<span>' + esc(t('home.ask')) + '</span></a>');

    if (noData) {
      parts.push('<section class="card empty"><h2 class="h3">' + esc(t('home.emptyT')) + '</h2><p class="muted">' + esc(t('home.emptyS')) + '</p><div class="row-gap wrap"><a class="btn btn-primary" href="#statements">' + icon('upload', 18) + esc(t('home.loadSt')) + '</a><button type="button" class="btn" data-a="openAdd">' + icon('plus', 18) + esc(t('home.addFirst')) + '</button></div></section>');
    }

    const grid = [];
    if (!noData) grid.push(donutCard());
    if (!noData) grid.push(analysisCard());
    if (!noData) grid.push(calendarCard(s));
    if (S.profile.notif.pay) grid.push('<section class="card" aria-labelledby="up-h"><h2 id="up-h" class="h3">' + esc(t('home.upH')) + '</h2>' + (s.upcomingList.length ? '<ul class="list">' + s.upcomingList.map((u) => '<li class="li"><span class="dot" style="background:' + NZ.CATS[u.cat].color + '"></span><span class="grow"><b>' + esc(u.merchant) + '</b><span class="muted small">' + esc(NZ.fmtDate(u.date)) + ' · ' + esc(t('cat.' + u.cat)) + '</span></span><b>' + M(-u.amount) + '</b></li>').join('') + '</ul>' : '<p class="muted">' + esc(t('home.upNone')) + '</p>') + '</section>');
    const tips = S.profile.notif.tips ? NZ.tips(S, td) : [];
    if (tips.length) grid.push('<section class="span-2" aria-labelledby="tips-h"><h2 id="tips-h" class="h3">' + esc(t('home.tipsH')) + '</h2><div class="tips">' + tips.map(tipCard).join('') + '</div></section>');
    EXT.homeCards.forEach((f) => { const h = f(s); if (h) grid.push(h); });
    grid.push(goalsStrip());
    if (!noData) grid.push(recentCard());
    parts.push('<div class="home-grid">' + grid.join('') + '</div>');
    return parts.join('');
  }
  const frow = (a, b) => '<div><dt>' + esc(a) + '</dt><dd>' + esc(b) + '</dd></div>';

  // Круглая диаграмма: на что ушли деньги сегодня / за 7 дней / за период
  function donutCard() {
    const td = today();
    const mode = ui.donut || 'today';
    const from = mode === 'today' ? td : mode === 'week' ? NZ.addDays(td, -6) : NZ.period(td, S.profile.payday).start;
    const b = NZ.breakdown(S, from, td);
    const R = 42; const L = 2 * Math.PI * R;
    const gap = b.segs.length > 1 ? 2.5 : 0;
    let at = 0;
    const name = (g) => (g.cat === 'rest' ? t('an.rest', g.n) : t('cat.' + g.cat));
    const color = (g) => (g.cat === 'rest' ? 'var(--line)' : NZ.CATS[g.cat].color);
    const arcs = b.segs.map((g) => {
      const len = (g.sum / b.total) * L;
      const h = '<circle cx="50" cy="50" r="' + R + '" style="stroke:' + color(g) + '" stroke-dasharray="' + Math.max(0.6, len - gap).toFixed(2) + ' ' + L.toFixed(2) + '" stroke-dashoffset="' + (-at).toFixed(2) + '"></circle>';
      at += len;
      return h;
    }).join('');
    const sum = M(b.total);
    return '<section class="card span-2" aria-labelledby="dn-h"><div class="row-between wrap"><h2 id="dn-h" class="h3">' + esc(t('donut.title')) + '</h2><div class="seg seg-sm" role="group" aria-label="' + esc(t('donut.title')) + '">' +
      ['today', 'week', 'period'].map((k) => '<button type="button" data-a="donut" data-v="' + k + '" aria-pressed="' + (k === mode) + '">' + esc(t('donut.' + k)) + '</button>').join('') + '</div></div>' +
      '<div class="donut"><div class="donut-c"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="donut-t" cx="50" cy="50" r="' + R + '"></circle>' + arcs + '</svg><div class="donut-v"><b class="' + (sum.length > 9 ? 'is-long' : '') + '">' + sum + '</b><span class="small muted">' + esc(t('c.ops', b.count)) + '</span></div></div>' +
      (b.segs.length ? '<ul class="donut-l">' + b.segs.map((g) => '<li><span class="dot" style="background:' + color(g) + '"></span><span class="grow">' + esc(name(g)) + '</span><span class="small muted">' + Math.round((g.sum / b.total) * 100) + '%</span><b>' + M(g.sum) + '</b></li>').join('') + '</ul>'
        : '<p class="muted donut-l">' + esc(t('donut.empty')) + '</p>') + '</div></section>';
  }

  // Анализ периода: линия плана, накопленные траты, прогноз до зарплаты + категории к прошлому периоду
  function analysisCard() {
    const a = NZ.analysis(S, today());
    const p = a.period;
    const W = 300; const H = 100;
    const maxY = Math.max(1, a.budget, a.forecast, a.spent) * 1.06;
    const X = (i) => (i / p.days) * W;
    const Y = (v) => H - (v / maxY) * H;
    const f = (n) => n.toFixed(1);
    const pts = a.actual.map((v, i) => f(X(i + 1)) + ',' + f(Y(v)));
    const line = 'M0,' + H + ' L' + pts.join(' L');
    const lastX = X(a.elapsed); const lastY = Y(a.spent);
    const over = a.income && a.forecastLeft < 0;
    const svg = '<svg class="an-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
      [0.25, 0.5, 0.75].map((k) => '<line class="an-gl" x1="0" x2="' + W + '" y1="' + f(H * k) + '" y2="' + f(H * k) + '"></line>').join('') +
      '<path class="an-area" d="' + line + ' L' + f(lastX) + ',' + H + ' Z"></path>' +
      (a.budget ? '<line class="an-plan" x1="0" y1="' + H + '" x2="' + W + '" y2="' + f(Y(a.budget)) + '"></line>' : '') +
      (a.elapsed < p.days ? '<line class="an-fc' + (over ? ' is-over' : '') + '" x1="' + f(lastX) + '" y1="' + f(lastY) + '" x2="' + W + '" y2="' + f(Y(a.forecast)) + '"></line>' : '') +
      '<path class="an-line" d="' + line + '"></path>' +
      '<line class="an-today" x1="' + f(lastX) + '" x2="' + f(lastX) + '" y1="0" y2="' + H + '"></line></svg>';
    const todayPct = Math.min(100, (a.elapsed / p.days) * 100);
    const dot = '<span class="an-dot" style="left:' + todayPct.toFixed(1) + '%;top:' + ((lastY / H) * 100).toFixed(1) + '%"></span>';
    const tag = '<span class="an-tag" style="left:' + Math.min(86, Math.max(14, todayPct)).toFixed(1) + '%">' + esc(t('an.today')) + '</span>';

    let pace = ''; let fc = '';
    if (a.budget) {
      const d = a.diffToday;
      const even = Math.abs(d) < a.budget * 0.02;
      pace = '<span class="pill ' + (d > 0 && !even ? 'pill-warn' : 'pill-ok') + '">' + esc(even ? t('an.even') : d > 0 ? t('an.ahead', M(d)) : t('an.behind', M(-d))) + '</span>';
      fc = '<p class="small ' + (over ? 'warn-t' : 'muted') + '">' + esc(over ? t('an.fcOver', M(-a.forecastLeft)) : t('an.fcOk', M(a.forecastLeft))) + '</p>';
    }
    const legend = '<div class="an-legend small muted" aria-hidden="true"><span><i class="lg-fact"></i>' + esc(t('an.fact')) + '</span>' + (a.budget ? '<span><i class="lg-plan"></i>' + esc(t('an.plan')) + '</span>' : '') + '<span><i class="lg-fc' + (over ? ' is-over' : '') + '"></i>' + esc(t('an.forecast')) + '</span></div>';

    const maxC = Math.max(1, ...a.cats.map((c) => Math.max(c.sum, c.prev)));
    const cats = a.cats.map((c, i) => {
      const name = c.cat === 'rest' ? t('an.rest', c.n) : t('cat.' + c.cat);
      const color = c.cat === 'rest' ? 'var(--line)' : NZ.CATS[c.cat].color;
      let ch = '';
      if (c.change !== null) ch = '<span class="small ' + (c.change > 10 ? 'warn-t' : c.change < -10 ? 'pos' : 'muted') + '">' + (c.change > 0 ? '+' : '') + c.change + '%</span>';
      else if (a.prevTotal !== null && c.cat !== 'rest' && !c.prev) ch = '<span class="small muted">' + esc(t('an.isNew')) + '</span>';
      const share = a.spent ? Math.round((c.sum / a.spent) * 100) : 0;
      return '<li class="an-cat" style="--i:' + i + '"><div class="row-between"><span class="row-gap"><span class="dot" style="background:' + color + '"></span><b>' + esc(name) + '</b><span class="small muted">' + share + '%</span></span><span class="row-gap">' + ch + '<b>' + M(c.sum) + '</b></span></div>' +
        '<div class="an-bar"><i style="width:' + ((c.sum / maxC) * 100).toFixed(1) + '%;background:' + color + '"></i>' + (c.prev ? '<s style="left:' + ((c.prev / maxC) * 100).toFixed(1) + '%"></s>' : '') + '</div></li>';
    }).join('');

    return '<section class="card span-2 an' + (ui.animOnce ? '' : ' an-anim') + '" aria-labelledby="an-h"><div class="row-between wrap"><div><h2 id="an-h" class="h3">' + esc(t('an.title')) + '</h2><span class="small muted">' + esc(NZ.fmtDate(p.start) + ' — ' + NZ.fmtDate(NZ.addDays(p.end, -1))) + '</span></div>' + pace + '</div>' +
      '<div class="an-grid2"><div><div class="an-chart" role="img" aria-label="' + esc(t('an.chart', M(a.spent), M(a.planToday))) + '"><div class="an-clip">' + svg + dot + '</div>' + tag + '</div>' + legend +
      '<p class="small muted">' + esc(a.budget ? t('an.budget', M(a.budget)) : t('an.noIncome')) + '</p>' + fc + '</div>' +
      '<div><h3 class="h4">' + esc(t('an.catsH')) + '</h3>' + (a.prevTotal !== null ? '<p class="small muted">' + esc(t('an.vsPrev')) + '</p>' : '') + '<ul class="an-cats">' + cats + '</ul></div></div></section>';
  }

  function calendarCard(s) {
    const td = today();
    const ym = ui.calYm || NZ.ym(td);
    const n = NZ.daysInMonth(ym);
    const first = ym + '-01';
    const lead = NZ.weekdayMon0(first);
    const days = {};
    NZ.spendIn(S.txs, first, NZ.addMonths(ym, 1) + '-01').forEach((x) => { days[x.date] = (days[x.date] || 0) - x.amount; });
    const sel = ui.selDay && NZ.ym(ui.selDay) === ym ? ui.selDay : (NZ.ym(td) === ym ? td : first);
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span></span>';
    for (let d = 1; d <= n; d++) {
      const iso = ym + '-' + String(d).padStart(2, '0');
      const fut = iso > td;
      const lvl = NZ.dayLevel(days[iso] || 0, s.base);
      const lab = NZ.fmtDate(iso) + ', ' + (fut ? t('home.future') : days[iso] ? M(days[iso]) + ', ' + (lvl >= 3 ? t('home.over') : t('home.within')) : t('home.none'));
      cells += '<button type="button" class="day l' + lvl + (iso === td ? ' is-today' : '') + '" data-a="day" data-v="' + iso + '" aria-pressed="' + (iso === sel) + '" aria-label="' + esc(lab) + '" ' + (fut ? 'disabled' : '') + '>' + d + '</button>';
    }
    const daySum = days[sel] || 0;
    const over = NZ.dayLevel(daySum, s.base) >= 3;
    const ops = S.txs.filter((x) => x.date === sel && NZ.isSpend(x)).sort((a, b) => a.amount - b.amount).slice(0, 4);
    const canNext = ym < NZ.ym(td);
    return '<section class="card" aria-labelledby="cal-h"><div class="row-between"><h2 id="cal-h" class="h3">' + esc(t('home.cal')) + '</h2><div class="row-gap"><button type="button" class="icon-btn icon-btn-sm" data-a="calMove" data-v="-1" aria-label="' + esc(t('home.calPrev')) + '">' + icon('back', 16) + '</button><span class="small cap">' + esc(NZ.monthName(ym)) + '</span><button type="button" class="icon-btn icon-btn-sm" data-a="calMove" data-v="1" aria-label="' + esc(t('home.calNext')) + '" ' + (canNext ? '' : 'disabled') + '>' + icon('chev', 16) + '</button></div></div>' +
      '<div class="cal-head" aria-hidden="true">' + t('wd').map((w) => '<span>' + w + '</span>').join('') + '</div><div class="cal">' + cells + '</div>' +
      '<div class="legend" aria-hidden="true"><span class="small muted">0</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span class="small muted">' + esc(t('home.over')) + '</span></div>' +
      '<div class="day-panel"><div class="row-between"><div><span class="muted small">' + esc(NZ.fmtDate(sel, true)) + '</span><b class="h3 block">' + M(daySum) + '</b></div>' + (daySum ? '<span class="pill ' + (over ? 'pill-warn' : 'pill-ok') + '">' + esc(over ? t('home.over') : t('home.within')) + '</span>' : '') + '</div>' +
      (ops.length ? '<ul class="list">' + ops.map(txRow).join('') + '</ul>' : '') + '</div></section>';
  }
  function txRow(x) {
    return '<li><button type="button" class="li li-btn" data-a="openTx" data-v="' + x.id + '"><span class="dot" style="background:' + NZ.CATS[x.cat].color + '"></span><span class="grow"><b>' + esc(x.merchant) + '</b><span class="muted small">' + esc(t('cat.' + x.cat)) + (x.own ? ' · ' + esc(t('st.notSpend')) : '') + (x.confidence < 0.7 && !x.own ? ' · <span class="warn-t">' + esc(t('st.check')) + '</span>' : '') + '</span></span><b class="' + (x.amount > 0 ? 'pos' : '') + '">' + M(x.amount, { sign: true }) + '</b></button></li>';
  }
  function tipCard(tp) {
    const C = (c) => t('cat.' + c);
    let title = ''; let body = '';
    if (tp.kind === 'cafe') { title = t('tip.cafe', tp.n, tp.pct); body = t('tip.cafeB', M(tp.save)); }
    if (tp.kind === 'cafe2') { title = t('tip.cafe2', tp.n); body = t('tip.cafeB', M(tp.save)); }
    if (tp.kind === 'subs') { title = t('tip.subs', tp.n, M(tp.sum)); body = t('tip.subsB'); }
    if (tp.kind === 'inst') { title = t('tip.inst', M(tp.sum), NZ.fmtDate(tp.date)); body = t('tip.instB'); }
    if (tp.kind === 'weekday') { title = t('tip.weekday', t('wdPlural')[tp.day], tp.pct); body = t('tip.weekdayB'); }
    if (tp.kind === 'env') { title = t('tip.env', C(tp.cat), M(tp.by)); body = t('tip.envB', M(tp.amount), C(tp.from)); }
    const actKey = tp.action.indexOf('numa:') === 0 ? tp.action.slice(5) : tp.action;
    return '<article class="tip"><h3 class="h4">' + esc(title) + '</h3><p class="muted small">' + esc(body) + '</p><div class="tip-foot"><span class="small muted">' + esc(t('home.saveL')) + '</span><b class="strong">' + (tp.save ? '≈ ' + M(tp.save) : esc(t('tip.noSave'))) + '</b></div><div class="row-gap"><button type="button" class="btn btn-sm btn-primary" data-a="tipAct" data-v="' + tp.id + '">' + esc(t('tip.act.' + actKey)) + '</button><button type="button" class="link small" data-a="tipHide" data-v="' + tp.id + '">' + esc(t('tip.hide')) + '</button></div></article>';
  }
  function goalsStrip() {
    const gs = S.goals.filter((g) => g.saved < g.target);
    return '<section class="card" aria-labelledby="g-h"><div class="row-between"><h2 id="g-h" class="h3">' + esc(t('home.goalsH')) + '</h2><a href="#goals" class="link">' + esc(t('home.allGoals')) + '</a></div>' +
      (gs.length ? '<ul class="list">' + gs.slice(0, 3).map((g) => { const st = NZ.goalStatus(g, today()); return '<li class="goal-mini"><div class="row-between"><b>' + esc(g.name) + '</b><span class="small muted">' + st.pct + '%</span></div><div class="bar"><i style="width:' + st.pct + '%"></i></div><span class="small muted">' + M(g.saved) + ' / ' + M(g.target) + '</span></li>'; }).join('') + '</ul>' : '<p class="muted">' + esc(t('goal.emptyS')) + '</p><a class="btn btn-sm" href="#goals">' + esc(t('goal.add')) + '</a>') + '</section>';
  }
  function recentCard() {
    const list = S.txs.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 6);
    return '<section class="card" aria-labelledby="r-h"><div class="row-between"><h2 id="r-h" class="h3">' + esc(t('home.recentH')) + '</h2><a href="#ops" class="link">' + esc(t('st.allOps')) + '</a></div><ul class="list">' + list.map(txRow).join('') + '</ul></section>';
  }

  /* ================= КОНВЕРТЫ ================= */
  function viewEnvelopes() {
    const td = today();
    const env = NZ.envelopes(S, td);
    const inc = S.profile.income || 0;
    const reserve = NZ.sum(S.goals.filter((g) => g.saved < g.target), (g) => g.monthly || 0);
    const alloc = NZ.sum(env, (e) => e.limit);
    const head = '<header class="page-head"><h1 class="h2">' + esc(t('env.title')) + '</h1><button type="button" class="btn btn-sm" data-a="envAdd">' + esc(t('env.addCat')) + '</button></header>';
    if (!env.length) return head + '<section class="card empty"><h2 class="h3">' + esc(t('env.emptyT')) + '</h2><p class="muted">' + esc(t('env.emptyS')) + '</p><div class="row-gap wrap"><button type="button" class="btn btn-primary" data-a="envSuggest">' + esc(t('env.suggest')) + '</button><button type="button" class="btn" data-a="envAdd">' + esc(t('env.manual')) + '</button></div></section>';
    const seg = env.map((e) => '<i style="flex:' + e.limit + ';background:' + NZ.CATS[e.cat].color + '"></i>').join('') + (reserve ? '<i style="flex:' + reserve + ';background:var(--accent)"></i>' : '');
    const f = ui.envFilter;
    const shown = env.filter((e) => f === 'all' || (f === 'over' ? e.state === 'over' : e.state !== 'over'));
    const tip = NZ.tips(Object.assign({}, S, { dismissed: {} }), td).find((x) => x.kind === 'env');
    return head + '<section class="card"><div class="row-between"><span class="muted">' + esc(t('env.allocated')) + '</span><span class="muted small">' + esc(inc ? t('env.ofIncome', M(inc)) : '') + '</span></div><b class="h2 block">' + M(alloc + reserve) + '</b><div class="segbar" aria-hidden="true">' + seg + '</div>' + (reserve ? '<span class="small muted">' + esc(t('env.auto', M(reserve))) + '</span>' : '') + '</section>' +
      '<div class="seg" role="group">' + ['all', 'over', 'ok'].map((k) => '<button type="button" data-a="envFilter" data-v="' + k + '" aria-pressed="' + (f === k) + '">' + esc(t('env.' + k)) + '</button>').join('') + '</div>' +
      '<ul class="env-list">' + shown.map((e) => '<li><button type="button" class="env" data-a="envOpen" data-v="' + e.cat + '"><span class="env-ic" style="background:' + NZ.CATS[e.cat].color + '" aria-hidden="true">' + esc(t('cat.' + e.cat)[0]) + '</span><span class="grow"><b>' + esc(t('cat.' + e.cat)) + '</b><span class="small muted">' + esc(t('env.meta', M(e.spent), M(e.limit))) + (e.state === 'almost' ? ' · ' + esc(t('env.almost')) : '') + '</span></span><b class="' + (e.state === 'over' ? 'neg' : 'pos') + '">' + esc(e.state === 'over' ? t('env.overBy', M(-e.left)) : t('env.left', M(e.left))) + '</b><span class="bar ' + (e.state === 'over' ? 'bar-warn' : '') + '"><i style="width:' + Math.min(100, Math.round(e.ratio * 100)) + '%"></i></span></button></li>').join('') + '</ul>' +
      (tip ? '<section class="card card-ink"><span class="small">' + esc(t('env.suggestH')) + '</span><p>' + esc(t('env.move', M(tip.amount), t('cat.' + tip.from), t('cat.' + tip.cat))) + '</p><button type="button" class="btn btn-light btn-sm" data-a="envMove" data-from="' + tip.from + '" data-to="' + tip.cat + '" data-v="' + tip.amount + '">' + esc(t('env.moveBtn')) + '</button></section>' : '');
  }

  /* ================= NUMA ================= */
  function viewNuma() {
    const msgs = S.chat.length ? S.chat : [{ role: 'numa', ans: { lead: t('numa.hello'), facts: [], next: '' } }];
    return '<div class="chat"><header class="page-head"><div class="row-gap"><span class="numa-ava" aria-hidden="true">' + icon('chat') + '</span><div><h1 class="h3">Numa</h1><span class="small muted">' + esc(t('numa.knows', t('c.ops', S.txs.length))) + '</span></div></div>' + (S.chat.length ? '<button type="button" class="link small" data-a="clearChat">' + esc(t('numa.clear')) + '</button>' : '') + '</header>' +
      '<div class="chat-log" id="chatlog" aria-live="polite">' + msgs.map((m, i) => m.role === 'user' ? '<div class="msg msg-u">' + esc(m.text) + '</div>' : ansHtml(m.ans, i)).join('') + (ui.thinking ? '<div class="msg msg-n thinking">' + esc(t('numa.thinking')) + '</div>' : '') + '</div>' +
      '<div class="chips" role="group" aria-label="' + esc(t('numa.try')) + '">' + t('numa.chips').map((c, i) => '<button type="button" class="chip-btn" data-a="ask" data-v="' + i + '">' + esc(c) + '</button>').join('') + '</div>' +
      '<form class="chat-form" data-form="chat"><label for="q" class="sr">' + esc(t('numa.ph')) + '</label><input id="q" name="q" autocomplete="off" placeholder="' + esc(ui.listening ? t('numa.listening') : t('numa.ph')) + '">' +
      (voiceAvailable() ? '<button class="icon-btn mic-btn' + (ui.listening ? ' listening' : '') + '" type="button" data-a="mic" aria-pressed="' + !!ui.listening + '" aria-label="' + esc(ui.listening ? t('numa.listening') : t('numa.mic')) + '">' + icon('mic') + '</button>' : '') +
      '<button class="icon-btn icon-btn-primary" type="submit" aria-label="' + esc(t('numa.send')) + '">' + icon('send') + '</button></form></div>';
  }
  function ansHtml(a, i) {
    if (!a) return '';
    return '<div class="msg msg-n">' + (a.ai ? '<span class="ai-tag small muted">' + esc(t('numa.ai', a.ai === true ? 'Gemini' : a.ai)) + '</span>' : '') + (a.note ? '<span class="ai-tag small muted">' + esc(t(a.note === 'limit' ? 'numa.aiLimit' : 'numa.aiFail')) + '</span>' : '') + '<p>' + esc(a.lead) + '</p>' + (a.facts && a.facts.length ? '<ul class="facts">' + a.facts.map((f) => '<li><span>' + esc(f.label) + '</span>' + (f.value ? '<b class="' + (f.warn ? 'warn-t' : '') + '">' + esc(f.value) + '</b>' : '') + '</li>').join('') + '</ul>' : '') + (a.next ? '<p class="muted">' + esc(a.next) + '</p>' : '') +
      (a.action && !a.done ? '<button type="button" class="btn btn-primary btn-sm" data-a="numaAct" data-v="' + i + '">' + esc(a.action.label) + '</button>' : '') +
      (a.basis ? '<details class="basis"><summary>' + esc(t('numa.basis')) + '</summary><p class="small muted">' + esc(t('numa.basisT', t('c.ops', a.basis.n), NZ.fmtDate(a.basis.from), NZ.fmtDate(a.basis.to))) + '</p></details>' : '') + '</div>';
  }
  // Можно ли спросить Numa на Gemini: вход на сервер есть и ключ на сервере задан
  let aiOn = null;
  async function aiReady() {
    if (!SERVER() || !NZ.api.hasSession()) return false;
    if (aiOn === null) { try { aiOn = !!(await NZ.api.pub('/numa/status')).ai; } catch (e) { return false; } }
    return aiOn;
  }
  // Набранный или продиктованный вопрос отвечает ИИ, кнопки-подсказки — точный расчёт на устройстве (бесплатно и сразу)
  async function askAi(text, local, quick) {
    if ((quick && !local.unknown) || !(await aiReady())) return local;
    try {
      const r = await NZ.api.numa(text, NZ.lang, NZ.numaContext(S, today()));
      if (!r || !r.lead) return local;
      return { lead: r.lead, facts: (r.facts || []).map((f) => ({ label: String(f), value: '' })), next: r.next || '', action: local.action || null, basis: null, ai: r.by === 'Gemini' || r.by === 'Groq' ? r.by : 'AI' };
    } catch (e) {
      if (e.code === 'ai_off') aiOn = false;
      return Object.assign({}, local, { note: e.code === 'ai_limit' || e.code === 'ai_quota' || e.code === 'rate_limited' ? 'limit' : 'fail' });
    }
  }
  function ask(text, quick) {
    if (!text.trim()) return;
    S.chat.push({ role: 'user', text });
    ui.thinking = true; commit();
    const local = NZ.numaAnswer(S, text, today());
    Promise.all([askAi(text, local, quick), new Promise((ok) => setTimeout(ok, 350))]).then(([ans]) => {
      ui.thinking = false;
      S.chat.push({ role: 'numa', ans });
      S.chat = S.chat.slice(-60);
      commit();
      const q = document.getElementById('q'); if (q) q.focus();
    });
  }

  /* Голосовой ввод: в браузере — Web Speech API, в APK — распознавание Google через мост */
  const SPEECH_LANG = { ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' };
  const webSpeech = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const nativeSpeech = () => (window.NummazaNative && typeof window.NummazaNative.speech === 'function' ? window.NummazaNative : null);
  const voiceAvailable = () => !!(nativeSpeech() || webSpeech());
  function heard(text) {
    ui.listening = false;
    const v = String(text || '').trim();
    if (!v) { render(); toast(t('numa.micNone')); return; }
    if (ui.route === 'numa') ask(v); else render();
  }
  NZ.onSpeech = function (text) { heard(text); };
  function listen() {
    if (ui.listening) return;
    const lang = SPEECH_LANG[NZ.lang] || 'ru-RU';
    const n = nativeSpeech();
    if (n) { ui.listening = true; render(); try { n.speech(lang); } catch (e) { heard(''); } return; }
    const R = webSpeech();
    if (!R) return;
    const rec = new R();
    rec.lang = lang; rec.interimResults = false; rec.maxAlternatives = 1;
    let got = '';
    rec.onresult = (e) => { got = (e.results && e.results[0] && e.results[0][0] && e.results[0][0].transcript) || ''; };
    rec.onerror = (e) => { if (e && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) { got = ''; ui.listening = false; render(); toast(t('numa.micDenied')); rec.onend = null; } };
    rec.onend = () => heard(got);
    ui.listening = true; render();
    try { rec.start(); } catch (e) { heard(''); }
  }

  /* ================= ВЫПИСКИ ================= */
  function importBlock(onb) {
    if (ui.importing) {
      const k = ui.importing.step;
      return '<section class="card" aria-live="polite"><ol class="steps">' + t('st.steps').map((s, i) => '<li class="' + (i < k ? 'done' : i === k ? 'now' : '') + '"><span class="tick" aria-hidden="true">' + (i < k ? icon('check', 14) : '') + '</span>' + esc(s) + '</li>').join('') + '</ol><button type="button" class="btn btn-sm" data-a="importCancel">' + esc(t('st.cancel')) + '</button></section>';
    }
    let out = '';
    if (ui.importErr) out += '<p class="err-box" role="alert">' + esc(ui.importErr) + '</p>';
    if (ui.importResult && !onb) {
      const r = ui.importResult;
      out += '<section class="card"><div class="row-gap">' + icon('file', 22) + '<div class="grow"><b>' + esc(r.name) + '</b><span class="small muted block">' + esc((r.bank || '') + ' · ' + NZ.fmtDate(r.from) + ' — ' + NZ.fmtDate(r.to)) + '</span></div><span class="pos small"><b>' + esc(t('c.done')) + '</b></span></div><div class="grid-3 mt-12">' +
        [r.count, r.cats, r.rec].map((v, i) => '<div class="stat"><b>' + v + '</b><span class="small muted">' + esc(t('st.stats')[i]) + '</span></div>').join('') + '</div>' +
        (r.dups ? '<p class="small muted">' + esc(t('st.dups', r.dups)) + '</p>' : '') +
        (r.review ? '<div class="row-between banner"><span>' + esc(t('st.review', r.review)) + '</span><a class="btn btn-sm" href="#ops" data-a="reviewOps">' + esc(t('st.reviewBtn')) + '</a></div>' : '') + '</section>';
    }
    out += '<section class="card stack-14"><h2 class="h3">' + esc(t('st.howH')) + '</h2><ol class="how">' + t('st.how').map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol>' +
      '<label class="drop" for="file">' + icon('upload', 30) + '<b>' + esc(t('st.choose')) + '</b><span class="small muted">' + esc(t('st.formats')) + '</span><input id="file" type="file" accept=".pdf,.csv,application/pdf,text/csv" data-ch="file"></label>' +
      '<button type="button" class="btn" data-a="loadDemo">' + esc(onb ? t('onb.demo') : t('st.demo')) + '</button>' +
      '<p class="note">' + icon('lock', 18) + '<span>' + esc(t('st.privacy')) + '</span></p></section>';
    return out;
  }
  function viewStatements() {
    const hist = S.imports.slice().reverse();
    const last = S.imports.length ? S.imports[S.imports.length - 1] : null;
    const lastTx = last ? S.txs.filter((x) => x.importId === last.id).sort((a, b) => a.confidence - b.confidence).slice(0, 8) : [];
    return '<header class="page-head"><h1 class="h2">' + esc(t('st.title')) + '</h1></header>' + pushCard() + importBlock(false) +
      (lastTx.length ? '<section class="card"><h2 class="h3">' + esc(t('st.txH')) + '</h2><p class="small muted">' + esc(t('st.fix')) + '</p><ul class="list">' + lastTx.map(txRow).join('') + '</ul><a class="link" href="#ops">' + esc(t('st.allOps')) + '</a></section>' : '') +
      (hist.length ? '<section class="card"><h2 class="h3">' + esc(t('st.hist')) + '</h2><ul class="list">' + hist.map((h) => '<li class="li">' + icon('file') + '<span class="grow"><b>' + esc(h.name) + '</b><span class="small muted">' + esc(t('c.ops', h.count) + ' · ' + NZ.fmtDate(h.from) + ' — ' + NZ.fmtDate(h.to)) + '</span></span><button type="button" class="btn btn-sm" data-a="rmImport" data-v="' + h.id + '">' + esc(t('st.rm')) + '</button></li>').join('') + '</ul></section>' : '');
  }
  /* ---------- Траты из уведомлений банка (только в Android-приложении) ---------- */
  // Есть ли автоимпорт в этой сборке: в обычном APK (1.3.1+) его нет — Play Защита блокирует такие приложения.
  // У APK 1.2–1.3 метода bankNotif нет, а функция была.
  const bankNotif = () => { const n = window.NummazaNative; if (!n || typeof n.pullNotifications !== 'function') return false; if (typeof n.bankNotif !== 'function') return true; try { return !!n.bankNotif(); } catch (e) { return false; } };
  const native = () => (bankNotif() ? window.NummazaNative : null);
  const FULL_APK = 'https://github.com/abilok000-prog/NUMMAZA/releases/latest/download/NUMMAZA-full.apk';
  // Последние уведомления, в которых не нашлась сумма: видны только на этом телефоне, чтобы поправить разбор
  const MISSED = 'nummaza.pushMissed';
  const missed = () => { try { return JSON.parse(localStorage.getItem(MISSED)) || []; } catch (e) { return []; } };
  function pushCard() {
    const nb = native();
    // Обычный APK не читает уведомления — раньше об этом нигде не говорилось, и казалось, что Kaspi «не считается»
    if (!nb && window.NummazaNative && typeof window.NummazaNative.bankNotif === 'function') {
      return '<section class="card" aria-labelledby="push-h"><div class="row-between"><h2 id="push-h" class="h3">' + esc(t('push.title')) + '</h2><span class="pill pill-warn">' + esc(t('push.off')) + '</span></div><p class="small muted">' + esc(t('push.lite')) + '</p>' +
        '<div class="row-gap wrap"><a class="btn btn-sm btn-primary" href="' + FULL_APK + '" target="_blank" rel="noopener">' + esc(t('push.getFull')) + '</a></div></section>';
    }
    if (!nb) return '';
    let on = false;
    try { on = !!nb.notifAccess(); } catch (e) { on = false; }
    const n = S.txs.filter((x) => x.source === 'push').length;
    return '<section class="card" aria-labelledby="push-h"><div class="row-between"><h2 id="push-h" class="h3">' + esc(t('push.title')) + '</h2><span class="pill ' + (on ? 'pill-ok' : 'pill-warn') + '">' + esc(on ? t('push.on') : t('push.off')) + '</span></div>' +
      '<p class="small muted">' + esc(t('push.text')) + '</p>' + (on && n ? '<p class="small">' + esc(t('push.count', t('c.ops', n))) + '</p>' : '') +
      '<div class="row-gap wrap"><button type="button" class="btn btn-sm ' + (on ? '' : 'btn-primary') + '" data-a="pushSettings">' + esc(on ? t('push.manage') : t('push.enable')) + '</button></div>' +
      (on ? '' : '<p class="small muted">' + esc(t('push.restricted')) + '</p>') +
      (missed().length ? '<details class="basis"><summary>' + esc(t('push.missed', missed().length)) + '</summary>' + missed().map((x) => '<p class="small muted">' + esc(x) + '</p>').join('') + '</details>' : '') +
      '<p class="small muted">' + esc(t('push.note')) + '</p></section>';
  }
  // Забрать накопленные уведомления и добавить операции. Вызывается при возврате в приложение (MainActivity.onResume),
  // при запуске и раз в 30 секунд, пока приложение открыто.
  function pullPushes() {
    const nb = native();
    if (!nb || !S.account || !S.session || !S.profile.onboarded) return 0;
    let items = [];
    try { items = JSON.parse(nb.pullNotifications() || '[]'); } catch (e) { items = []; }
    if (!Array.isArray(items) || !items.length) return 0;
    const parsed = items.map((n) => NZ.parsePush(n, S.rules)).filter(Boolean);
    const lost = items.filter((n) => NZ.pushUnknown(n)).map((n) => (n.title + '. ' + n.text).slice(0, 200));
    if (lost.length) { try { localStorage.setItem(MISSED, JSON.stringify(missed().concat(lost).slice(-10))); } catch (e) { /* хранилище недоступно */ } }
    const added = NZ.mergePushes(S.txs, parsed);
    if (!added.length) return 0;
    const before = snapshot();
    S.txs = S.txs.concat(added).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    NZ.save(S); render();
    toast(t('push.added', t('c.ops', added.length), added[added.length - 1].bank || 'Kaspi'), restore(before));
    return added.length;
  }
  /* ---------- Обновления ----------
     Android: нативная часть сама скачивает новую веб-версию с сервера и сообщает NZ.onUpdateReady();
     «Обновить» применяет её без переустановки APK. Новая версия APK (нужна только при изменении нативной части)
     приходит ссылкой на скачивание. Сайт: раз в 10 минут и при возврате на вкладку сверяем id версии с сервером. */
  function apkInfo() {
    const n = window.NummazaNative;
    if (!n || !n.apkUpdate) return null;
    let a = null;
    try { const j = n.apkUpdate(); a = j ? JSON.parse(j) : null; } catch (e) { return null; }
    // Сборка с уведомлениями банков обновляется на такую же, иначе функция пропала бы
    if (a && a.url && bankNotif()) a.url = a.url.replace(/\/NUMMAZA\.apk$/, '/NUMMAZA-full.apk');
    return a;
  }
  function updateBanner() {
    if (ui.update === 'ready') return '<div class="banner banner-ink" role="status"><span>' + esc(t('upd.ready')) + '</span><button type="button" class="btn btn-sm btn-on-ink" data-a="applyUpdate">' + esc(t('upd.apply')) + '</button></div>';
    const apk = apkInfo();
    if (apk && apk.url && !S.dismissed['apk:' + apk.name]) return '<div class="banner banner-ink"><span>' + esc(t('upd.apk', apk.name)) + '</span><span class="row-gap"><a class="btn btn-sm btn-on-ink" href="' + esc(apk.url) + '" target="_blank" rel="noopener">' + esc(t('upd.apkGet')) + '</a><button type="button" class="icon-btn icon-btn-sm" data-a="dismiss" data-v="' + esc('apk:' + apk.name) + '" aria-label="' + esc(t('c.close')) + '">' + icon('close', 16) + '</button></span></div>';
    return '';
  }
  /* ---------- iPhone: установка на экран «Домой» ----------
     Сайт — это и есть приложение для iPhone: Safari → «Поделиться» → «На экран Домой».
     Подсказку показываем только в браузере на iPhone/iPad, пока приложение не установлено. */
  function isIos() {
    const ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  }
  function isStandalone() {
    return navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }
  function iosBanner() {
    if (window.NummazaNative || !/^https?:$/.test(location.protocol) || !isIos() || isStandalone() || S.dismissed['ios-install']) return '';
    return '<div class="banner banner-ink"><span>' + esc(t('ios.banner')) + '</span><span class="row-gap"><button type="button" class="btn btn-sm btn-on-ink" data-a="iosHow">' + esc(t('ios.how')) + '</button><button type="button" class="icon-btn icon-btn-sm" data-a="dismiss" data-v="ios-install" aria-label="' + esc(t('c.close')) + '">' + icon('close', 16) + '</button></span></div>';
  }
  // Работа без интернета: service worker только на нашем сайте (не в APK с file:// и не в однофайловой сборке)
  function registerSw() {
    if (window.NummazaNative || !('serviceWorker' in navigator) || !SERVER() || NZ.API_URL !== location.origin) return;
    navigator.serviceWorker.register('sw.js').catch(() => { /* не страшно: просто без офлайна */ });
  }
  NZ.onUpdateReady = () => {
    if (ui.update === 'ready') return;
    ui.update = 'ready';
    if (ui.route === 'home') render();
    toast(t('upd.ready'));
  };
  let bootBundle = null;
  function webUpdateCheck() {
    if (window.NummazaNative || !SERVER() || NZ.API_URL !== location.origin || document.hidden) return;
    fetch(NZ.API_URL + '/api/bundle', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((m) => {
      if (!m || !m.id) return;
      if (!bootBundle) bootBundle = m.id;
      else if (m.id !== bootBundle) NZ.onUpdateReady();
    }).catch(() => { /* нет сети — проверим позже */ });
  }
  NZ.onNativeResume = () => { pullPushes(); if (ui.route === 'statements') render(); };
  setInterval(() => { if (!document.hidden) pullPushes(); }, 30000);

  async function handleFile(file) {
    ui.importErr = null; ui.importResult = null;
    if (!file) return;
    const name = file.name || 'statement';
    const isPdf = /\.pdf$/i.test(name) || file.type === 'application/pdf';
    const isCsv = /\.csv$/i.test(name) || /csv|text\/plain/.test(file.type || '');
    if (!isPdf && !isCsv) { ui.importErr = t('st.errType'); render(); return; }
    if (file.size > 10 * 1024 * 1024) { ui.importErr = t('st.errSize'); render(); return; }
    const token = {}; ui.importing = { step: 0, token }; render();
    const tick = (k) => new Promise((r) => setTimeout(() => { if (ui.importing && ui.importing.token === token) { ui.importing.step = k; render(); } r(); }, 280));
    try {
      let parsed;
      if (isPdf) {
        const buf = await file.arrayBuffer();
        let lines;
        try { lines = await NZ.pdfLines(new Uint8Array(buf)); } catch (e) {
          ui.importing = null; ui.importErr = e && /password/i.test(e.name + e.message) ? t('st.errPw') : t('st.errRead'); render(); return;
        }
        parsed = NZ.parseLines(lines, S.rules);
      } else parsed = NZ.parseCsv(await file.text(), S.rules);
      await tick(1); await tick(2); await tick(3);
      if (!ui.importing || ui.importing.token !== token) return; // отменили
      finishImport(parsed, name);
      await tick(4);
    } catch (e) { console.error(e); ui.importing = null; ui.importErr = t('st.errRead'); render(); }
  }
  // Файл, которым поделились из другого приложения (Kaspi → «Поделиться» → NUMMAZA).
  // Android-часть кладёт его в мост NummazaNative; если пользователь ещё не вошёл — ждём входа.
  function pullShared() {
    const N = window.NummazaNative;
    if (!N || typeof N.takeSharedFile !== 'function') return;
    let j = null;
    try { j = JSON.parse(N.takeSharedFile() || 'null'); } catch (e) { j = null; }
    if (!j) return;
    if (j.error || !j.data) {
      ui.importErr = t(j.error === 'size' ? 'st.errSize' : 'st.errRead');
      if (S.account && S.session && S.profile.onboarded) go('statements'); else render();
      return;
    }
    const bin = atob(j.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    shared = new File([bytes], j.name || 'statement.pdf', { type: j.type || '' });
    if (S.account && S.session) useShared(); else render();
  }
  function useShared() {
    if (!shared || !S.account || !S.session || ui.importing) return;
    const f = shared; shared = null;
    ui.sheet = null;
    if (S.profile.onboarded) go('statements');
    handleFile(f);
  }
  function finishImport(parsed, name, demo) {
    ui.importing = null;
    if (!parsed.txs.length) { ui.importErr = t('st.errEmpty'); render(); return; }
    const before = snapshot();
    const id = NZ.uid();
    // Операции, уже добавленные из уведомлений банка, заменяем строками выписки — без двойного счёта
    if (!demo) S.txs = NZ.dropPushesCovered(S.txs, parsed.txs).kept;
    const { added, dups } = NZ.mergeTxs(S.txs, parsed.txs);
    added.forEach((x) => { x.importId = id; });
    S.txs = S.txs.concat(added);
    const dates = parsed.txs.map((x) => x.date).sort();
    if (added.length) S.imports.push({ id, name, bank: parsed.bank || 'Kaspi', count: added.length, from: dates[0], to: dates[dates.length - 1], at: today(), demo: !!demo });
    if (demo) S.demo = true;
    if (!Object.keys(S.envelopes).length) S.envelopes = NZ.suggestLimits(S, today());
    ui.importResult = { name, bank: parsed.bank || 'Kaspi', from: dates[0], to: dates[dates.length - 1], count: added.length, dups, cats: new Set(added.filter(NZ.isSpend).map((x) => x.cat)).size, rec: NZ.recurring(S.txs, today()).length, review: added.filter((x) => x.confidence < 0.7 && !x.own).length };
    if (!S.profile.onboarded) { finishOnb(); toast(t('st.resH')); return; }
    NZ.save(S); render(); toast(t('st.resH'), restore(before));
  }
  function loadDemo() {
    const td = today();
    const rows = NZ.demoTxs(td).map((r) => NZ.makeTx(r.date, r.amount, r.raw, r.op === 'Покупка' ? 'buy' : r.op === 'Перевод' ? 'transfer' : 'topup', 'statement', S.rules));
    if (!S.profile.income) S.profile.income = 650000;
    S.profile.payday = S.profile.payday || 5;
    if (!S.goals.length) {
      const g = newGoal(t('onb.goals')[0][0], 1950000, 780000, 18);
      g.history = [{ date: NZ.addDays(td, -20), amount: 60000 }];
      S.goals.push(g);
    }
    finishImport({ bank: 'Kaspi', txs: rows }, 'kaspi_gold_' + t('c.example') + '.pdf', true);
  }

  /* ================= ВСЕ ОПЕРАЦИИ ================= */
  function viewOps() {
    const q = ui.opsQuery.toLowerCase();
    let list = S.txs.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    if (ui.opsReview) list = list.filter((x) => x.confidence < 0.7 && !x.own);
    if (q) list = list.filter((x) => (x.merchant + ' ' + x.raw + ' ' + t('cat.' + x.cat)).toLowerCase().includes(q));
    const groups = {};
    list.slice(0, 300).forEach((x) => { (groups[x.date] = groups[x.date] || []).push(x); });
    return '<header class="page-head"><h1 class="h2">' + esc(t('st.allOps')) + '</h1></header>' +
      '<div class="row-gap wrap"><label class="search grow"><span class="sr">' + esc(t('st.search')) + '</span>' + icon('search', 18) + '<input id="ops-q" type="search" data-in="opsq" value="' + esc(ui.opsQuery) + '" placeholder="' + esc(t('st.search')) + '"></label><button type="button" class="chip-btn" data-a="opsReview" aria-pressed="' + ui.opsReview + '">' + esc(t('st.check')) + '</button></div>' +
      '<div id="ops-list">' + opsList(groups) + '</div>';
  }
  function opsList(groups) {
    const keys = Object.keys(groups);
    if (!keys.length) return '<p class="muted">' + esc(t('st.none')) + '</p>';
    return keys.map((d) => '<section class="card"><h2 class="small muted cap">' + esc(NZ.fmtDate(d, true)) + '</h2><ul class="list">' + groups[d].map(txRow).join('') + '</ul></section>').join('');
  }

  /* ================= ЦЕЛИ ================= */
  function viewGoals() {
    const td = today();
    const active = S.goals.filter((g) => g.saved < g.target);
    const done = S.goals.filter((g) => g.saved >= g.target);
    const total = NZ.sum(S.goals, (g) => g.saved);
    const monthly = NZ.sum(active, (g) => g.monthly || 0);
    const head = '<header class="page-head"><h1 class="h2">' + esc(t('goal.title')) + '</h1><button type="button" class="btn btn-primary btn-sm" data-a="goalNew">' + esc(t('goal.add')) + '</button></header>';
    if (!S.goals.length) return head + '<section class="card empty"><h2 class="h3">' + esc(t('goal.emptyT')) + '</h2><p class="muted">' + esc(t('goal.emptyS')) + '</p><button type="button" class="btn btn-primary" data-a="goalNew">' + esc(t('goal.newT')) + '</button></section>';
    return head + '<section class="card card-ink"><span class="small">' + esc(t('goal.total')) + '</span><b class="h1">' + M(total) + '</b>' + (monthly ? '<span class="small">' + esc(t('goal.auto', M(monthly))) + '</span>' : '') + '</section>' +
      '<div class="goal-grid">' + active.map((g) => {
        const st = NZ.goalStatus(g, td);
        const stC = st.status === 'behind' ? 'pill-warn' : 'pill-ok';
        const extra = st.status === 'behind' ? '<p class="small muted">' + esc(t('goal.twoWays', M(st.needMonthly), t('c.months', Math.max(1, Math.ceil(((g.target - g.saved) / Math.max(1, g.monthly || 1)) - st.monthsLeft))))) + '</p>' : '';
        return '<article class="card goal"><div class="jar" role="img" aria-label="' + esc(g.name + ': ' + st.pct + '%') + '"><i style="height:' + st.pct + '%"></i></div><div class="grow stack-6"><div class="row-between"><h2 class="h4">' + esc(g.name) + '</h2><span class="pill ' + stC + '">' + esc(t('goal.' + st.status)) + '</span></div><span>' + M(g.saved) + ' / ' + M(g.target) + '</span><span class="small muted">' + esc(t('goal.need', M(st.needMonthly)) + ' · ' + NZ.fmtDate(g.deadline) + ' ' + g.deadline.slice(0, 4)) + '</span>' + extra + '<div class="row-gap"><button type="button" class="btn btn-primary btn-sm" data-a="goalAdd" data-v="' + g.id + '">' + esc(t('goal.contribute')) + '</button><button type="button" class="btn btn-sm" data-a="goalEdit" data-v="' + g.id + '">' + esc(t('c.edit')) + '</button></div></div></article>';
      }).join('') + '</div>' +
      (done.length ? '<details class="card"><summary class="h4">' + esc(t('goal.archive')) + ' · ' + done.length + '</summary><ul class="list">' + done.map((g) => '<li class="li"><span class="grow"><b>' + esc(g.name) + '</b></span><b>' + M(g.saved) + '</b></li>').join('') + '</ul></details>' : '');
  }
  function contribute(g, amount) {
    const before = snapshot();
    const prevPct = Math.floor((g.saved / g.target) * 100);
    g.saved += amount;
    g.history = (g.history || []).concat([{ date: today(), amount }]);
    const pct = Math.floor((g.saved / g.target) * 100);
    NZ.save(S);
    if (g.saved >= g.target) { openSheet('celebrate', { id: g.id }); render(); return; }
    const ms = [25, 50, 75].filter((m) => prevPct < m && pct >= m).pop();
    render();
    toast(ms ? t('goal.milestone', ms) + ' · ' + t('goal.contributed', M(amount), g.name) : t('goal.contributed', M(amount), g.name), restore(before));
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* нет вибрации */ }
  }

  /* ================= ПРОФИЛЬ ================= */
  function viewProfile() {
    const a = S.account;
    const masked = a.login.indexOf('@') > 0 ? a.login.replace(/^(.).*(@.*)$/, '$1•••$2') : a.login.replace(/^(\+7\d)\d{5}(\d{4})$/, '$1•• ••• $2');
    const sw = (k) => '<button type="button" role="switch" class="switch" aria-checked="' + !!S.profile.notif[k] + '" aria-labelledby="sw-' + k + '" data-a="notif" data-v="' + k + '"><i></i></button>';
    const rules = Object.keys(S.rules);
    return '<header class="page-head"><h1 class="h2">' + esc(t('prof.title')) + '</h1></header>' +
      '<section class="card row-gap"><span class="ava ava-lg" aria-hidden="true">' + esc(a.name[0].toUpperCase()) + '</span><div class="grow"><b>' + esc(a.name) + '</b><span class="small muted block">' + esc(masked) + '</span></div></section>' +
      '<section class="card stack-14"><h2 class="cap small muted">' + esc(t('prof.appearance')) + '</h2><div class="field"><span>' + esc(t('c.lang')) + '</span>' + langSwitch().replace('seg-sm', 'seg-full') + '</div><div class="field"><span>' + esc(t('c.theme')) + '</span><div class="seg seg-full" role="group" aria-label="' + esc(t('c.theme')) + '">' + ['light', 'dark', 'system'].map((k) => '<button type="button" data-a="theme" data-v="' + k + '" aria-pressed="' + (S.profile.theme === k) + '">' + esc(t('c.' + k)) + '</button>').join('') + '</div></div></section>' +
      '<section class="card stack-14"><h2 class="cap small muted">' + esc(t('prof.budget')) + '</h2><label class="field"><span>' + esc(t('prof.income')) + '</span><input id="p-income" inputmode="numeric" data-ch="income" value="' + esc(String(S.profile.income || '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')) + '"></label><label class="field"><span>' + esc(t('prof.payday')) + '</span><select id="p-payday" data-ch="payday">' + Array.from({ length: 28 }, (_, i) => '<option value="' + (i + 1) + '" ' + (S.profile.payday === i + 1 ? 'selected' : '') + '>' + (i + 1) + '</option>').join('') + '</select></label></section>' +
      (SERVER() && S.sync ? syncCard() : '') +
      (EXT.notifCard ? EXT.notifCard() : '<section class="card stack-14"><h2 class="cap small muted">' + esc(t('prof.notif')) + '</h2><div class="row-between"><span id="sw-pay">' + esc(t('prof.nPay')) + '</span>' + sw('pay') + '</div><div class="row-between"><span id="sw-tips">' + esc(t('prof.nTips')) + '</span>' + sw('tips') + '</div><p class="small muted">' + esc(t('prof.notifNote')) + '</p></section>') +
      EXT.profileCards.map((f) => f()).join('') +
      '<section class="card stack-10"><h2 class="cap small muted">' + esc(t('prof.data')) + '</h2><a class="li li-link" href="#ops"><span class="grow">' + esc(t('st.allOps')) + '</span>' + icon('chev', 16) + '</a><a class="li li-link" href="#statements"><span class="grow">' + esc(t('st.hist')) + '</span>' + icon('chev', 16) + '</a>' +
      '<details><summary class="li li-link">' + esc(t('prof.rules')) + ' · ' + rules.length + '</summary>' + (rules.length ? '<ul class="list">' + rules.map((k) => '<li class="li"><span class="grow">' + esc(k) + ' → ' + esc(t('cat.' + S.rules[k])) + '</span><button type="button" class="icon-btn icon-btn-sm" data-a="ruleDel" data-v="' + esc(k) + '" aria-label="' + esc(t('prof.ruleDel')) + '">' + icon('trash', 16) + '</button></li>').join('') + '</ul>' : '<p class="small muted">' + esc(t('prof.rulesNone')) + '</p>') + '</details>' +
      '<button type="button" class="li li-link" data-a="clearChat"><span class="grow">' + esc(t('prof.clearChat')) + '</span></button></section>' +
      '<button type="button" class="btn btn-lg btn-danger-t" data-a="logout">' + esc(t('prof.logout')) + '</button><a class="link center" href="#delete">' + esc(t('prof.delAcc')) + '</a><button type="button" class="link center" data-a="news">' + esc(t('news.link') + ' ' + NZ.VERSION) + '</button><p class="small muted center">' + esc(t('prof.version')) + '</p>';
  }
  function syncCard() {
    const sy = S.sync;
    const hhmm = (ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    const lines = [];
    if (navigator.onLine === false) lines.push(t('prof.syncOffline'));
    else if (sy.error) lines.push(t('prof.syncErr'));
    lines.push(sy.lastAt ? t('prof.syncOk', hhmm(sy.lastAt)) : t('prof.syncNever'));
    if (sy.outbox.length) lines.push(t('prof.syncPending', sy.outbox.length));
    return '<section class="card stack-10" aria-labelledby="sync-h"><h2 id="sync-h" class="cap small muted">' + esc(t('prof.sync')) + '</h2><p class="small" id="sync-status" role="status">' + lines.map(esc).join('<br>') + '</p><button type="button" class="btn btn-sm" data-a="syncNow">' + esc(t('prof.syncNow')) + '</button></section>';
  }
  function viewDelete() {
    const w = t('del.word');
    return '<div class="solo"><div class="solo-in"><a class="link" href="#profile" data-a="back">' + icon('back', 18) + esc(t('c.back')) + '</a><h1 class="h1">' + esc(t('del.title')) + '</h1><p>' + esc(t('del.text')) + '</p><form class="stack-14" data-form="delete"><label class="field"><span>' + esc(t('del.label', w)) + '</span><input id="del-w" autocomplete="off" data-in="delw"></label><button class="btn btn-lg btn-danger" type="submit" id="del-btn" disabled>' + esc(t('del.btn')) + '</button></form></div></div>';
  }

  /* ================= ИТОГИ МЕСЯЦА ================= */
  function viewRecap() {
    const ym = ui.recapYm || NZ.addMonths(NZ.ym(today()), -1);
    const st = NZ.monthStats(S, ym);
    const mn = NZ.monthName(ym);
    const close = '<a class="icon-btn" href="#home" data-a="back" aria-label="' + esc(t('c.close')) + '">' + icon('close') + '</a>';
    if (st.count < 10) return '<div class="recap r0"><div class="recap-top"><b>nummaza</b>' + close + '</div><div class="recap-body"><p class="recap-sub">' + esc(t('recap.noData')) + '</p><a class="btn btn-light" href="#statements">' + esc(t('home.loadSt')) + '</a></div></div>';
    const H = (x) => (ui.hideSums ? '•••' : M(x));
    const cards = [
      [t('recap.kicker'), mn, t('recap.sub')],
      [t('recap.spent'), H(st.total), st.change === null ? '' : st.change > 2 ? t('recap.more', st.change) : st.change < -2 ? t('recap.less', -st.change) : t('recap.same')],
      [t('recap.habit'), t('recap.habitBig', st.cafeCount), t('recap.habitSub', H(st.cafeSum))],
      [t('recap.best'), st.best ? NZ.fmtDate(st.best.date) : '—', st.best ? t('recap.bestSub', H(st.best.sum), st.daysInLimit, st.days) : ''],
      [t('recap.saved'), st.saved ? '+' + H(st.saved) : '0', st.saved ? t('recap.savedSub') : t('recap.savedNone')]
    ];
    const i = Math.min(ui.recapIdx, cards.length - 1);
    const c = cards[i];
    const bars = i === 1 ? '<ul class="recap-bars">' + st.top.map((x) => '<li><span>' + esc(t('cat.' + x.cat)) + '</span><b>' + H(x.sum) + '</b><i style="width:' + Math.round((x.sum / st.top[0].sum) * 100) + '%"></i></li>').join('') + '</ul>' : '';
    return '<div class="recap r' + i + '"><div class="recap-segs" aria-hidden="true">' + cards.map((_, k) => '<span class="' + (k <= i ? 'on' : '') + '"></span>').join('') + '</div>' +
      '<div class="recap-top"><b>nummaza · ' + esc(mn) + '</b>' + close + '</div>' +
      '<section class="recap-body" aria-live="polite" aria-label="' + esc(t('recap.card', i + 1, cards.length)) + '"><span class="recap-k">' + esc(c[0]) + '</span><h1 class="recap-big">' + esc(c[1]) + '</h1><p class="recap-sub">' + esc(c[2]) + '</p>' + bars + '</section>' +
      '<button type="button" class="tap tap-l" data-a="recapPrev" aria-label="' + esc(t('recap.prev')) + '"></button><button type="button" class="tap tap-r" data-a="recapNext" aria-label="' + esc(t('recap.nextC')) + '"></button>' +
      '<div class="recap-foot">' + (i === cards.length - 1 ? '<a class="btn btn-light btn-lg" href="#goals">' + esc(t('recap.goalNext')) + '</a>' : '') +
      '<label class="check check-light"><input type="checkbox" data-ch="hideSums" ' + (ui.hideSums ? 'checked' : '') + '><span>' + esc(t('recap.hide')) + '</span></label>' +
      '<div class="row-gap"><button type="button" class="btn btn-outline-light grow" data-a="recapShare">' + icon('share', 18) + esc(t('recap.share')) + '</button><button type="button" class="icon-btn icon-btn-light" data-a="recapNext" aria-label="' + esc(t('recap.nextC')) + '">' + icon('send') + '</button></div></div></div>';
  }

  /* ================= ЛИСТЫ (диалоги снизу) ================= */
  function openSheet(name, data) { ui.returnFocus = document.activeElement; ui.sheet = name; ui.sheetData = data || {}; renderSheet(); }
  function closeSheet() {
    if (ui.sheet === 'add' && ui.add && ui.add.amount) S.draft = Object.assign({}, ui.add, { ts: Date.now() }), NZ.save(S);
    ui.sheet = null; ui.sheetData = null; renderSheet();
    if (ui.returnFocus && document.body.contains(ui.returnFocus)) ui.returnFocus.focus();
  }
  let sheetBusy = false;
  function renderSheet() {
    if (sheetBusy) return;
    sheetBusy = true;
    try { renderSheetNow(); } finally { sheetBusy = false; }
  }
  function renderSheetNow() {
    const el = document.getElementById('sheet');
    if (!el) return;
    if (!ui.sheet) { el.innerHTML = ''; el.className = ''; el.dataset.name = ''; document.body.classList.remove('has-sheet'); return; }
    if (!cur.sheet) setHist('pushState', Object.assign({}, cur, { i: cur.i + 1, sheet: 1, d: cur.d ? cur.d + 1 : 0 }));
    // Тот же лист перерисовался (набор суммы): без повторного выезда и без скачка прокрутки
    const y = el.dataset.name === ui.sheet ? el.querySelector('.sheet-body').scrollTop : 0;
    el.className = el.dataset.name ? 'is-open' : '';
    const views = { add: sheetAdd, tx: sheetTx, env: sheetEnv, envAdd: sheetEnvAdd, goal: sheetGoal, goalAdd: sheetGoalAdd, celebrate: sheetCelebrate, news: sheetNews, ios: sheetIos, forgot: sheetForgot, confirm: sheetConfirm };
    const [title, body] = (views[ui.sheet] || EXT.sheets[ui.sheet])();
    el.innerHTML = '<div class="scrim" data-a="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-h"><div class="sheet-head"><h2 id="sheet-h" class="h3">' + esc(title) + '</h2><button type="button" class="icon-btn" data-a="closeSheet" aria-label="' + esc(t('c.close')) + '">' + icon('close') + '</button></div><div class="sheet-body">' + body + '</div></div>';
    el.dataset.name = ui.sheet;
    if (y) el.querySelector('.sheet-body').scrollTop = y;
    document.body.classList.add('has-sheet');
    const f = el.querySelector('[data-autofocus]') || el.querySelector('.sheet button, .sheet input');
    if (f && !el.contains(document.activeElement)) f.focus();
  }

  // --- Новая операция
  function openAdd() {
    const d = S.draft && Date.now() - S.draft.ts < 10 * 60000 ? S.draft : null;
    const lastCat = (S.txs.filter((x) => x.source === 'manual' && x.amount < 0).slice(-1)[0] || {}).cat;
    ui.add = d ? Object.assign({}, d) : { type: 'exp', amount: '', cat: lastCat && NZ.MANUAL_EXP.includes(lastCat) ? lastCat : 'groceries', method: 0, date: today(), merchant: '' };
    S.draft = null; NZ.save(S);
    openSheet('add');
    if (d) toast(t('add.draft'));
  }
  function sheetAdd() {
    const a = ui.add;
    const n = parseInt(a.amount || '0', 10);
    const cats = a.type === 'exp' ? NZ.MANUAL_EXP : NZ.MANUAL_INC;
    let hint = '';
    if (a.type === 'inc') hint = t('add.incHint');
    else if (S.envelopes[a.cat] != null) {
      const e = NZ.envelopes(S, today()).find((x) => x.cat === a.cat);
      const left = (e ? e.left : 0) - n;
      hint = left >= 0 ? t('add.left', t('cat.' + a.cat), M(left)) : '<span class="warn-t">' + esc(t('add.over', t('cat.' + a.cat), M(-left))) + '</span>';
    } else hint = t('add.noEnv');
    if (hint.indexOf('<span') !== 0) hint = esc(hint);
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'];
    return [t('add.title'), '<div class="seg seg-full" role="group">' + ['exp', 'inc'].map((k) => '<button type="button" data-a="addType" data-v="' + k + '" aria-pressed="' + (a.type === k) + '">' + esc(t('add.' + k)) + '</button>').join('') + '</div>' +
      '<div class="amount"><output aria-live="polite" aria-label="' + esc(t('add.amount')) + '" class="' + (a.type === 'inc' ? 'pos' : '') + '">' + (a.type === 'exp' ? '−' : '+') + M(n) + '</output><span class="small">' + hint + '</span></div>' +
      '<div class="cats" role="group">' + cats.map((c) => '<button type="button" class="cat" data-a="addCat" data-v="' + c + '" aria-pressed="' + (a.cat === c) + '"><i style="background:' + NZ.CATS[c].color + '" aria-hidden="true">' + esc(t('cat.' + c)[0]) + '</i><span>' + esc(t('cat.' + c)) + '</span></button>').join('') + '</div>' +
      '<div class="row-gap wrap">' + t('add.methods').map((m, i) => '<button type="button" class="chip-btn" data-a="addMethod" data-v="' + i + '" aria-pressed="' + (a.method === i) + '">' + esc(m) + '</button>').join('') + '</div>' +
      '<div class="grid-2"><label class="field"><span>' + esc(t('add.date')) + '</span><input type="date" id="add-date" data-ch="addDate" value="' + a.date + '" max="' + today() + '" min="' + NZ.addDays(today(), -90) + '"></label><label class="field"><span>' + esc(t('add.where')) + '</span><input id="add-where" data-in="addWhere" value="' + esc(a.merchant) + '" placeholder="' + esc(t('add.wherePh')) + '"></label></div>' +
      '<div class="keypad">' + keys.map((k) => '<button type="button" data-a="key" data-v="' + k + '" ' + (k === 'del' ? 'aria-label="' + esc(t('add.erase')) + '"' : '') + '>' + (k === 'del' ? '←' : k) + '</button>').join('') + '</div>' +
      EXT.addExtras.map((f) => f(a)).join('') +
      '<button type="button" class="btn btn-primary btn-lg" data-a="addSave" ' + (n > 0 ? '' : 'disabled') + '>' + esc(t('c.save')) + '</button>'];
  }
  function addSave() {
    const a = ui.add;
    const n = parseInt(a.amount || '0', 10);
    if (!n) return;
    const before = snapshot();
    const amount = a.type === 'exp' ? -n : n;
    const merchant = a.merchant.trim() || t('cat.' + a.cat);
    const tx = { id: NZ.uid(), date: a.date, amount, raw: merchant, op: 'manual', cat: a.cat, own: false, merchant, confidence: 1, source: 'manual', method: t('add.methods')[a.method] };
    EXT.addApply.forEach((f) => f(tx, a));
    S.txs.push(tx);
    ui.add = null; ui.sheet = null; S.draft = null;
    NZ.save(S); render();
    toast(t('c.saved'), restore(before));
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* нет вибрации */ }
  }

  // --- Операция: категория / удаление
  function sheetTx() {
    const x = S.txs.find((y) => y.id === ui.sheetData.id);
    if (!x) return [t('catS.title'), ''];
    const cats = x.amount < 0 ? NZ.EXP_CATS : NZ.INC_CATS;
    return [t('catS.title'), '<div class="li"><span class="grow"><b>' + esc(x.merchant) + '</b><span class="small muted block">' + esc(NZ.fmtDate(x.date) + ' · ' + x.raw) + '</span></span><b>' + M(x.amount, { sign: true }) + '</b></div>' +
      '<div class="cats" role="group">' + cats.map((c) => '<button type="button" class="cat" data-a="setCat" data-v="' + c + '" aria-pressed="' + (x.cat === c) + '"><i style="background:' + NZ.CATS[c].color + '" aria-hidden="true">' + esc(t('cat.' + c)[0]) + '</i><span>' + esc(t('cat.' + c)) + '</span></button>').join('') + '</div>' +
      (x.source !== 'manual' ? '<label class="check"><input type="checkbox" id="tx-always" ' + (ui.sheetData.always === false ? '' : 'checked') + ' data-ch="txAlways"><span>' + esc(t('catS.always', x.merchant)) + '</span></label>' : '') +
      (EXT.txExtras ? EXT.txExtras(x) : '') +
      '<button type="button" class="btn btn-danger-t" data-a="delTx">' + icon('trash', 18) + esc(t('catS.delTx')) + '</button>'];
  }

  // --- Конверт
  function sheetEnv() {
    const c = ui.sheetData.cat;
    const td = today();
    const p = NZ.period(td, S.profile.payday);
    const ops = NZ.spendIn(S.txs, p.start, NZ.addDays(td, 1)).filter((x) => x.cat === c).sort((a, b) => (a.date < b.date ? 1 : -1));
    const from = NZ.addMonths(NZ.ym(td), -2) + '-01';
    const hist = NZ.spendIn(S.txs, from, p.start).filter((x) => x.cat === c);
    const months = Math.max(1, new Set(hist.map((x) => NZ.ym(x.date))).size);
    const avg = NZ.sum(hist, (x) => -x.amount) / months;
    const err = ui.sheetData.err;
    return [t('cat.' + c), '<form class="stack-14" data-form="env"><label class="field"><span>' + esc(t('env.limitL')) + '</span><input id="env-lim" inputmode="numeric" data-autofocus value="' + esc(String(S.envelopes[c] || '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')) + '" aria-invalid="' + !!err + '">' + (avg ? '<span class="hint">' + esc(t('env.limitHint', M(Math.round(avg / 100) * 100))) + '</span>' : '') + (err ? '<span class="err">' + esc(err) + '</span>' : '') + '</label><button class="btn btn-primary" type="submit">' + esc(t('c.save')) + '</button></form>' +
      '<h3 class="h4 mt-16">' + esc(t('env.ops')) + '</h3>' + (ops.length ? '<ul class="list">' + ops.slice(0, 20).map(txRow).join('') + '</ul>' : '<p class="muted small">' + esc(t('env.noOps')) + '</p>') +
      '<button type="button" class="btn btn-danger-t" data-a="envRemove" data-v="' + c + '">' + esc(t('env.remove')) + '</button>'];
  }
  function sheetEnvAdd() {
    const free = NZ.EXP_CATS.filter((c) => S.envelopes[c] == null);
    return [t('env.addCat'), '<div class="cats" role="group">' + free.map((c) => '<button type="button" class="cat" data-a="envPick" data-v="' + c + '"><i style="background:' + NZ.CATS[c].color + '" aria-hidden="true">' + esc(t('cat.' + c)[0]) + '</i><span>' + esc(t('cat.' + c)) + '</span></button>').join('') + '</div>' + (Object.keys(S.envelopes).length ? '' : '<button type="button" class="btn btn-primary" data-a="envSuggest">' + esc(t('env.suggest')) + '</button>')];
  }
  function maxLimitFor(cat) {
    const inc = S.profile.income || 0;
    if (!inc) return Infinity;
    const reserve = NZ.sum(S.goals.filter((g) => g.saved < g.target), (g) => g.monthly || 0);
    const others = NZ.sum(Object.keys(S.envelopes).filter((c) => c !== cat), (c) => S.envelopes[c]);
    return Math.max(0, inc - reserve - others);
  }

  // --- Цели
  function sheetGoal() {
    const g = ui.sheetData.id ? S.goals.find((x) => x.id === ui.sheetData.id) : null;
    const e = ui.sheetData.err || {};
    const dl = g ? g.deadline.slice(0, 7) : NZ.addMonths(NZ.ym(today()), 12);
    return [g ? t('goal.editT') : t('goal.newT'), '<form class="stack-14" data-form="goal"><label class="field"><span>' + esc(t('goal.name')) + '</span><input id="g-name" data-autofocus value="' + esc(g ? g.name : '') + '" placeholder="' + esc(t('goal.namePh')) + '" aria-invalid="' + !!e.name + '">' + (e.name ? '<span class="err">' + esc(e.name) + '</span>' : '') + '</label>' +
      '<div class="grid-2"><label class="field"><span>' + esc(t('goal.target')) + '</span><input id="g-target" inputmode="numeric" data-in="goalCalc" value="' + esc(g ? g.target : '') + '" aria-invalid="' + !!e.target + '">' + (e.target ? '<span class="err">' + esc(e.target) + '</span>' : '') + '</label><label class="field"><span>' + esc(t('goal.saved')) + '</span><input id="g-saved" inputmode="numeric" data-in="goalCalc" value="' + esc(g ? g.saved : '0') + '"></label></div>' +
      '<div class="grid-2"><label class="field"><span>' + esc(t('goal.deadline')) + '</span><input id="g-dl" type="month" data-ch="goalCalc" min="' + NZ.addMonths(NZ.ym(today()), 1) + '" value="' + dl + '"></label><label class="field"><span>' + esc(t('goal.monthly')) + '</span><input id="g-monthly" inputmode="numeric" value="' + esc(g ? g.monthly : '') + '"><span class="hint" id="g-hint"></span></label></div>' +
      '<button class="btn btn-primary btn-lg" type="submit">' + esc(g ? t('c.save') : t('goal.create')) + '</button>' + (g ? '<button type="button" class="btn btn-danger-t" data-a="goalDel" data-v="' + g.id + '">' + esc(t('goal.del')) + '</button>' : '') + '</form>'];
  }
  function goalCalcHint() {
    const v = (id) => parseInt((document.getElementById(id) || {}).value ? document.getElementById(id).value.replace(/\D/g, '') : '0', 10) || 0;
    const dl = (document.getElementById('g-dl') || {}).value;
    const h = document.getElementById('g-hint');
    if (!h || !dl) return;
    const months = Math.max(1, (+dl.slice(0, 4) - +today().slice(0, 4)) * 12 + (+dl.slice(5, 7) - +today().slice(5, 7)));
    const need = Math.ceil(Math.max(0, v('g-target') - v('g-saved')) / months / 1000) * 1000;
    h.textContent = need ? t('goal.monthlyHint', M(need)) : '';
    const m = document.getElementById('g-monthly');
    if (m && !m.dataset.touched) m.value = need || '';
  }
  function sheetGoalAdd() {
    const g = S.goals.find((x) => x.id === ui.sheetData.id);
    const st = NZ.goalStatus(g, today());
    const sugg = [st.needMonthly, 10000, 50000].filter((v, i, a) => v > 0 && a.indexOf(v) === i);
    return [g.name, '<form class="stack-14" data-form="goalAdd"><label class="field"><span>' + esc(t('goal.amount')) + '</span><input id="ga-amt" inputmode="numeric" data-autofocus value="' + (st.needMonthly || '') + '"></label><div class="row-gap wrap">' + sugg.map((v) => '<button type="button" class="chip-btn" data-a="gaSet" data-v="' + v + '">' + M(v) + '</button>').join('') + '</div><button class="btn btn-primary btn-lg" type="submit">' + esc(t('goal.contribute')) + '</button></form>'];
  }
  function sheetCelebrate() {
    const g = S.goals.find((x) => x.id === ui.sheetData.id);
    return [t('goal.celebT'), '<div class="celebrate"><div class="jar jar-xl" aria-hidden="true"><i style="height:100%"></i></div><p class="h3 center">' + esc(t('goal.celebS', g.name, M(g.saved))) + '</p><button type="button" class="btn btn-primary btn-lg" data-a="goalNew">' + esc(t('goal.celebNew')) + '</button></div>'];
  }
  // «Что нового»: список изменений текущей версии из i18n (news.v1_2 для версии 1.2)
  function sheetNews() {
    const items = t('news.v' + NZ.VERSION.split('.').join('_'));
    const list = Array.isArray(items) ? items : [];
    return [t('news.title'), '<p class="small muted">' + esc(t('news.ver', NZ.VERSION)) + '</p><ul class="news">' + list.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul><button type="button" class="btn btn-primary btn-lg" data-a="closeSheet" data-autofocus>' + esc(t('news.ok')) + '</button>'];
  }
  function sheetIos() {
    const steps = t('ios.steps');
    return [t('ios.title'), '<ol class="news">' + (Array.isArray(steps) ? steps : []).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol><p class="small muted">' + esc(t('ios.note')) + '</p><button type="button" class="btn btn-primary btn-lg" data-a="closeSheet" data-autofocus>' + esc(t('news.ok')) + '</button>'];
  }
  function sheetForgot() {
    if (SERVER() && EXT.sheets.forgotServer) return EXT.sheets.forgotServer();
    if (SERVER()) return [t('auth.forgotTitle'), '<p>' + esc(t('auth.forgotServer')) + '</p>'];
    return [t('auth.forgotTitle'), '<p>' + esc(t('auth.forgotText')) + '</p><button type="button" class="btn btn-danger" data-a="resetAll">' + esc(t('auth.forgotReset')) + '</button>'];
  }
  function sheetConfirm() {
    const d = ui.sheetData;
    return [d.title, '<p>' + esc(d.text) + '</p><div class="row-gap"><button type="button" class="btn grow" data-a="closeSheet">' + esc(t('c.cancel')) + '</button><button type="button" class="btn btn-danger grow" data-a="confirmYes" data-autofocus>' + esc(d.yes) + '</button></div>'];
  }

  /* ================= ДЕЙСТВИЯ ================= */
  const A = {
    lang(el) { S.profile.lang = el.dataset.v; NZ.lang = el.dataset.v; commit(); },
    theme(el) { S.profile.theme = el.dataset.v; commit(); },
    themeToggle() { S.profile.theme = isDark() ? 'light' : 'dark'; commit(); },
    authMode(el) { ui.authMode = el.dataset.v; ui.authErr = {}; render(); },
    pwToggle() { const v = document.getElementById('a-pw').value; ui.pwShow = !ui.pwShow; render(); const p = document.getElementById('a-pw'); p.value = v; p.focus(); },
    forgot() { openSheet('forgot'); },
    resetAll() { NZ.wipe(); S = NZ.defaultState(); ui.sheet = null; ui.authMode = 'up'; location.hash = ''; render(); toast(t('auth.resetDone')); },
    onbNext, onbBack() { S.profile.onbStep = Math.max(0, (S.profile.onbStep || 0) - 1); commit(); },
    onbSkip() { finishOnb(); },
    onbGoal(el) { const amt = document.getElementById('o-gamt'); const mo = document.getElementById('o-gm'); ui.onbGoalMonths = mo ? mo.value : ui.onbGoalMonths; ui.onbGoal = +el.dataset.v; ui.onbGoalAmt = null; render(); },
    payday(el) { const inp = document.getElementById('o-income'); if (inp) S.profile.income = parseInt(inp.value.replace(/\D/g, ''), 10) || S.profile.income; S.profile.payday = +el.dataset.v; commit(); },
    formula() { ui.showFormula = !ui.showFormula; render(); },
    calMove(el) { const base = ui.calYm || NZ.ym(today()); const nx = NZ.addMonths(base, +el.dataset.v); if (nx <= NZ.ym(today())) { ui.calYm = nx; ui.selDay = null; render(); } },
    day(el) { ui.selDay = el.dataset.v; render(); const b = document.querySelector('[data-a="day"][data-v="' + el.dataset.v + '"]'); if (b) b.focus(); },
    dismiss(el) { S.dismissed[el.dataset.v] = 1; commit(); },
    applyUpdate() { const n = window.NummazaNative; if (n && n.applyUpdate) n.applyUpdate(); else location.reload(); },
    openRecap(el) { ui.recapYm = el.dataset.v; ui.recapIdx = 0; },
    rmDemo() {
      const before = snapshot();
      const ids = S.imports.filter((i) => i.demo).map((i) => i.id);
      S.txs = S.txs.filter((x) => ids.indexOf(x.importId) < 0);
      S.imports = S.imports.filter((i) => !i.demo);
      S.demo = false; S.chat = []; ui.importResult = null;
      if (!S.txs.length) S.envelopes = {};
      NZ.save(S); render(); toast(t('st.rmDone'), restore(before));
    },
    tipAct(el) {
      const tp = NZ.tips(S, today()).find((x) => x.id === el.dataset.v);
      if (!tp) return;
      if (tp.action === 'move') return A.envMove({ dataset: { from: tp.from, to: tp.cat, v: tp.amount } });
      if (tp.action.indexOf('numa:') === 0) { go('numa'); ask(tp.action === 'numa:subs' ? t('numa.chips')[4] : t('numa.chips')[1], true); return; }
      if (tp.action === 'home') return A.tipHide(el);
      go(tp.action);
    },
    pushSettings() { const nb = native(); if (nb && nb.openNotifSettings) nb.openNotifSettings(); },
    tipHide(el) { const p = NZ.period(today(), S.profile.payday); const before = snapshot(); S.dismissed[el.dataset.v + ':' + p.start] = 1; NZ.save(S); render(); toast(t('tip.hide'), restore(before)); },
    openTx(el) { openSheet('tx', { id: el.dataset.v }); },
    setCat(el) {
      const x = S.txs.find((y) => y.id === ui.sheetData.id); if (!x) return;
      const before = snapshot();
      const cat = el.dataset.v;
      const always = ui.sheetData.always !== false && x.source !== 'manual';
      x.cat = cat; x.confidence = 1;
      let msg = t('catS.changed');
      if (always) {
        const k = NZ.merchantKey(x.raw);
        S.rules[k] = cat;
        S.txs.forEach((y) => { if (!y.own && NZ.merchantKey(y.raw) === k && Math.sign(y.amount) === Math.sign(x.amount)) { y.cat = cat; y.confidence = 1; } });
        msg = t('catS.remembered', x.merchant, t('cat.' + cat));
      }
      ui.sheet = null; NZ.save(S); render(); toast(msg, restore(before));
    },
    delTx() { const before = snapshot(); S.txs = S.txs.filter((y) => y.id !== ui.sheetData.id); ui.sheet = null; NZ.save(S); render(); toast(t('catS.delDone'), restore(before)); },
    closeSheet,
    back() { goBack(); },
    undo() { const f = ui.toast && ui.toast.undo; ui.toast = null; renderToast(); if (f) f(); },
    openAdd,
    addType(el) { ui.add.type = el.dataset.v; ui.add.cat = el.dataset.v === 'exp' ? 'groceries' : 'salary'; renderSheet(); },
    addCat(el) { ui.add.cat = el.dataset.v; renderSheet(); },
    addMethod(el) { ui.add.method = +el.dataset.v; renderSheet(); },
    key(el) {
      const k = el.dataset.v; let v = ui.add.amount || '';
      if (k === 'del') v = v.slice(0, -1); else { v = (v + k).replace(/^0+/, ''); if (v.length > 9) return; }
      ui.add.amount = v; renderSheet();
      const b = document.querySelector('.keypad [data-v="' + k + '"]'); if (b) b.focus();
      if (navigator.vibrate) try { navigator.vibrate(5); } catch (e) { /* нет вибрации */ }
    },
    addSave,
    envFilter(el) { ui.envFilter = el.dataset.v; render(); },
    envOpen(el) { openSheet('env', { cat: el.dataset.v }); },
    envAdd() { openSheet('envAdd'); },
    envPick(el) { S.envelopes[el.dataset.v] = 0; NZ.save(S); ui.sheet = null; render(); openSheet('env', { cat: el.dataset.v }); },
    envSuggest() { const before = snapshot(); S.envelopes = NZ.suggestLimits(S, today()); ui.sheet = null; NZ.save(S); render(); toast(t('env.set'), restore(before)); },
    envRemove(el) { const before = snapshot(); delete S.envelopes[el.dataset.v]; ui.sheet = null; NZ.save(S); render(); toast(t('env.set'), restore(before)); },
    envMove(el) { const before = snapshot(); const v = +el.dataset.v; S.envelopes[el.dataset.from] = Math.max(0, (S.envelopes[el.dataset.from] || 0) - v); S.envelopes[el.dataset.to] = (S.envelopes[el.dataset.to] || 0) + v; NZ.save(S); render(); toast(t('env.moved', M(v)), restore(before)); },
    donut(el) { ui.donut = el.dataset.v; render(); },
    ask(el) { ask(t('numa.chips')[+el.dataset.v], true); },
    mic() { listen(); },
    numaAct(el) {
      const m = S.chat[+el.dataset.v]; const a = m && m.ans && m.ans.action; if (!a) return;
      if (a.kind === 'go') return go(a.to);
      if (a.kind === 'toGoal') { const g = S.goals.find((x) => x.id === a.goal); if (!g) return; m.ans.done = true; contribute(g, a.amount); }
    },
    clearChat() { const before = snapshot(); S.chat = []; NZ.save(S); render(); toast(t('prof.chatCleared'), restore(before)); },
    loadDemo,
    importCancel() { ui.importing = null; render(); },
    reviewOps() { ui.opsReview = true; },
    opsReview() { ui.opsReview = !ui.opsReview; render(); },
    rmImport(el) {
      const imp = S.imports.find((i) => i.id === el.dataset.v);
      openSheet('confirm', { title: imp.name, text: t('st.rmConfirm', t('c.ops', imp.count)), yes: t('st.rm'), fn: () => { S.txs = S.txs.filter((x) => x.importId !== imp.id); S.imports = S.imports.filter((i) => i.id !== imp.id); if (!S.imports.length) S.demo = false; ui.importResult = null; NZ.save(S); toast(t('st.rmDone')); } });
    },
    confirmYes() { const fn = ui.sheetData.fn; ui.sheet = null; if (fn) fn(); render(); },
    news() { openSheet('news'); },
    iosHow() { openSheet('ios'); },
    goalNew() { ui.sheet = null; openSheet('goal', {}); goalCalcHint(); },
    goalEdit(el) { openSheet('goal', { id: el.dataset.v }); },
    goalAdd(el) { openSheet('goalAdd', { id: el.dataset.v }); },
    gaSet(el) { document.getElementById('ga-amt').value = el.dataset.v; },
    goalDel(el) {
      const g = S.goals.find((x) => x.id === el.dataset.v);
      const doDel = () => { const before = snapshot(); S.goals = S.goals.filter((x) => x.id !== g.id); NZ.save(S); render(); toast(t('goal.delDone'), restore(before)); };
      if (g.saved > 0) openSheet('confirm', { title: g.name, text: t('goal.delConfirm', M(g.saved)), yes: t('goal.del'), fn: doDel });
      else { ui.sheet = null; doDel(); }
    },
    notif(el) { S.profile.notif[el.dataset.v] = !S.profile.notif[el.dataset.v]; commit(); },
    ruleDel(el) { const before = snapshot(); delete S.rules[el.dataset.v]; NZ.save(S); render(); toast(t('catS.changed'), restore(before)); },
    async logout(el) {
      if (!SERVER() || !S.account || !S.account.server) { S.session = false; ui.authMode = 'in'; commit(); return; }
      if (S.sync && S.sync.outbox.length && !(el && el.dataset && el.dataset.force)) {
        await NZ.sync.run();
        if (S.sync.outbox.length) {
          openSheet('confirm', { title: t('prof.logout'), text: t('prof.logoutPending', S.sync.outbox.length), yes: t('prof.logoutAnyway'), fn: () => A.logout({ dataset: { force: '1' } }) });
          return;
        }
      }
      const login = S.account.login;
      await NZ.api.logout();
      const keep = { lang: S.profile.lang, theme: S.profile.theme };
      S = NZ.defaultState(); S.profile.lang = keep.lang; S.profile.theme = keep.theme;
      NZ.syncResetBase(S);
      ui.authMode = 'in'; ui.authLogin = login; ui.authErr = {}; ui.sheet = null;
      commit();
    },
    syncNow() { NZ.sync.run().then(() => render()); },
    recapPrev() { ui.recapIdx = Math.max(0, ui.recapIdx - 1); render(); },
    recapNext() { ui.recapIdx = Math.min(4, ui.recapIdx + 1); render(); },
    recapShare() {
      const ym = ui.recapYm || NZ.addMonths(NZ.ym(today()), -1);
      const st = NZ.monthStats(S, ym);
      const txt = t('recap.shareText', NZ.monthName(ym), ui.hideSums ? '•••' : M(st.total), t('recap.habitBig', st.cafeCount)) + ' — nummaza';
      if (window.NummazaNative && window.NummazaNative.share) { window.NummazaNative.share(txt); return; }
      if (navigator.share) { navigator.share({ text: txt }).catch(() => {}); return; }
      const done = () => toast(t('recap.copied'));
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => toast(txt));
      else toast(txt);
    }
  };

  /* ================= СОБЫТИЯ ================= */
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-a]');
    if (!el || el.disabled) return;
    const fn = A[el.dataset.a] || EXT.actions[el.dataset.a];
    if (!fn) return;
    if (el.tagName === 'A' && !['openRecap', 'reviewOps'].includes(el.dataset.a)) e.preventDefault();
    fn(el, e);
  });
  // Ссылки внутри приложения (#экран) идут через go(), чтобы история была без лишних шагов
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const h = a.getAttribute('href').slice(1);
    if (!ROUTES.includes(h) && !EXT.views[h]) return;
    e.preventDefault();
    go(h);
  });
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-form]');
    if (!f) return;
    e.preventDefault();
    const k = f.dataset.form;
    if (EXT.forms[k]) return EXT.forms[k](f);
    if (k === 'auth') return submitAuth(f);
    if (k === 'chat') { const q = f.q.value; f.q.value = ''; return ask(q); }
    if (k === 'delete') {
      if (document.getElementById('del-w').value.trim().toUpperCase() !== t('del.word')) return;
      if (SERVER() && S.account && S.account.server) {
        try { await NZ.api.deleteAccount(); } catch (err) {
          if (err.code !== 'session_expired') { toast(err.code === 'offline' ? t('del.offline') : t('auth.errServer')); return; }
        }
      }
      NZ.wipe(); S = NZ.defaultState(); ui.authMode = 'up'; ui.authErr = {}; location.hash = ''; ui.route = 'home'; render(); toast(t('del.done')); return;
    }
    if (k === 'env') {
      const c = ui.sheetData.cat;
      const v = parseInt(document.getElementById('env-lim').value.replace(/\D/g, ''), 10) || 0;
      const max = maxLimitFor(c);
      if (v > max) { ui.sheetData.err = t('env.maxErr', M(max)); renderSheet(); document.getElementById('env-lim').focus(); return; }
      const before = snapshot(); S.envelopes[c] = v; ui.sheet = null; NZ.save(S); render(); toast(t('env.set'), restore(before)); return;
    }
    if (k === 'goal') {
      const num = (id) => parseInt((document.getElementById(id).value || '').replace(/\D/g, ''), 10) || 0;
      const name = document.getElementById('g-name').value.trim();
      const target = num('g-target'); const saved = num('g-saved'); const monthly = num('g-monthly');
      const dl = document.getElementById('g-dl').value || NZ.addMonths(NZ.ym(today()), 12);
      const err = {};
      if (!name) err.name = t('goal.errName');
      if (!target) err.target = t('goal.errTarget');
      if (Object.keys(err).length) { ui.sheetData.err = err; renderSheet(); return; }
      const before = snapshot();
      const deadline = dl + '-' + String(Math.min(28, +today().slice(8))).padStart(2, '0');
      let g = ui.sheetData.id ? S.goals.find((x) => x.id === ui.sheetData.id) : null;
      if (g) Object.assign(g, { name, target, saved, monthly, deadline });
      else { g = newGoal(name, target, saved, 12); Object.assign(g, { deadline, monthly: monthly || g.monthly }); S.goals.push(g); }
      ui.sheet = null; NZ.save(S); render(); toast(t('c.saved'), restore(before)); return;
    }
    if (k === 'goalAdd') {
      const v = parseInt(document.getElementById('ga-amt').value.replace(/\D/g, ''), 10) || 0;
      const g = S.goals.find((x) => x.id === ui.sheetData.id);
      if (!v || !g) return;
      ui.sheet = null; renderSheet(); contribute(g, v);
    }
  });
  document.addEventListener('input', (e) => {
    const k = e.target.dataset && e.target.dataset.in;
    if (!k) return;
    if (EXT.input[k]) return EXT.input[k](e.target);
    if (k === 'income') {
      const v = parseInt(e.target.value.replace(/\D/g, ''), 10) || 0;
      const est = document.getElementById('o-est');
      if (est) est.textContent = v ? '≈ ' + M(Math.floor((v * 0.85) / 30 / 100) * 100) : '—';
    }
    if (k === 'addWhere') ui.add.merchant = e.target.value;
    if (k === 'opsq') { ui.opsQuery = e.target.value; const box = document.getElementById('ops-list'); if (box) { const tmp = document.createElement('div'); tmp.innerHTML = viewOps(); box.innerHTML = tmp.querySelector('#ops-list').innerHTML; } }
    if (k === 'delw') { const b = document.getElementById('del-btn'); if (b) b.disabled = e.target.value.trim().toUpperCase() !== t('del.word'); }
    if (k === 'goalCalc') goalCalcHint();
    if (e.target.id === 'g-monthly') e.target.dataset.touched = '1';
  });
  document.addEventListener('change', (e) => {
    const k = e.target.dataset && e.target.dataset.ch;
    if (!k) return;
    if (EXT.change[k]) return EXT.change[k](e.target);
    if (k === 'file') { const f = e.target.files && e.target.files[0]; e.target.value = ''; handleFile(f); }
    if (k === 'income') {
      const before = snapshot();
      S.profile.income = parseInt(e.target.value.replace(/\D/g, ''), 10) || 0; NZ.save(S); render();
      toast(t('prof.updated', M(NZ.safeToday(S, today()).value)), restore(before));
    }
    if (k === 'payday') { const before = snapshot(); S.profile.payday = +e.target.value; NZ.save(S); render(); toast(t('prof.updated', M(NZ.safeToday(S, today()).value)), restore(before)); }
    if (k === 'addDate') ui.add.date = e.target.value || today();
    if (k === 'txAlways') ui.sheetData.always = e.target.checked;
    if (k === 'hideSums') { ui.hideSums = e.target.checked; render(); }
    if (k === 'goalCalc') goalCalcHint();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.sheet) { e.preventDefault(); closeSheet(); }
    if (ui.route === 'recap' && S.session && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !ui.sheet) { (e.key === 'ArrowRight' ? A.recapNext : A.recapPrev)(); }
  });
  window.addEventListener('popstate', onNav);
  window.addEventListener('hashchange', onNav);
  const onScroll = () => document.documentElement.classList.toggle('scrolled', window.scrollY > 6);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('online', render);
  window.addEventListener('offline', render);
  if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render); } catch (e) { /* старый браузер */ } }

  // Перетаскивание файла выписки на вебе
  document.addEventListener('dragover', (e) => { if (ui.route === 'statements' || !S.profile.onboarded) e.preventDefault(); });
  document.addEventListener('drop', (e) => { if (ui.route === 'statements' || !S.profile.onboarded) { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) handleFile(f); } });

  // pdf.js: воркер подключён обычным скриптом (window.pdfjsWorker), поэтому pdf.js работает в основном потоке —
  // так надёжно и в Android WebView по file://, и в браузере.

  NZ.app = {
    get state() { return S; }, set state(v) { S = v; }, render, ui, A, pullShared,
    // помощники для money.js / more.js
    openSheet, closeSheet, renderSheet, toast, snapshot, restore, commit, go, goBack, onBack, prevScreen, canSwipeBack, reducedMotion, esc, icon, M, t, txRow, SERVER, serverAuthDone,
    onSessionExpired() { ui.authMode = 'in'; ui.authLogin = S.account ? S.account.login : ''; ui.authErr = { form: t('auth.expired') }; render(); }
  };
  if (SERVER() && S.session && S.sync) setTimeout(() => NZ.sync.run(), 300);
  startHist();
  render();
  pullPushes(); // уведомления, накопленные пока приложение было закрыто
  pullShared();
  NZ.onOpenAdd = () => { if (S.account && S.session && S.profile.onboarded && !(EXT.lock && EXT.lock.active())) openAdd(); }; // «+» на виджете
  try { if (window.NummazaNative && window.NummazaNative.takeOpen && window.NummazaNative.takeOpen() === 'add') NZ.onOpenAdd(); } catch (e) { /* старый APK */ }
  showNewsOnce();
  if (NZ.moreStart) NZ.moreStart(); // курсы, напоминания, виджет, семья (more.js)
  (function startUpdates() {
    const n = window.NummazaNative;
    if (n) {
      try { if (n.bundleOk) n.bundleOk(); } catch (e) { /* старый APK */ }
      try { if (n.updateReady && n.updateReady()) ui.update = 'ready'; } catch (e) { /* старый APK */ }
    }
    registerSw();
    webUpdateCheck();
    setInterval(webUpdateCheck, 10 * 60000);
    document.addEventListener('visibilitychange', webUpdateCheck);
  })();

  // После обновления версии «Что нового» показывается один раз. Новым пользователям не показываем:
  // для них всё и так новое — просто запоминаем текущую версию.
  function showNewsOnce() {
    const KEY = 'nummaza.seenVersion';
    let seen = null;
    try { seen = localStorage.getItem(KEY); } catch (e) { return; }
    if (seen === NZ.VERSION) return;
    try { localStorage.setItem(KEY, NZ.VERSION); } catch (e) { /* хранилище недоступно */ }
    if (!S.account || !S.session || !S.profile.onboarded || ui.sheet || navigator.webdriver || (EXT.lock && EXT.lock.active())) return;
    setTimeout(() => { if (!ui.sheet) openSheet('news'); }, reducedMotion() ? 0 : 1100);
  }
})();
