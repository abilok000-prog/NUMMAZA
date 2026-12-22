// Свои категории, конверты и цели (разделы 4–7 ТЗ 1.6).
// Запуск: node tests/cats.test.mjs [путь к index.html] [папка для скриншотов]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import path from 'node:path';
import fs from 'node:fs';

const url = 'file://' + path.resolve(process.argv[2] || new URL('../app/index.html', import.meta.url).pathname);
const shots = process.argv[3] || '';
if (shots) fs.mkdirSync(shots, { recursive: true });
let failed = 0; let passed = 0;
const ok = (cond, name) => { if (cond) { passed++; console.log('  ✓', name); } else { failed++; console.log('  ✗', name); } };
const errors = [];
const browser = await chromium.launch();

async function open({ w = 390, h = 844, lang = 'ru', theme = 'light' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ru-RU' });
  await ctx.addInitScript(() => { window.NZ = { _fakeToday: '2026-11-04', _noSplash: true }; });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /i18n/.test(m.text()))) errors.push(m.text()); });
  await page.goto(url);
  await page.evaluate(([lang, theme]) => {
    localStorage.setItem('nummaza.seenVersion', NZ.VERSION);
    const s = NZ.app.state;
    s.account = { login: 'a@b.kz', name: 'Айдана' }; s.session = true;
    Object.assign(s.profile, { onboarded: true, lang, theme, income: 650000, payday: 5 });
    NZ.app.A.loadDemo();
  }, [lang, theme]);
  return {
    page,
    S: (f, arg) => page.evaluate(f, arg),
    go: async (r) => { await page.evaluate((x) => NZ.app.go(x), r); await page.waitForTimeout(60); },
    sheet: () => page.locator('.sheet'),
    act: (a, v) => page.locator('.sheet [data-a="' + a + '"]' + (v ? '[data-v="' + v + '"]' : '')),
    shot: (n) => (shots ? page.screenshot({ path: path.join(shots, n + '.png') }) : null),
    // Ничего не вылезает: ни страница вбок, ни содержимое из плиток и карточек
    fits: () => page.evaluate(() => {
      const bad = [];
      if (document.documentElement.scrollWidth > innerWidth) bad.push('страница ' + document.documentElement.scrollWidth);
      document.querySelectorAll('.main *, .sheet *').forEach((el) => {
        if (el.closest('svg') && el.tagName !== 'svg') return;
        const r = el.getBoundingClientRect(); const cls = el.className.baseVal || el.className || el.tagName;
        if (r.width && (r.right > innerWidth + 0.5 || r.left < -0.5)) bad.push(cls + ' ' + Math.round(r.right));
        const box = el.closest('.env, .card, .cat');
        if (box && box !== el && r.width && r.right > box.getBoundingClientRect().right + 0.5) bad.push('из плитки: ' + cls);
      });
      return bad;
    })
  };
}
const cats = (a) => a.S(() => NZ.app.state.cats);
const nb = (s) => s.replace(/\u00a0/g, ' ');
const csv = (rows) => ({ name: 'v.csv', mimeType: 'text/csv', buffer: Buffer.from('Дата;Сумма;Описание\n' + rows.join('\n')) });

