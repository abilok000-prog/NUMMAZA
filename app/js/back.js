/* NUMMAZA — свайп «назад» от левого края, как на iPhone.
   Включён только в приложении с экрана «Домой» на iPhone (navigator.standalone). В Android (APK и браузер) и во вкладке
   Safari такой жест уже делает система — второй дал бы двойной шаг. Если жест всё же забрала система, браузер присылает
   touchcancel или popstate — тогда свой бросаем. */
(function () {
  'use strict';
  const NZ = window.NZ;
  const app = NZ.app;
  const EDGE = 24;
  const on = () => navigator.standalone === true && !window.NummazaNative && !/Android/.test(navigator.userAgent);
  const root = document.documentElement;
  let g = null; // текущий жест
  let layer = null;

  const pageEl = () => document.getElementById('main') || document.querySelector('#app > .solo, #app > .recap');
  // Вернуть экран на место и убрать нижний слой (зовёт и app.js при каждой смене экрана)
  function reset() {
    g = null;
    root.classList.remove('swiping', 'swipe-end');
    if (layer) { layer.remove(); layer = null; }
    const p = document.querySelector('#app .swipe-page');
    if (p) { p.classList.remove('swipe-page'); p.style.transform = ''; }
  }
  // Предыдущий экран под текущим: только картинка — без id, фокуса и озвучивания
  function putLayer() {
    const prev = app.prevScreen();
    if (!prev) return;
    layer = document.createElement('div');
    layer.className = 'back-layer';
    layer.inert = true;
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = prev.html;
    layer.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    // Меню и «+» на обоих экранах одни и те же — остаются настоящие, сверху
    if (document.querySelector('#app .tabbar')) layer.querySelectorAll('.tabbar, .fab').forEach((el) => el.remove());
    document.body.appendChild(layer);
    layer.scrollTop = prev.y;
  }
  function move(dx) {
    const p = pageEl();
    if (!p) return;
    p.classList.add('swipe-page');
    p.style.transform = 'translateX(' + dx + 'px)';
    if (layer) layer.style.transform = 'translateX(' + ((dx / window.innerWidth - 1) * 24).toFixed(2) + '%)';
  }
  // Ряд, который сам листается вбок, жест не отдаёт
  function scrollsSideways(el) {
    for (; el && el !== document.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    }
    return false;
  }

  document.addEventListener('touchstart', (e) => {
    if (g && g.done) return; // экран ещё доезжает
    if (g) reset();
    const tch = e.touches[0];
    if (!on() || e.touches.length !== 1 || tch.clientX > EDGE || !app.canSwipeBack()) return;
    if (e.target.closest('input, textarea, select, [contenteditable]') || scrollsSideways(e.target)) return;
    g = { x: tch.clientX, y: tch.clientY, dx: 0, locked: false, pts: [[e.timeStamp, tch.clientX]], calm: app.reducedMotion() };
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!g || g.done) return;
    if (e.touches.length !== 1) { reset(); return; }
    const tch = e.touches[0];
    g.dx = tch.clientX - g.x;
    const dy = Math.abs(tch.clientY - g.y);
    if (!g.locked) {
      if (dy > 10 && dy > g.dx) { g = null; return; }
      if (g.dx < 10 || g.dx < dy * 1.3) return;
      g.locked = true;
      if (!g.calm) { root.classList.add('swiping'); putLayer(); }
    }
    if (e.cancelable) e.preventDefault();
    g.pts.push([e.timeStamp, tch.clientX]);
    if (g.pts.length > 5) g.pts.shift();
    if (!g.calm) move(Math.max(0, g.dx));
  }, { passive: false });

  document.addEventListener('touchend', (e) => {
    if (!g || g.done) return;
    if (!g.locked) { g = null; return; }
    const [t0, x0] = g.pts[0];
    const [t1, x1] = g.pts[g.pts.length - 1];
    // Палец остановился перед отпусканием — скорости нет
    const v = e.timeStamp - t1 > 80 ? 0 : (x1 - x0) / Math.max(1, t1 - t0);
    const far = g.dx > window.innerWidth * 0.4 || (g.dx > 40 && v > 0.5);
    if (g.calm) { g = null; if (far) app.goBack(); return; }
    const mine = g;
    g.done = true;
    root.classList.add('swipe-end');
    move(far ? window.innerWidth : 0);
    setTimeout(() => {
      if (g !== mine) return; // экран уже сменила система
      if (!far || !app.canSwipeBack()) { reset(); return; }
      app.goBack(); // reset() вызовет app.js, когда нарисует прошлый экран
      setTimeout(() => { if (g === mine) reset(); }, 600);
    }, 230);
  });
  document.addEventListener('touchcancel', () => { if (g && !g.done) reset(); });

  NZ.back = { reset };
})();
