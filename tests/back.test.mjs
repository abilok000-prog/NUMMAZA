// «Назад»: системная кнопка, кнопка браузера и свайп от левого края (раздел 11 ТЗ 1.6).
// Запуск: node tests/back.test.mjs [путь к index.html]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import path from 'node:path';

const url = 'file://' + path.resolve(process.argv[2] || new URL('../app/index.html', import.meta.url).pathname);
let failed = 0; let passed = 0;
const ok = (cond, name) => { if (cond) { passed++; console.log('  ✓', name); } else { failed++; console.log('  ✗', name); } };
const errors = [];
const browser = await chromium.launch();

// standalone — приложение с экрана «Домой» на iPhone; anim — с анимацией (в автотестах она выключена)
async function open({ standalone = true, anim = false, native = false, ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', hasTouch: true, isMobile: true, userAgent: ua });
  await ctx.addInitScript(([standalone, anim, native]) => {
    window.NZ = { _fakeToday: '2026-11-04', _noSplash: true };
    Object.defineProperty(navigator, 'standalone', { get: () => standalone });
    if (anim) Object.defineProperty(navigator, 'webdriver', { get: () => false });
    if (native) window.NummazaNative = { setBars: (hex, dark) => { window._bars = [hex, dark]; } };
  }, [standalone, anim, native]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.setItem('nummaza.seenVersion', NZ.VERSION);
    const s = NZ.app.state;
    s.account = { login: 'a@b.kz', name: 'Айдана' }; s.session = true;
    s.profile.onboarded = true; s.profile.lang = 'ru'; s.profile.income = 650000;
    NZ.app.A.loadDemo();
  });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] });
  const p = {
    ctx, page, touch,
    route: () => page.evaluate(() => NZ.app.ui.route),
    hash: () => page.evaluate(() => location.hash),
    sheet: () => page.locator('.sheet').count(),
    wait: (ms = 250) => page.waitForTimeout(ms),
    back: async () => { await page.evaluate(() => history.back()); await page.waitForTimeout(200); },
    go: async (r) => { await page.evaluate((x) => NZ.app.go(x), r); await page.waitForTimeout(60); },
    // pause — палец замер перед отпусканием: считается расстояние, а не скорость
    swipe: async (x0, x1, { y = 300, dy = 0, pause = 150, end = true, n = 8 } = {}) => {
      await touch('touchStart', x0, y);
      for (let i = 1; i <= n; i++) { await touch('touchMove', x0 + ((x1 - x0) * i) / n, y + (dy * i) / n); await page.waitForTimeout(12); }
      if (!end) return;
      if (pause) await page.waitForTimeout(pause);
      await touch('touchEnd');
      await page.waitForTimeout(450);
    }
  };
  return p;
}

console.log('1. Лист и история');
let a = await open();
await a.go('profile'); await a.go('ops');
await a.page.locator('.fab').click();
ok(await a.sheet() === 1, 'лист открыт');
await a.back();
ok(await a.sheet() === 0 && await a.route() === 'ops' && await a.hash() === '#ops', '«назад» браузера закрыло лист, экран тот же');
await a.page.locator('.fab').click();
ok(await a.page.evaluate(() => NZ.app.onBack()) === true && await a.sheet() === 0 && await a.route() === 'ops', 'onBack закрыл лист, экран тот же');
await a.page.locator('.fab').click();
await a.page.locator('.sheet-head [data-a="closeSheet"]').click();
await a.back();
ok(await a.route() === 'profile', 'после закрытия крестиком «назад» сразу ведёт на прошлый экран');
await a.page.evaluate(() => { NZ.app.A.news(); NZ.app.closeSheet(); });
await a.page.locator('.tabbar a[href="#envelopes"]').click(); // из профиля ссылки на кошелёк больше нет
await a.back();
ok(await a.route() === 'profile' && await a.sheet() === 0, 'переход после листа не оставил лишнего шага');
await a.back();
ok(await a.route() === 'home', 'ещё шаг — главный экран');

console.log('2. Два экрана назад, прямая ссылка, прокрутка');
await a.page.locator('.tabbar a[href="#envelopes"]').click();
await a.page.evaluate(() => { location.hash = 'goals'; }); await a.wait();
await a.back(); ok(await a.route() === 'envelopes', 'первый шаг');
await a.back(); ok(await a.route() === 'home', 'второй шаг');
await a.page.evaluate(() => window.scrollTo(0, 500)); await a.wait(80);
await a.go('envelopes'); ok(await a.page.evaluate(() => scrollY) === 0, 'новый экран открыт сверху');
await a.back(); ok(await a.page.evaluate(() => scrollY) === 500, 'прокрутка прошлого экрана вернулась');
ok(await a.page.evaluate(() => NZ.app.onBack()) === false, 'на главном onBack отдаёт кнопку системе');
await a.go('profile'); await a.page.locator('.back-btn').click(); await a.wait();
ok(await a.route() === 'home', 'кнопка «назад» в шапке');
await a.page.goto('about:blank'); await a.page.goto(url + '#wallet'); await a.wait();
await a.page.locator('.back-btn').click(); await a.wait();
ok(await a.route() === 'home', 'экран открыт по ссылке: «назад» ведёт к родителю (кошелёк — на «Обзоре»)');
await a.go('home');
await a.page.evaluate(() => { NZ.app.openSheet('confirm', { title: 'x', text: 'x', yes: 'x', fn: () => NZ.app.toast('ok') }); NZ.app.A.confirmYes(); });
await a.go('goals'); await a.back();
ok(await a.route() === 'home', 'лист закрылся действием — история без лишнего шага');