console.log('1. Своя категория расхода из выписки Anytime');
const a = await open();
await a.go('statements');
await a.page.setInputFiles('#file', csv(['01.10.2026;-9 000,00;ANYTIME KZ ALMATY', '03.10.2026;-7 500,00;Anytime carsharing', '12.10.2026;-8 200,00;Anytime carsharing', '02.11.2026;-6 000,00;ANYTIME.KZ']));
await a.page.waitForFunction(() => NZ.app.state.txs.some((x) => /anytime/i.test(x.raw)));
await a.go('home');
await a.page.locator('.fab').click();
ok(await a.sheet().locator('.cat .cat-ic svg').count() === await a.sheet().locator('.cat').count(), 'у каждой плитки иконка, а не буква');
ok((await a.sheet().locator('.cat').last().innerText()).trim() === 'Своя', 'последняя плитка — «Своя»');
for (const k of ['4', '5', '000']) await a.act('key', k).click();
await a.page.fill('#add-where', 'Прокат');
await a.act('catNew').click();
await a.page.getByRole('button', { name: 'Создать категорию' }).click();
ok((await a.sheet().innerText()).includes('Введите название'), 'без названия не создаётся');
await a.page.fill('#uc-name', 'продукты');
await a.page.getByRole('button', { name: 'Создать категорию' }).click();
ok((await a.sheet().innerText()).includes('Такая категория уже есть'), 'дубль встроенной категории не создаётся');
await a.page.fill('#uc-name', 'Аренда машины');
await a.act('catPick', 'key').click();
await a.act('catPick', '#8E62E0').click();
ok(await a.page.inputValue('#uc-name') === 'Аренда машины', 'выбор иконки и цвета не стирает название');
await a.page.fill('#uc-words', 'Anytime, anytime ,');
await a.page.fill('#uc-limit', '99000000');
await a.page.getByRole('button', { name: 'Создать категорию' }).click();
ok((await a.sheet().innerText()).includes('не может быть больше дохода'), 'лимит выше дохода не принимается');
await a.page.fill('#uc-limit', '');
await a.page.getByRole('button', { name: 'Создать категорию' }).click();
ok(nb(await a.sheet().innerText()).includes('Найдено 4 операции Anytime. Перенести?'), 'предложен перенос прошлых операций');
await a.shot('move');
const car = (await cats(a))[0];
ok(/^c_/.test(car.id) && car.kind === 'exp' && car.icon === 'key' && car.color === '#8E62E0' && car.words.length === 1, 'запись по договорённости: ' + JSON.stringify(car.words));
await a.act('catMoveYes').click();
const inCar = () => a.S((id) => NZ.app.state.txs.filter((x) => x.cat === id).length, car.id);
ok(await inCar() === 4, 'прошлые операции перенесены');
ok((await a.page.locator('.amount output').innerText()).replace(/\s/g, '').includes('45000') && await a.page.inputValue('#add-where') === 'Прокат', 'черновик суммы и места на месте');
ok(await a.act('addCat', car.id).getAttribute('aria-pressed') === 'true', 'новая категория выбрана');
await a.page.locator('.toast-in button').click();
ok(await inCar() === 0 && (await cats(a)).length === 1, 'перенос отменяется, категория остаётся');
await a.act('addSave').click();
ok(await inCar() === 1, 'операция сохранена в своей категории');

console.log('2. Новые операции попадают по словам');
await a.go('statements');
await a.page.setInputFiles('#file', csv(['03.11.2026;-5 100,00;Anytime carsharing']));
await a.page.waitForFunction(() => NZ.app.state.txs.some((x) => x.amount === -5100));
ok(await a.S(() => NZ.app.state.txs.find((x) => x.amount === -5100).cat) === car.id, 'Anytime из новой выписки — в своей категории');

console.log('3. Доход, операция, конверт');
await a.go('home');
await a.page.locator('.fab').click();
await a.act('key', '7').click();
await a.act('addType', 'inc').click();
await a.act('catNew').click();
ok(await a.page.locator('#uc-limit, #uc-words').count() === 0, 'у дохода нет лимита и магазинов');
await a.page.fill('#uc-name', 'Сдаю квартиру');
await a.page.getByRole('button', { name: 'Создать категорию' }).click();
const rent = (await cats(a))[1];
ok(rent.kind === 'inc' && await a.act('addCat', rent.id).getAttribute('aria-pressed') === 'true', 'категория дохода создана и выбрана');
await a.act('catNew').click();
await a.page.keyboard.press('Escape');
ok((await a.page.locator('.amount output').innerText()).includes('7'), 'закрыли лист категории — вернулись к вводу суммы');
await a.act('addSave').click();
await a.go('ops');
const glovo = await a.S(() => NZ.app.state.txs.find((x) => /glovo/i.test(x.raw)).id);
await a.S((id) => NZ.app.A.openTx({ dataset: { v: id } }), glovo);
await a.act('catNew').click();
await a.page.fill('#uc-name', 'Доставка еды');
await a.page.getByRole('button', { name: 'Создать категорию' }).click();
ok(await a.S((id) => NZ.catName(NZ.app.state.txs.find((x) => x.id === id).cat), glovo) === 'Доставка еды', 'из листа операции категория сразу выбрана');
await a.go('envelopes');
await a.S(() => { const s = NZ.app.state; Object.keys(s.envelopes).forEach((k) => { s.envelopes[k] = 20000; }); NZ.app.commit(); });
await a.page.locator('.page-head [data-a="envAdd"]').click();
await a.act('catNew').click();
await a.page.fill('#uc-name', 'Собака');
await a.page.fill('#uc-limit', '30 000');
await a.page.getByRole('button', { name: 'Создать категорию' }).click();
const dog = (await cats(a)).find((c) => c.name === 'Собака');
ok(await a.S((id) => NZ.app.state.envelopes[id], dog.id) === 30000 && await a.page.locator('.env[data-v="' + dog.id + '"]').isVisible(), 'конверт с лимитом появился');

console.log('4. Правка, удаление, HTML в названии');
const evil = '<img src=x onerror=x()>';
await a.page.locator('.env[data-v="' + dog.id + '"]').click();
await a.act('catEdit').click();
await a.page.fill('#uc-name', evil);
await a.page.locator('.sheet button[type="submit"]').click();
ok(await a.page.locator('#sheet-h').innerText() === evil, 'правка вернула в лист конверта, HTML показан текстом');
await a.page.keyboard.press('Escape');
let imgs = 0;
for (const r of ['home', 'ops', 'profile', 'envelopes']) { await a.go(r); imgs += await a.page.locator('#app img, #sheet img').count(); }
ok(imgs === 0, 'HTML из названия нигде не выполнился');
await a.page.locator('.env[data-v="' + dog.id + '"]').click();
await a.act('catEdit').click();
await a.act('catDel').click();
ok((await a.sheet().innerText()).includes('Конверт с лимитом тоже удалится'), 'перед удалением спрашивает');
await a.page.keyboard.press('Escape');
ok(await a.page.locator('#uc-name').isVisible(), 'отмена удаления вернула в лист категории');
await a.act('catDel').click();
await a.act('confirmYes').click();
ok(await a.sheet().count() === 0 && !(await cats(a)).some((c) => c.id === dog.id) && await a.S((id) => NZ.app.state.envelopes[id] === undefined, dog.id), 'категория и её конверт удалены');
await a.page.locator('.fab').click();
await a.act('catList').click();
const mine = await a.sheet().innerText();
ok(mine.includes('Сдаю квартиру') && mine.includes('Аренда машины'), '«Мои категории»: расходы и доходы');
await a.act('catEdit', rent.id).click();
await a.act('catDel').click();
ok((await a.sheet().innerText()).includes('«Другой доход»'), 'доход уйдёт в «Другой доход»');
await a.act('confirmYes').click();
ok(await a.S(() => { const l = NZ.app.state.txs.filter((x) => x.amount === 7); return l.length === 1 && l[0].cat === 'other_in'; }), 'операция дохода в «Другом доходе»');
await a.act('catEdit', car.id).click();
await a.act('catDel').click();
await a.act('confirmYes').click();
ok(await a.S(() => NZ.app.state.txs.find((x) => x.amount === -5100).cat) === 'other', 'расход ушёл в «Другое»');
await a.page.locator('.toast-in button').click();
ok(await inCar() === 2, 'удаление отменяется');