console.log('3. Свайп без анимации (автотест, «уменьшить движение»)');
await a.go('envelopes'); await a.go('goals');
await a.swipe(8, 80); ok(await a.route() === 'goals', 'короткий — остались');
await a.swipe(8, 330); ok(await a.route() === 'envelopes', 'длинный — ровно один экран');
await a.swipe(8, 140, { pause: 0, n: 3 }); ok(await a.route() === 'home', 'быстрый короткий — тоже назад');
await a.swipe(8, 330); ok(await a.route() === 'home', 'на главном ничего');
await a.go('goals');
await a.swipe(60, 380); ok(await a.route() === 'goals', 'не от края — ничего');
await a.swipe(8, 200, { dy: 400 }); ok(await a.route() === 'goals', 'вертикальный жест — ничего');
await a.page.evaluate(() => { NZ.app.A.goalNew(); });
await a.swipe(8, 330); ok(await a.sheet() === 1 && await a.route() === 'goals', 'при открытом листе экран не меняется');
await a.page.evaluate(() => NZ.app.onBack());
await a.page.evaluate(() => { const d = document.createElement('div'); d.id = 'rowx'; d.style.cssText = 'position:fixed;z-index:99;left:0;top:200px;width:390px;height:80px;overflow-x:auto;background:#888'; d.innerHTML = '<div style="width:2000px;height:60px"></div>'; document.body.appendChild(d); });
await a.swipe(8, 330, { y: 230 }); ok(await a.route() === 'goals', 'ряд с прокруткой вбок — ничего');
await a.page.evaluate(() => { document.getElementById('rowx').outerHTML = '<input id="inx" style="position:fixed;z-index:99;left:0;top:200px;width:390px;height:80px">'; });
await a.swipe(8, 330, { y: 230 }); ok(await a.route() === 'goals', 'поле ввода — ничего');
await a.ctx.close();

console.log('4. Свайп с анимацией');
let b = await open({ anim: true });
await b.wait(1200);
await b.go('envelopes'); await b.go('goals');
await b.swipe(8, 208, { end: false });
const mid = await b.page.evaluate(() => {
  const l = document.querySelector('.back-layer'); const ids = [...document.querySelectorAll('[id]')].map((x) => x.id);
  return { x: new DOMMatrix(getComputedStyle(document.getElementById('main')).transform).e, inert: l && l.inert && l.getAttribute('aria-hidden') === 'true', txt: l ? l.textContent : '', dup: ids.length - new Set(ids).size, tabs: document.querySelectorAll('.tabbar').length };
});
ok(Math.abs(mid.x - 200) < 2, 'страница идёт за пальцем (' + mid.x + ')');
ok(mid.inert && mid.txt.includes('Конверты') && mid.dup === 0 && mid.tabs === 1, 'под ней видны «Конверты», без дублей id и меню');
if (process.argv[3]) await b.page.screenshot({ path: path.join(process.argv[3], 'swipe-mid.png') });
await b.touch('touchCancel'); await b.wait(100);
ok(await b.route() === 'goals' && await b.page.locator('.back-layer').count() === 0, 'жест забрала система — свой отменён');
await b.swipe(8, 100);
ok(await b.route() === 'goals' && await b.page.evaluate(() => !document.querySelector('.back-layer') && !document.getElementById('main').style.transform), 'короткий свайп вернул страницу на место');
await b.swipe(8, 330); await b.wait(200);
ok(await b.route() === 'envelopes' && await b.page.locator('.back-layer, .swipe-page').count() === 0, 'длинный — ровно один экран назад, следов нет');
await b.go('goals');
await b.swipe(8, 200, { end: false });
await b.page.evaluate(() => history.back()); await b.wait(150);
await b.touch('touchEnd'); await b.wait(500);
ok(await b.route() === 'envelopes', 'система вернулась посреди жеста — второго шага нет');
await b.go('delete'); await b.swipe(8, 330, { y: 650 }); await b.wait(200);
ok(await b.route() === 'envelopes', 'работает и на экране без меню');
await b.ctx.close();

console.log('5. Где жест делает система');
for (const [name, o] of [['вкладка Safari', { standalone: false }], ['приложение Android', { native: true }], ['браузер Android', { ua: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36' }]]) {
  const c = await open(o);
  await c.go('goals'); await c.swipe(8, 330);
  ok(await c.route() === 'goals', name + ': свой свайп выключен');
  if (o.native) {
    ok((await c.page.evaluate(() => window._bars.join())) === '#F5F5F7,false', 'setBars: светлая тема');
    await c.page.evaluate(() => NZ.app.A.themeToggle());
    ok((await c.page.evaluate(() => window._bars.join() + document.querySelector('meta[name="theme-color"]').content)) === '#000000,true#000000', 'setBars и theme-color: тёмная тема');
  }
  await c.ctx.close();
}

ok(errors.length === 0, 'нет ошибок' + (errors.length ? ': ' + errors.join('; ') : ''));
await browser.close();
console.log('\nИтого: ' + passed + ' прошло, ' + failed + ' упало');
process.exit(failed ? 1 : 0);