console.log('5. Конверты: рисунок, порядок, полоса дохода');
const ENV = ['groceries', 'cafe', 'transport', 'shopping', 'home', 'health', 'subs', 'gifts', 'installments', 'transfers', 'other'];
const setEnv = (p, n, lim, income, share = [0.1, 1.3, 0.9, 0.5, 0]) => p.S(([ids, lim, income, share]) => {
  const s = NZ.app.state;
  s.cats = [{ id: 'c_long', kind: 'exp', name: 'Репетиторство английского'.slice(0, 24), icon: 'book', color: '#A07850', words: [] }];
  s.profile.income = income; s.txs = []; s.envelopes = {}; s.goals = [];
  ids.forEach((c, i) => { s.envelopes[c] = lim; const v = Math.round(lim * share[i % share.length]); if (v) s.txs.push({ id: 'e' + i, date: '2026-11-02', amount: -v, raw: 'x' + i, merchant: 'Магазин ' + i, cat: c, source: 'manual', confidence: 1 }); });
  NZ.app.commit();
}, [['c_long'].concat(ENV.slice(0, n - 1)), lim, income, share]);
const b = await open({ w: 320, h: 700 });
await b.go('envelopes');
for (const n of [1, 2, 5, 12]) {
  await setEnv(b, n, 10000000, 200000000);
  const bad = await b.fits();
  ok(await b.page.locator('.env').count() === n && !bad.length, n + ' конв. по 10 000 000 ₸ при 320px: ' + (bad.slice(0, 4).join('; ') || 'всё помещается'));
  if (shots) await b.page.screenshot({ path: path.join(shots, 'env320-' + n + '.png'), fullPage: true });
}
ok(/^−/.test(await b.page.locator('.env-v').first().innerText()) && await b.page.locator('.env-v.neg').count() > 0, 'перерасход первым, с минусом');
ok(await b.page.evaluate(() => [...document.querySelectorAll('.env')].every((e) => !e.querySelector('.env-v.neg') || !e.querySelector('.ev-bill'))), 'при перерасходе конверт пустой');
await setEnv(b, 2, 100000, 650000, [0, 0.99]);
const span = await b.page.locator('.ev-bill').evaluateAll((l) => l.map((g) => g.getBoundingClientRect().top - g.ownerSVGElement.getBoundingClientRect().top));
ok(Math.abs(span[0] - span[1]) >= 40, 'ход купюры ' + Math.round(Math.abs(span[0] - span[1])) + 'px');
ok((await b.page.locator('.main').innerText()).includes('почти закончилось'), 'янтарная пометка «почти закончилось»');
ok(/Разложено по конвертам\s+200 000 ₸\s+На цели\s+0 ₸\s+Свободно\s+450 000 ₸/.test(nb(await b.page.locator('.inc-l').innerText())), 'доход: конверты, цели, свободно');
await setEnv(b, 2, 100000, 150000);
ok(nb(await b.page.locator('.main').innerText()).includes('Лимиты больше дохода на 50 000 ₸'), 'лимиты больше дохода — сказано, на сколько');
await setEnv(b, 2, 100000, 0);
await b.page.getByRole('link', { name: 'Указать доход' }).click();
ok(await b.S(() => NZ.app.ui.route) === 'profile', 'без дохода есть ссылка «Указать доход»');
await b.go('envelopes');
await b.page.locator('.env[data-v="c_long"]').click();
ok(!(await b.fits()).length, 'лист конверта при 320px помещается');
await b.act('catEdit').click();
ok(!(await b.fits()).length, 'лист категории при 320px помещается');
await b.page.waitForTimeout(300); await b.shot('ucat320');
await b.page.keyboard.press('Escape'); await b.page.keyboard.press('Escape');

console.log('6. Цели');
const setGoals = (p, list) => p.S((list) => { const s = NZ.app.state; s.goals = list.map((g, i) => Object.assign({ id: 'g' + i, createdAt: '2026-05-04', deadline: '2027-05-04', monthly: 20000, startSaved: 0, history: [] }, g)); NZ.app.commit(); }, list);
const hist = [[1, 10], [2, 20], [3, 30], [4, 40]].map(([d, k]) => ({ date: '2026-11-0' + d, amount: k * 1000 }));
await b.go('goals');
await setGoals(b, [{ name: 'Отпуск в Турции', target: 350000, saved: 200000, history: hist }]);
const txt = nb(await b.page.locator('.main').innerText());
ok(!txt.includes('Всего накоплено'), 'одна цель — нет «Всего накоплено»');
ok(/200 000 ₸\s+из 350 000 ₸ · 57%/.test(txt) && /Вы впереди плана на 2\d \d{3} ₸/.test(txt), 'накоплено, цель, процент, опережение');
ok(await b.page.locator('.goal-l li').count() === 3 && !txt.includes('+10 000 ₸'), 'последние 3 пополнения');
for (const saved of [0, 35000, 175000, 200000, 332500]) {
  await setGoals(b, [{ name: 'Дом', target: 350000, saved }]);
  const d = await b.page.evaluate(() => {
    const go = document.querySelector('.way-go'); const rest = document.querySelector('.way-rest'); const dot = document.querySelector('.way-dot');
    const g = go ? go.getTotalLength() : 0; const e = rest.getPointAtLength(0);
    return { k: g / (g + rest.getTotalLength()), off: Math.hypot(e.x - dot.cx.baseVal.value, e.y - dot.cy.baseVal.value) };
  });
  ok(Math.abs(d.k - saved / 350000) < 0.005 && d.off < 0.2, 'точка на ' + (saved / 3500).toFixed(1) + '% пути (по длине линии ' + (d.k * 100).toFixed(1) + '%)');
}
for (const lang of ['ru', 'kk', 'en']) {
  await b.S((l) => { NZ.app.state.profile.lang = l; }, lang);
  await setGoals(b, [{ name: 'Квартира для родителей в Алматы', target: 100000000, saved: 10000000, history: hist }, { name: 'Машина', target: 10000000, saved: 9000000 }, { name: 'Ноутбук', target: 400000, saved: 200000 }]);
  const bad = await b.fits();
  ok(!bad.length && await b.page.locator('.goal-total').count() === 1, 'цели при 320px, ' + lang + ': ' + (bad.slice(0, 4).join('; ') || 'всё помещается'));
  if (shots) await b.page.screenshot({ path: path.join(shots, 'goals320-' + lang + '.png'), fullPage: true });
  await b.go('envelopes'); await setEnv(b, 5, 10000000, 40000000);
  const bad2 = await b.fits();
  ok(!bad2.length, 'конверты при 320px, ' + lang + ': ' + (bad2.slice(0, 4).join('; ') || 'всё помещается'));
  await b.go('goals');
}

if (shots) {
  for (const [n, o] of [['kk-dark', { lang: 'kk', theme: 'dark' }], ['ru-light', {}], ['wide', { w: 1280, h: 900 }]]) {
    const c = await open(o);
    await c.go('envelopes'); await setEnv(c, 5, 150000, 900000);
    await setGoals(c, [{ name: 'Отпуск', target: 350000, saved: 200000, history: hist }]);
    await c.shot(n + '-env');
    await c.page.locator('.env').nth(2).click(); await c.page.waitForTimeout(350); await c.shot(n + '-sheet'); await c.page.keyboard.press('Escape');
    await c.go('goals'); await c.shot(n + '-goal');
    await c.S(() => { NZ.app.state.goals[0].saved = 350000; NZ.app.openSheet('celebrate', { id: 'g0' }); }); await c.page.waitForTimeout(350); await c.shot(n + '-done'); await c.page.keyboard.press('Escape');
    await c.S(() => NZ.app.A.openAdd()); await c.page.waitForTimeout(350); await c.shot(n + '-add');
    await c.act('catNew').click(); await c.page.waitForTimeout(100); await c.shot(n + '-ucat');
  }
}
ok(!errors.length, 'ошибок в консоли нет' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log('\nИтого: ' + passed + ' пройдено, ' + failed + ' с ошибками');
process.exit(failed ? 1 : 0);
