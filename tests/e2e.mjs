// Сквозной тест NUMMAZA в настоящем браузере (Playwright + Chromium).
// Запуск: node tests/e2e.mjs [путь к index.html] [папка для скриншотов]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(process.argv[2] || new URL('../app/index.html', import.meta.url).pathname);
const shots = process.argv[3] || '/tmp/nz-shots';
fs.mkdirSync(shots, { recursive: true });
const PDF = '/tmp/kaspi_sample.pdf';
const CSV = '/tmp/sample.csv';
const url = 'file://' + root;

let failed = 0; let passed = 0;
const ok = (cond, name) => { if (cond) { passed++; console.log('  ✓', name); } else { failed++; console.log('  ✗', name); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
await ctx.addInitScript(() => { window.NZ = { _fakeToday: '2026-11-04' }; });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /i18n/.test(m.text()))) errors.push(m.type() + ': ' + m.text()); });
const text = () => page.locator('#app').innerText();
const shot = (n) => page.screenshot({ path: path.join(shots, n + '.png') });

console.log('1. Регистрация');
await page.goto(url);
ok(await page.getByRole('heading', { name: 'Создайте аккаунт' }).isVisible(), 'по умолчанию открыта регистрация');
await page.getByRole('button', { name: 'Создать аккаунт' }).click();
ok((await text()).includes('Введите имя') && (await text()).includes('Отметьте согласие'), 'ошибки пустой формы показаны');
await page.fill('#a-name', 'Айдана');
await page.fill('#a-login', '8 700 123 45 67');
await page.fill('#a-pw', 'nummaza2026');
await page.check('#a-agree');
await shot('01-signup');
await page.getByRole('button', { name: 'Создать аккаунт' }).click();
await page.waitForSelector('text=Добро пожаловать в NUMMAZA');
ok(true, 'аккаунт создан, открыт онбординг');

console.log('2. Онбординг');
await page.getByRole('button', { name: /Қазақша/ }).click();
ok((await text()).includes('NUMMAZA-ға қош келдіңіз'), 'язык переключается на казахский сразу');
await page.getByRole('button', { name: /Русский/ }).click();
await page.getByRole('button', { name: 'Ночная' }).click();
ok((await page.getAttribute('html', 'data-app-theme')) === 'dark', 'ночная тема включилась');
await shot('02-onb-dark');
await page.getByRole('button', { name: 'Дневная' }).click();
await page.getByRole('button', { name: 'Далее' }).click();
await page.getByRole('button', { name: 'Далее' }).click();
ok((await text()).includes('Укажите доход больше 0'), 'без дохода дальше не пускает');
await page.fill('#o-income', '650000');
ok((await page.locator('#o-est').innerText()).includes('18'), 'дневной лимит пересчитывается на лету');
await page.getByRole('button', { name: '5', exact: true }).click();
await page.getByRole('button', { name: 'Далее' }).click();
await page.getByRole('button', { name: /Подушка безопасности/ }).click();
await page.getByRole('button', { name: 'Далее' }).click();
await page.waitForSelector('text=Загрузите выписку Kaspi');
await page.setInputFiles('#file', PDF);
await page.waitForSelector('text=Сегодня можно потратить', { timeout: 15000 });
ok(true, 'PDF-выписка загружена в онбординге, открыт обзор');
await page.waitForTimeout(400);
await shot('03-home');

console.log('3. Обзор');
const st = await page.evaluate(() => { const s = window.NZ.app.state; return { n: s.txs.length, own: s.txs.filter((x) => x.own).length, sal: s.txs.filter((x) => x.cat === 'salary').length, cafe: s.txs.filter((x) => x.cat === 'cafe').length, env: Object.keys(s.envelopes).length, goals: s.goals.length }; });
ok(st.n === 88, 'распознаны все 88 операций из PDF (' + st.n + ')');
ok(st.own === 2 && st.sal === 2, 'переводы с депозита — не доход, зарплата распознана');
ok(st.cafe > 10, 'Glovo попал в «Кафе и доставка»');
ok(st.env > 3, 'лимиты конвертов предложены автоматически');
ok(st.goals === 1, 'цель из онбординга создана');
const safe = await page.locator('.safe-v').innerText();
ok(/\d/.test(safe) && safe.includes('₸'), '«Сегодня можно» посчитано: ' + safe.replace(/\s/g, ' '));
await page.locator('.safe-btn').click();
ok(await page.locator('.formula').isVisible(), 'формула раскрывается по нажатию');
ok(await page.locator('.home-grid .cal, a.ask, [data-a="themeToggle"], .safe-mini').count() === 0, 'на обзоре нет календаря, «Спросите Numa», кнопки темы и повтора суммы');
ok(await page.locator('[data-a="donut"][data-v="period"]').getAttribute('aria-pressed') === 'true', 'диаграмма открывается на «Период»');
ok(await page.locator('.wal [data-a="accNew"]').isVisible() && await page.locator('.wal [data-a="accOpen"]').count() === 0, 'кошелёк виден и без счетов, есть «+ Счёт»');
const blocks = () => page.evaluate(() => ['.safe', '.wal', '.tips', '.donut', '#up-h', '#g-h', '#r-h'].map((q) => { const e = document.querySelector(q); return e ? Math.round(e.getBoundingClientRect().top) : null; }));
const homeOrder = (await blocks()).filter((y) => y !== null);
ok(homeOrder.length >= 6 && homeOrder.every((y, i) => !i || y > homeOrder[i - 1]), 'порядок обзора: сегодня, кошелёк, совет, диаграмма, списания, цели, операции');
ok(await page.locator('.home-grid [data-a="openTx"]').count() === 3, 'последних операций три');
ok((await page.locator('.tip').count()) === 1, 'один совет строкой');
await page.locator('[data-a="tipsMore"]').click();
ok((await page.locator('.tip').count()) > 1, '«Ещё N» раскрывает остальные советы: ' + (await page.locator('.tip').count()));
await page.locator('[data-a="tipsMore"]').click();
ok(await page.locator('.fab').isVisible(), 'кнопка «+» есть на обзоре');

console.log('4. Добавление операции и отмена');
await page.locator('.fab').click();
for (const k of ['3', '5', '0', '0']) await page.locator('.keypad [data-v="' + k + '"]').click();
ok((await page.locator('.amount output').innerText()).includes('3'), 'сумма набирается на клавиатуре');
ok(/останется|минус/.test(await page.locator('.amount .small').innerText()), 'подсказка по конверту считается вживую');
await page.locator('[data-a="addCat"][data-v="cafe"]').click();
await shot('04-add');
await page.getByRole('button', { name: 'Сохранить' }).click();
await page.waitForSelector('.toast-in');
ok(await page.evaluate(() => window.NZ.app.state.txs.length) === 89, 'трата сохранена');
await page.locator('.toast-in button').click();
ok(await page.evaluate(() => window.NZ.app.state.txs.length) === 88, '«Отменить» в тосте возвращает как было');
await page.locator('.fab').click();
await page.locator('.keypad [data-v="7"]').click();
await page.keyboard.press('Escape');
await page.locator('.fab').click();
ok((await page.locator('.amount output').innerText()).includes('7'), 'черновик восстанавливается после закрытия');
await page.keyboard.press('Escape');
await page.evaluate(() => { const s = window.NZ.app.state; s.draft = null; });

console.log('5. Выписки: дубликаты и CSV');
await page.goto(url + '#statements');
await page.setInputFiles('#file', PDF);
await page.waitForSelector('text=Уже были загружены', { timeout: 15000 });
ok(true, 'повторная выписка — дубликаты пропущены');
await page.setInputFiles('#file', CSV);
await page.waitForFunction(() => window.NZ.app.state.txs.some((x) => /starbucks/i.test(x.raw)), null, { timeout: 15000 });
const csv = await page.evaluate(() => window.NZ.app.state.txs.filter((x) => /starbucks|wildberries/i.test(x.raw)).map((x) => x.cat).join(','));
ok(csv === 'cafe,refund', 'CSV разобран, категории верные (' + csv + ')');
const badFile = { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') };
await page.setInputFiles('#file', badFile);
await page.waitForSelector('.err-box', { timeout: 5000 }).catch(() => {}); // тип определяется после чтения файла
ok((await text()).includes('Это не PDF и не CSV'), 'не тот файл — понятная ошибка');
await shot('05-statements');

console.log('6. Исправление категории');
await page.goto(url + '#ops');
await page.locator('.day:not([disabled])').first().click();
ok((await page.locator('.day[aria-pressed="true"]').count()) === 1, 'календарь на «Операциях»: день выбирается');
await page.getByRole('button', { name: 'Предыдущий месяц' }).click();
ok((await text()).toLowerCase().includes('октябрь'), 'календарь листается на прошлый месяц');
await page.getByRole('button', { name: 'проверьте', exact: true }).click();
const reviewN = await page.locator('.li-btn').count();
ok(reviewN >= 1, 'фильтр «проверьте» находит сомнительные операции: ' + reviewN);
await page.locator('.li-btn').first().click();
await page.locator('[data-a="setCat"][data-v="shopping"]').click();
ok((await page.locator('.toast-in').innerText()).includes('Запомнила'), 'категория исправлена и запомнена как правило');
ok(await page.evaluate(() => Object.keys(window.NZ.app.state.rules).length) === 1, 'правило сохранено');

console.log('7. Конверты');
await page.goto(url + '#envelopes');
ok((await page.locator('.env').count()) >= 3, 'конверты показаны');
await page.locator('.env').first().click();
await page.fill('#env-lim', '99000000');
await page.getByRole('button', { name: 'Сохранить' }).click();
ok((await page.locator('.sheet').innerText()).includes('не может быть больше дохода'), 'лимит выше дохода не даёт сохранить');
await page.fill('#env-lim', '150000');
await page.getByRole('button', { name: 'Сохранить' }).click();
ok((await page.locator('.toast-in').innerText()).includes('Лимиты обновлены'), 'лимит сохранён');
ok((await text()).includes('Осталось в конвертах') && (await text()).includes('Разложено по конвертам'), 'сверху остаток в конвертах, ниже — куда разложен доход');
ok(await page.locator('.env-v').evaluateAll((l) => !/no.*over/.test(l.map((x) => (x.classList.contains('neg') ? 'over' : 'no')).join(' '))), 'перерасход стоит первым');
await shot('06-envelopes');

console.log('8. Numa');
await page.goto(url + '#numa');
for (let i = 0; i < 6; i++) {
  await page.locator('[data-a="ask"]').nth(i).click();
  await page.waitForFunction((n) => document.querySelectorAll('.msg-n:not(.thinking)').length >= n, i + 1);
}
const answers = await page.locator('.msg-n:not(.thinking)').allInnerTexts();
ok(answers.length === 6 && answers.every((a) => a.length > 20), 'Numa ответила на все 6 готовых вопросов');
ok(answers[0].includes('доход') && answers[0].includes('₸'), 'ответ о бюджете с суммами');
ok(/Подписк|подписк/.test(answers[4]) && answers[4].includes('2'), 'нашла подписку Netflix');
ok(answers[5].includes('не инвестиционный совет'), 'про депозиты — с оговоркой');
await page.fill('#q', 'сколько я трачу на такси?');
await page.press('#q', 'Enter');
await page.waitForFunction(() => document.querySelectorAll('.msg-n:not(.thinking)').length >= 7);
ok((await page.locator('.msg-n:not(.thinking)').last().innerText()).includes('Транспорт'), 'свободный вопрос про такси понят');
await page.locator('.basis summary').last().click();
ok((await page.locator('.basis').last().innerText()).includes('на устройстве'), '«На чём основан ответ» раскрывается');
await shot('07-numa');

console.log('9. Цели');
await page.goto(url + '#goals');
await page.getByRole('button', { name: '+ Цель' }).click();
await page.getByRole('button', { name: 'Создать цель' }).click();
ok((await page.locator('.sheet').innerText()).includes('Введите название'), 'пустую цель создать нельзя');
await page.fill('#g-name', 'Ноутбук');
await page.fill('#g-target', '100000');
await page.locator('#g-target').dispatchEvent('input');
ok((await page.locator('#g-hint').innerText()).includes('в месяц'), 'подсказка по взносу считается');
await page.getByRole('button', { name: 'Создать цель' }).click();
await page.locator('.goal').filter({ hasText: 'Ноутбук' }).getByRole('button', { name: 'Пополнить' }).click();
await page.fill('#ga-amt', '60000');
await page.locator('.sheet').getByRole('button', { name: 'Пополнить' }).click();
ok((await page.locator('.toast-in').innerText()).includes('50% пути'), 'отметка 50% пути');
await page.locator('.goal').filter({ hasText: 'Ноутбук' }).getByRole('button', { name: 'Пополнить' }).click();
await page.fill('#ga-amt', '40000');
await page.locator('.sheet').getByRole('button', { name: 'Пополнить' }).click();
ok(await page.getByRole('heading', { name: 'Цель достигнута!' }).isVisible(), 'экран-поздравление на 100%');
ok(await page.locator('.celebrate .way-done').count() === 1 && await page.locator('.jar').count() === 0, 'в поздравлении — пройденный путь');
await shot('08-goal-done');
await page.keyboard.press('Escape');

console.log('10. Итоги месяца');
await page.goto(url + '#recap');
ok((await text()).toLowerCase().includes('итоги месяца') && (await text()).toLowerCase().includes('октябрь'), 'итоги за октябрь открыты');
for (let i = 0; i < 4; i++) await page.locator('.tap-r').click();
ok((await text()).includes('Поставить цель на месяц'), 'последняя карточка с действием');
await shot('09-recap');

console.log('11. Профиль, язык, тема, данные');
await page.goto(url + '#profile');
await page.locator('[data-a="lang"][data-v="en"]').click();
ok((await page.locator('.tabbar').innerText()).includes('Overview'), 'интерфейс на английском');
await page.locator('[data-a="lang"][data-v="kk"]').click();
ok((await page.locator('.tabbar').innerText()).includes('Шолу'), 'интерфейс на казахском');
for (const r of ['home', 'envelopes', 'numa', 'goals', 'statements', 'ops', 'recap']) { await page.goto(url + '#' + r); await page.waitForTimeout(80); }
await page.goto(url + '#home');
await shot('10-home-kk');
await page.goto(url + '#profile');
await page.locator('[data-a="lang"][data-v="en"]').click();
for (const r of ['home', 'envelopes', 'numa', 'goals', 'statements', 'ops', 'recap']) { await page.goto(url + '#' + r); await page.waitForTimeout(80); }
await page.goto(url + '#profile');
await page.locator('[data-a="lang"][data-v="ru"]').click();
await page.locator('[data-a="theme"][data-v="dark"]').click();
await page.goto(url + '#home');
await shot('11-home-dark');
await page.goto(url + '#profile');
await page.fill('#p-income', '700000');
await page.locator('#p-income').dispatchEvent('change');
ok((await page.locator('.toast-in').innerText()).includes('Лимит обновлён'), 'смена дохода пересчитывает лимит');
await page.goto(url + '#profile');
const order = await page.evaluate(() => Array.from(document.querySelectorAll('#main > *')).map((el) => el.classList.contains('me-head') ? 'me' : el.querySelector('#p-income') ? 'budget' : el.querySelector('[data-a="theme"]') ? 'look' : el.querySelector('[data-a="notif2"]') ? 'notif' : el.querySelector('[data-a="pinToggle"]') ? 'sec' : el.querySelector('[data-a="myData"]') ? 'data' : el.matches('[data-a="logout"]') ? 'out' : '').filter(Boolean).join());
ok(order === 'me,budget,look,notif,sec,data,out', 'порядок блоков профиля: ' + order);
ok(await page.locator('#main a[href="#wallet"], #main a[href="#family"], #rec-card, .sync-foot').count() === 0, 'без сервера нет кошелька, семьи, почты и синхронизации');
ok(await page.evaluate(() => { const c = (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; }; const a = document.querySelector('.me-head .ava'); const n = document.querySelector('.me-head h2'); return Math.abs(c(a) - c(n)) < 1.5 && n.getBoundingClientRect().top >= a.getBoundingClientRect().bottom; }), 'имя по центру под аватаром');
for (const w of [320, 390]) {
  await page.setViewportSize({ width: w, height: 844 });
  ok(await page.evaluate(() => { const b = document.querySelector('[data-a="theme"][data-v="system"]'); return b.scrollWidth <= b.clientWidth + 1 && b.offsetHeight < 60 && document.documentElement.scrollWidth <= window.innerWidth; }), '«Как в системе» в одну строку на ' + w);
}
await page.evaluate(() => { location.hash = 'family'; });
await page.waitForTimeout(100);
ok(await page.evaluate(() => window.NZ.app.ui.route === 'home'), 'без сервера #family ведёт на «Обзор»');

// Имя и фото без сервера. JPEG 200×100 (слева красный, справа синий) с EXIF «повернуть на 90°»
await page.goto(url + '#profile');
const jpg = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 100; const g = c.getContext('2d'); g.fillStyle = '#f00'; g.fillRect(0, 0, 100, 100); g.fillStyle = '#00f'; g.fillRect(100, 0, 100, 100); return c.toDataURL('image/jpeg', 0.95).split(',')[1]; }), 'base64');
const exif = Buffer.from('ffe1002245786966000049492a00080000000100120103000100000006000000' + '00000000', 'hex');
await page.locator('[data-a="meEdit"]').click();
await page.setInputFiles('#ava-file', { name: 'x.heic', mimeType: 'image/heic', buffer: Buffer.from('not an image') });
await page.waitForSelector('#sheet .err-box');
ok((await page.locator('#sheet .err-box').innerText()).includes('HEIC'), 'нечитаемое фото — понятная ошибка');
await page.setInputFiles('#ava-file', { name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([jpg.subarray(0, 2), exif, jpg.subarray(2)]) });
await page.waitForSelector('#ava-crop');
await page.locator('#ava-zoom').fill('1.5');
await page.locator('#ava-zoom').fill('1');
await page.locator('#ava-crop').focus();
await page.keyboard.press('Shift+ArrowUp'); // фото вверх на 32 px: граница цветов уезжает со строки 128 на 96
await page.fill('#me-name', 'Дана');
await page.locator('[data-form="me"] [type="submit"]').click();
await page.waitForFunction(() => !window.NZ.app.ui.sheet);
const ava = await page.evaluate(async () => {
  const a = window.NZ.app.state.account;
  const i = new Image(); i.src = a.avatar; await i.decode();
  const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
  return { name: a.name, ok: /^data:image\/(webp|jpeg);base64,/.test(a.avatar), w: i.width, h: i.height, bytes: atob(a.avatar.split(',')[1]).length, bottom: Array.from(g.getImageData(128, 236, 1, 1).data), top: Array.from(g.getImageData(128, 20, 1, 1).data), mid: Array.from(g.getImageData(128, 110, 1, 1).data) };
});
ok(ava.name === 'Дана' && ava.ok && ava.w === 256 && ava.h === 256 && ava.bytes <= 60 * 1024, 'фото 256×256 и не больше 60 КБ: ' + ava.bytes);
ok(ava.top[0] > 200 && ava.bottom[2] > 200 && ava.bottom[0] < 60, 'поворот из EXIF учтён');
ok(ava.mid[2] > 200 && ava.mid[0] < 60, 'стрелки двигают фото в кадре');
ok(await page.locator('.me-head .ava img').count() === 1 && await page.locator('.tabbar .side-only .ava img').count() === 1, 'фото в профиле и в боковом меню');
await shot('10a-profile-photo');
await page.locator('[data-a="meEdit"]').click();
await page.locator('[data-a="avaRemove"]').click();
await page.locator('[data-form="me"] [type="submit"]').click();
ok((await page.locator('.me-head .ava').innerText()) === 'Д', 'фото удалено — снова буква');
ok(await page.evaluate(() => window.NZ.avatarHtml('sm', { name: 'x', avatar: 'data:image/svg+xml;base64,AAAA' }).indexOf('<img') < 0 && window.NZ.avatarHtml('sm', { name: '<b>', avatar: '"><script>' }).indexOf('&lt;') > 0), 'чужая строка вместо фото не становится картинкой');

await page.locator('[data-a="myData"]').click();
ok(await page.locator('#sheet [data-a="exportCsv"], #sheet [data-a="rulesToggle"], #sheet [data-a="clearChat"], #sheet a[href="#delete"]').count() === 4, '«Мои данные»: экспорт, правила, переписка, удаление аккаунта');
await page.keyboard.press('Escape');
await page.locator('[data-a="notif2"][data-v="tips"]').click();
await page.goto(url + '#home');
ok((await page.locator('.tip').count()) === 0, 'советы отключаются в профиле');

console.log('12. Выход и вход');
await page.goto(url + '#profile');
await page.getByRole('button', { name: 'Выйти' }).click();
await page.fill('#a-login', '+77001234567');
await page.fill('#a-pw', 'wrongpass1');
await page.getByRole('button', { name: 'Войти' }).click();
await page.waitForSelector('.err-box');
ok((await text()).includes('Осталось попыток: 4'), 'неверный пароль — понятная ошибка с попытками');
await page.fill('#a-login', '87001234567');
await page.fill('#a-pw', 'nummaza2026');
await page.getByRole('button', { name: 'Войти' }).click();
await page.waitForSelector('.safe-v');
ok(true, 'вход по паролю работает, данные на месте');

console.log('13. Компьютер');
await page.setViewportSize({ width: 1280, height: 900 });
await page.goto(url + '#home');
await page.waitForTimeout(200);
ok(await page.locator('.tabbar .brand').isVisible(), 'на широком экране — боковое меню');
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
ok(!overflow, 'нет горизонтальной прокрутки');
await shot('12-desktop-dark');
await page.setViewportSize({ width: 390, height: 844 });

console.log('14. Удаление аккаунта');
await page.goto(url + '#delete');
ok(await page.locator('#del-btn').isDisabled(), 'кнопка неактивна без слова-подтверждения');
await page.fill('#del-w', 'удалить');
ok(!(await page.locator('#del-btn').isDisabled()), 'после ввода слова — активна');
await page.locator('#del-btn').click();
await page.waitForSelector('text=Создайте аккаунт');
ok(await page.evaluate(() => localStorage.getItem('nummaza.v1') === null || JSON.parse(localStorage.getItem('nummaza.v1')).account === null), 'все данные удалены');

console.log('15. Пример данных без файла');
await page.fill('#a-name', 'Тест'); await page.fill('#a-login', 'test@example.com'); await page.fill('#a-pw', 'abcd1234'); await page.check('#a-agree');
await page.getByRole('button', { name: 'Создать аккаунт' }).click();
for (let i = 0; i < 3; i++) { await page.waitForSelector('[data-a="onbNext"]'); if (i === 1) await page.fill('#o-income', '400000'); await page.locator('[data-a="onbNext"]').click(); }
await page.getByRole('button', { name: 'Попробовать на примере' }).click();
await page.waitForSelector('.safe-v');
ok((await text()).includes('пример данных'), 'пример данных загружен и помечен');
const homeH = await page.evaluate(() => document.documentElement.scrollHeight);
ok(homeH <= 2110, 'обзор с примером данных не длиннее 2,5 экранов: ' + homeH + 'px');
await page.evaluate(() => { location.hash = 'statements'; });
await page.waitForSelector('#file', { state: 'attached' });
ok(await page.locator('[data-a="loadDemo"]').count() === 0, 'пример данных не предлагается, когда операции уже есть');
await page.evaluate(() => { location.hash = 'home'; });
await page.getByRole('button', { name: 'Удалить пример' }).click();
ok(await page.evaluate(() => window.NZ.app.state.txs.length) === 0, 'пример удаляется одной кнопкой');

console.log('16. Траты из уведомлений банка (мост Android подменён)');
await page.evaluate(() => {
  const t0 = new Date('2026-11-04T12:00:00').getTime();
  let queue = [
    { pkg: 'kz.kaspi.mobile', title: 'Kaspi.kz', text: 'Покупка 2 500 ₸ MAGNUM ALMATY. Доступно 45 000 ₸', time: t0 },
    { pkg: 'kz.kaspi.mobile', title: 'Kaspi.kz', text: 'Покупка 2 500 ₸ MAGNUM ALMATY. Доступно 45 000 ₸', time: t0 + 10000 },
    { pkg: 'kz.kaspi.mobile', title: 'Kaspi.kz', text: 'Код подтверждения: 1234. Никому не сообщайте', time: t0 + 20000 },
    { pkg: 'kz.kaspi.mobile', title: 'Kaspi.kz', text: 'Вам перевели 5 000 ₸ от Айгерим Б.', time: t0 + 30000 },
    { pkg: 'kz.halyk.onlinebank', title: 'Homebank', text: 'Оплата 3 450,00 KZT GLOVO*KZ Остаток: 120 000,00 KZT', time: t0 + 40000 }
  ];
  let access = false;
  window.NummazaNative = { notifAccess: () => access, openNotifSettings: () => { access = true; }, pullNotifications: () => { const r = JSON.stringify(queue); queue = []; return r; }, share() {} };
  location.hash = 'statements';
});
await page.waitForSelector('#push-h');
ok((await text()).includes('Выключено'), 'карточка уведомлений: доступ выключен');
await page.locator('[data-a="pushSettings"]').click();
await page.evaluate(() => window.NZ.onNativeResume());
const pushTx = await page.evaluate(() => window.NZ.app.state.txs.filter((x) => x.source === 'push').map((x) => x.amount + ' ' + x.cat));
ok(pushTx.length === 3, 'из 5 уведомлений добавлено 3 операции (повтор и код пропущены): ' + pushTx.join(', '));
ok(pushTx.includes('-2500 groceries') && pushTx.includes('5000 transfer_in') && pushTx.includes('-3450 cafe'), 'суммы, знак и категории распознаны');
ok((await page.locator('.toast-in').innerText()).includes('Из уведомлений'), 'тост об импорте с отменой');
ok((await text()).includes('Включено'), 'после разрешения — «Включено»');
await page.evaluate(() => {
  const S = window.NZ.app.state;
  const covered = window.NZ.dropPushesCovered(S.txs, [{ date: '2026-11-04', amount: -2500 }]);
  window.__pushLeft = covered.kept.filter((x) => x.source === 'push').length;
});
ok(await page.evaluate(() => window.__pushLeft) === 2, 'строка выписки заменяет такую же операцию из уведомления');

console.log('\n17. Версия 1.4 и «Что нового»');
await page.evaluate(() => { location.hash = 'profile'; });
await page.waitForSelector('[data-a="news"]');
ok((await text()).includes('NUMMAZA 1.6'), 'в профиле версия 1.6');
await page.locator('[data-a="news"]').click();
await page.waitForSelector('.news li');
ok(await page.locator('#sheet-h').innerText() === 'Что нового', 'открылся лист «Что нового»');
ok(await page.locator('.news li').count() === 6, 'в списке 6 изменений версии 1.6');
ok(await page.evaluate(() => ['kk', 'en'].every((l) => { const p = window.NZ.lang; window.NZ.lang = l; const r = window.NZ.t('news.v1_4'); window.NZ.lang = p; return Array.isArray(r) && r.length === 2; })), 'список изменений переведён на казахский и английский');
await page.locator('.sheet [data-a="closeSheet"].btn').click();
ok(await page.locator('.news').count() === 0, '«Понятно» закрывает лист');

console.log('\n18. Обновления: новая веб-версия и новый APK (мост Android подменён)');
await page.evaluate(() => {
  window.NummazaNative.apkUpdate = () => JSON.stringify({ name: '1.3', url: 'https://example.com/NUMMAZA.apk' });
  window.NummazaNative.applyUpdate = () => { window.__applied = true; };
  location.hash = 'home';
});
await page.waitForSelector('.banner-ink a[href="https://example.com/NUMMAZA-full.apk"]');
ok((await text()).includes('Вышло приложение 1.3 для Android'), 'на «Обзоре» — баннер о новом APK со ссылкой (APK с уведомлениями банков → NUMMAZA-full.apk)');
await page.locator('[data-a="dismiss"][data-v="apk:1.3"]').click();
ok(await page.locator('a[href="https://example.com/NUMMAZA-full.apk"]').count() === 0, 'баннер APK можно закрыть');
await page.evaluate(() => window.NZ.onUpdateReady());
await page.waitForSelector('[data-a="applyUpdate"]');
ok((await text()).includes('Доступна новая версия NUMMAZA'), 'скачано обновление — баннер «Обновить»');
await page.locator('[data-a="applyUpdate"]').click();
ok(await page.evaluate(() => window.__applied === true), '«Обновить» применяет обновление через Android');

console.log('\n18b. Обычный APK без уведомлений банков (Play Защита)');
await page.reload(); // как после «Обновить» на телефоне
await page.waitForSelector('.safe-v');
await page.evaluate(() => {
  window.NummazaNative = { notifAccess: () => false, openNotifSettings() {}, pullNotifications: () => '[]', share() {} };
  window.NummazaNative.bankNotif = () => false;
  window.NummazaNative.apkUpdate = () => JSON.stringify({ name: '1.3.2', url: 'https://example.com/NUMMAZA.apk' });
  location.hash = 'statements';
});
await page.waitForSelector('[data-a="pickFile"], #file', { state: 'attached' });
ok(await page.locator('a[href$="/NUMMAZA-full.apk"]').count() === 1 && await page.locator('[data-a="pushSettings"]').count() === 0, 'обычный APK объясняет, что Kaspi не читает, и даёт ссылку на полную сборку');
await page.evaluate(() => { location.hash = 'home'; });
await page.waitForSelector('.banner-ink a[href="https://example.com/NUMMAZA.apk"]');
ok(true, 'обычный APK обновляется на обычный NUMMAZA.apk');
await page.evaluate(() => { window.NummazaNative.bankNotif = () => true; });

console.log('\n19. Версия 1.3: кошелёк, рассрочки, экспорт, PIN-код');
await page.evaluate(() => { delete window.NummazaNative.apkUpdate; location.hash = 'wallet'; });
await page.waitForSelector('[data-a="accNew"]');
ok((await text()).includes('Рассрочки и кредиты'), 'экран «Кошелёк» открыт');
await page.locator('[data-a="accNew"]').click();
await page.fill('#acc-name', 'Kaspi Gold');
await page.fill('#acc-bal', '120000');
await page.locator('.sheet button[type="submit"]').click();
await page.waitForSelector('text=Kaspi Gold');
ok(await page.evaluate(() => window.NZ.app.state.accounts.length === 1 && window.NZ.app.state.accounts[0].balance === 120000), 'счёт добавлен с остатком 120 000');
await page.locator('[data-a="accNew"]').click();
await page.fill('#acc-name', 'Доллары');
await page.locator('[data-a="accCur"][data-v="USD"]').click();
await page.fill('#acc-bal', '100');
await page.locator('.sheet button[type="submit"]').click();
await page.waitForSelector('text=Доллары');
const nw = await page.evaluate(() => window.NZ.netWorth(window.NZ.app.state).assets);
ok(nw > 120000 + 100 * 400, 'валютный счёт пересчитан в тенге (' + nw + ')');
const safeBefore = await page.evaluate(() => window.NZ.safeToday(window.NZ.app.state, window.NZ.today()).value);
await page.locator('[data-a="loanNew"]').click();
await page.locator('.sheet button[type="submit"]').click();
ok((await page.locator('.sheet').innerText()).includes('Введите название'), 'пустую рассрочку сохранить нельзя');
await page.fill('#ln-name', 'iPhone 0-0-12');
await page.fill('#ln-monthly', '45000');
await page.fill('#ln-left', '10');
await page.fill('#ln-next', '2026-11-04'); // день зарплаты 5-го: платёж сегодня попадает в текущий период
await page.locator('.sheet button[type="submit"]').click();
await page.waitForSelector('.toast-in');
ok((await page.locator('.toast-in').innerText()).includes('Сегодня можно'), 'после сохранения рассрочки — тост с новым лимитом');
const safeAfter = await page.evaluate(() => window.NZ.safeToday(window.NZ.app.state, window.NZ.today()).value);
ok(safeAfter < safeBefore, 'платёж по рассрочке уменьшил «Сегодня можно»: ' + safeBefore + ' → ' + safeAfter);
ok(await page.evaluate(() => window.NZ.upcoming(window.NZ.app.state, window.NZ.today()).some((u) => u.loan)), 'платёж появился в ближайших платежах');
ok((await text()).includes('Осталось 10 платежей'), 'на карточке — сколько платежей осталось');
await shot('19-wallet');
ok(await page.evaluate(() => { const s = JSON.parse(JSON.stringify(window.NZ.app.state)); s.loans[0].next = '2026-11-08'; return window.NZ.reminderPlan(s, new Date('2026-11-04T10:00:00').getTime()).some((p) => /iPhone/.test(p.body) && p.at === new Date('2026-11-07T19:00:00').getTime()); }), 'напоминание накануне платежа запланировано');

await page.evaluate(() => { location.hash = 'profile'; });
await page.locator('[data-a="myData"]').click();
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-a="exportCsv"]').click()]);
const csvPath = await dl.path();
const expCsv = fs.readFileSync(csvPath, 'utf8');
ok(/\.csv$/.test(dl.suggestedFilename()) && expCsv.charCodeAt(0) === 0xFEFF && expCsv.includes('Дата;Сумма'), 'экспорт: CSV для Excel с заголовком (' + dl.suggestedFilename() + ')');
ok(expCsv.split('\n').filter((l) => l.trim()).length === 1 + (await page.evaluate(() => window.NZ.app.state.txs.length)), 'экспорт: все операции в файле');

await page.keyboard.press('Escape');
await page.locator('[data-a="pinToggle"]').click();
for (const k of '1234') await page.locator('.sheet [data-a="pinSetKey"][data-v="' + k + '"]').click();
ok((await page.locator('#sheet-h').innerText()) === 'Повторите PIN-код', 'PIN: просит повторить');
for (const k of '1239') await page.locator('.sheet [data-a="pinSetKey"][data-v="' + k + '"]').click();
ok((await page.locator('.sheet').innerText()).includes('не совпали'), 'PIN: несовпадение замечено');
for (const k of '12341234') await page.locator('.sheet [data-a="pinSetKey"][data-v="' + k + '"]').click();
await page.waitForSelector('.toast-in');
ok(await page.evaluate(() => !!window.NZ.app.state.lock.hash && !JSON.stringify(window.NZ.app.state.lock).includes('1234')), 'PIN включён и хранится только как хеш');
await page.reload();
await page.waitForSelector('text=Введите PIN-код');
ok(!(await text()).includes('Сегодня можно'), 'после перезапуска — экран PIN, данные скрыты');
await shot('19-pin');
for (const k of '0000') await page.locator('[data-a="pinKey"][data-v="' + k + '"]').click();
await page.waitForSelector('text=Неверный PIN-код');
ok(true, 'неверный PIN отклонён');
for (const k of '1234') await page.locator('[data-a="pinKey"][data-v="' + k + '"]').click();
await page.waitForSelector('[data-a="pinToggle"]');
ok(true, 'верный PIN открывает приложение');
await page.evaluate(() => { location.hash = 'profile'; });
await page.locator('[data-a="pinToggle"]').click();
ok(await page.evaluate(() => !window.NZ.app.state.lock), 'PIN можно выключить');

console.log('\n20. Numa: Gemini и голосовой ввод');
// Сервер подменён: вход есть, ключ Gemini задан
await page.evaluate(() => {
  window.__numaCalls = [];
  Object.assign(window.NZ.api, {
    enabled: () => true, hasSession: () => true,
    pub: async (path) => (path === '/numa/status' ? { ai: true } : {}),
    numa: async (q, lang, ctx) => { window.__numaCalls.push({ q, lang, ctx }); return { lead: 'Gemini: можно купить ноутбук через 4 месяца', facts: ['Свободно в месяц ≈ 60 000 ₸'], next: 'Создайте цель «Ноутбук»' }; },
    sync: async () => ({ cursor: 0, changes: [] })
  });
  location.hash = 'numa';
});
await page.waitForSelector('#q');
await page.fill('#q', 'что выгоднее — ипотека или аренда?');
await page.locator('.chat-form [type="submit"]').click();
await page.waitForSelector('.ai-tag');
ok((await page.locator('.chat-log').innerText()).includes('Gemini: можно купить ноутбук'), 'непонятый вопрос — ответ Gemini с пометкой');
const call = await page.evaluate(() => window.__numaCalls[0]);
ok(call && call.lang === 'ru' && call.ctx && typeof call.ctx.spent === 'number' && call.ctx.byCategory, 'в Gemini уходит вопрос, язык и сводка');
ok(!JSON.stringify(call.ctx).includes('"txs"') && JSON.stringify(call.ctx).length <= 4096, 'сводка без операций и не больше 4 КБ');
const nBefore = await page.locator('.msg-n').count();
await page.fill('#q', 'сколько я трачу на такси?');
await page.locator('.chat-form [type="submit"]').click();
await page.waitForFunction((n) => document.querySelectorAll('.msg-n').length > n && !document.querySelector('.thinking'), nBefore);
ok(await page.evaluate(() => window.__numaCalls.length) === 2, 'набранный вопрос всегда отвечает ИИ');
await page.locator('[data-a="ask"]').first().click();
await page.waitForFunction((n) => document.querySelectorAll('.msg-n').length > n + 1 && !document.querySelector('.thinking'), nBefore);
ok(await page.evaluate(() => window.__numaCalls.length) === 2, 'кнопка-подсказка считается на устройстве, без ИИ');
await page.evaluate(() => { window.__numaOk = window.NZ.api.numa; window.NZ.api.numa = async () => { throw Object.assign(new Error('x'), { code: 'ai_quota' }); }; });
await page.fill('#q', 'сколько я трачу на кафе?');
await page.locator('.chat-form [type="submit"]').click();
await page.waitForSelector('text=Лимит вопросов к ИИ');
ok(true, 'лимит ИИ — понятное пояснение и расчёт приложения');
await page.evaluate(() => { window.NZ.api.numa = window.__numaOk; });

// Голос в браузере (Web Speech API подменён)
await page.evaluate(() => {
  window.SpeechRecognition = class { start() { setTimeout(() => { this.onresult && this.onresult({ results: [[{ transcript: 'как мои цели' }]] }); this.onend && this.onend(); }, 30); } };
  if (window.NummazaNative) delete window.NummazaNative.speech;
  location.hash = 'home';
});
await page.evaluate(() => { location.hash = 'numa'; });
await page.waitForSelector('[data-a="mic"]');
ok(await page.locator('[data-a="mic"]').getAttribute('aria-label') === 'Спросить голосом', 'кнопка микрофона в чате');
await page.locator('[data-a="mic"]').click();
await page.waitForFunction(() => [...document.querySelectorAll('.msg-u')].some((m) => m.textContent === 'как мои цели'));
ok(true, 'распознанная фраза отправлена Numa');

// Голос в APK: мост speech → NZ.onSpeech
await page.evaluate(() => { window.__speechLang = null; window.NummazaNative = window.NummazaNative || {}; window.NummazaNative.speech = (lang) => { window.__speechLang = lang; setTimeout(() => window.NZ.onSpeech('Подписки'), 30); }; });
await page.locator('[data-a="mic"]').click();
await page.waitForFunction(() => [...document.querySelectorAll('.msg-u')].some((m) => m.textContent === 'Подписки'));
ok(await page.evaluate(() => window.__speechLang) === 'ru-RU', 'APK: распознавание через мост, язык ru-RU');
await page.evaluate(() => { window.NummazaNative.speech = () => setTimeout(() => window.NZ.onSpeech(''), 10); });
await page.locator('[data-a="mic"]').click();
await page.waitForSelector('text=Не расслышала');
ok(true, 'пустое распознавание — подсказка, а не пустой вопрос');
await shot('20-numa-voice');

console.log('\n21. Версия 1.6: кошелёк на «Обзоре», фильтры, правка, повтор, перевод');
// Отдельное устройство с двумя счетами и той же выпиской, что в начале теста
const c16 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
await c16.addInitScript(() => { window.NZ = { _fakeToday: '2026-11-04' }; });
const p6 = await c16.newPage();
p6.on('pageerror', (e) => errors.push('1.6 pageerror: ' + e.message));
p6.on('console', (m) => { if (m.type() === 'error' || /i18n/.test(m.text())) errors.push('1.6: ' + m.text()); });
const st6 = (f, a) => p6.evaluate(f, a);
const go6 = async (r) => { await p6.goto(url + '#' + r); await p6.waitForTimeout(60); };
const day6 = async (d) => { await p6.addInitScript((x) => { window.NZ = { _fakeToday: x }; }, d); await p6.reload(); await p6.waitForSelector('.safe-v'); };
const type6 = async (v) => { for (const k of v) await p6.locator('.keypad [data-v="' + k + '"]').click(); };
await p6.goto(url);
await st6(() => { const s = NZ.app.state; s.account = { login: 'a@b.kz', name: 'Айдана' }; s.session = true; Object.assign(s.profile, { onboarded: true, lang: 'ru', income: 650000 }); NZ.app.commit(); });
for (const [name, bal] of [['Карта', '100000'], ['Наличные', '5000']]) {
  await p6.locator('.wal [data-a="accNew"]').click();
  await p6.fill('#acc-name', name); await p6.fill('#acc-bal', bal);
  await p6.locator('.sheet [type="submit"]').click();
}
ok(await p6.locator('.wal [data-a="accOpen"]').count() === 2 && (await p6.locator('.wal-sum').innerText()).replace(/\s/g, '') === '105000₸', '«+ Счёт» на обзоре добавляет счёт, сумма верная');
await go6('wallet');
ok(!(await p6.locator('#app').innerText()).includes('Курс'), 'курс валют скрыт без валютного счёта');
await go6('statements');
ok(await p6.locator('[data-a="loadDemo"]').count() === 1 && await p6.locator('details.how-more').count() === 0, 'до первой загрузки: инструкция развёрнута, пример доступен');
await p6.setInputFiles('#file', PDF);
await p6.waitForFunction(() => NZ.app.state.txs.length === 88 && !NZ.app.ui.importing, null, { timeout: 15000 });
ok(await p6.locator('details.how-more:not([open])').count() === 1, 'после загрузки инструкция свёрнута в строку');

// Фильтры и сумма найденного
await go6('ops');
const num6 = async (q) => +(await p6.locator(q).innerText()).replace(/\D/g, '');
const want = await st6(() => { const l = NZ.app.state.txs.filter((x) => !x.own); return [NZ.sum(l.filter((x) => x.amount < 0), (x) => -x.amount), NZ.sum(l.filter((x) => x.amount > 0), (x) => x.amount)].map(Math.round); });
ok(await num6('#ops-exp') === want[0] && await num6('#ops-inc') === want[1], 'сумма всех операций без переводов между своими счетами');
await p6.locator('[data-a="opsType"][data-v="exp"]').click();
await p6.selectOption('#ops-cat', 'cafe');
await p6.selectOption('#ops-per', 'prev');
const cafe = await st6(() => { const p = NZ.period(NZ.today(), 5); const q = NZ.period(NZ.addDays(p.start, -1), 5); return Math.round(NZ.sum(NZ.spendIn(NZ.app.state.txs, q.start, p.start).filter((x) => x.cat === 'cafe'), (x) => -x.amount)); });
ok(cafe > 0 && await num6('#ops-exp') === cafe && await p6.locator('#ops-inc').count() === 0, 'фильтр «расход, кафе, прошлый период»: ' + cafe);
await p6.selectOption('#ops-per', 'own');
await p6.fill('[data-k="from"]', '2026-10-10'); await p6.fill('[data-k="to"]', '2026-10-12');
const own = await st6(() => Math.round(NZ.sum(NZ.spendIn(NZ.app.state.txs, '2026-10-10', '2026-10-13').filter((x) => x.cat === 'cafe'), (x) => -x.amount)));
ok(await num6('#ops-exp') === own, 'свои даты включают обе границы: ' + own);
await p6.locator('[data-a="opsReset"]').click();
ok(await p6.locator('.cal').isVisible(), '«Сбросить» возвращает весь список и календарь');

// Правка операции из выписки
await p6.locator('#ops-list [data-a="openTx"]').first().click();
const id6 = await st6(() => NZ.app.ui.sheetData.id);
await p6.locator('[data-a="txEdit"]').click();
await p6.fill('#tx-sum', '0'); await p6.fill('#tx-name', ' '); await p6.fill('#tx-date', '2027-01-01');
await p6.locator('.sheet [type="submit"]').click();
ok(await p6.locator('.sheet .err').count() === 3, 'пустое название, нулевая сумма и будущая дата не сохраняются');
await p6.fill('#tx-sum', '1 234,50'); await p6.fill('#tx-name', 'Моя покупка'); await p6.fill('#tx-date', '2026-10-20');
await p6.selectOption('#tx-acc', { label: 'Карта' });
await p6.locator('.sheet [type="submit"]').click();
const ed = await st6((id) => { const x = NZ.app.state.txs.find((y) => y.id === id); return [Math.abs(x.amount), x.merchant, x.date, !!x.acc, !!x.orig].join('|'); }, id6);
ok(ed === '1234.5|Моя покупка|2026-10-20|true|true', 'сумма, название, дата и счёт изменены: ' + ed);
await p6.locator('.toast-in button').click();
ok(await st6((id) => !NZ.app.state.txs.find((y) => y.id === id).orig, id6), 'правку можно отменить из тоста');
await st6((id) => { NZ.app.openSheet('txEdit', { id }); }, id6);
await p6.fill('#tx-sum', '777'); await p6.fill('#tx-date', '2026-10-20'); await p6.locator('.sheet [type="submit"]').click();
await go6('statements');
await p6.setInputFiles('#file', PDF);
await p6.waitForSelector('text=Уже были загружены', { timeout: 15000 });
ok(await st6(() => NZ.app.state.txs.length) === 88, 'исправленная операция не задвоилась при повторной загрузке');

// Каждый месяц
await go6('home');
await p6.locator('.fab').click();
await type6(['9', '000']);
await p6.locator('[data-a="addCat"][data-v="home"]').click();
await p6.fill('#add-where', 'Гараж');
await p6.locator('[data-a="addRep"]').click();
ok((await p6.locator('#rep-next').innerText()).includes('4 декабря'), 'видна дата следующей записи');
await p6.locator('[data-a="addSave"]').click();
const reps = () => st6(() => NZ.app.state.txs.filter((x) => x.merchant === 'Гараж').map((x) => x.date).join(','));
ok(await reps() === '2026-11-04' && await st6(() => NZ.app.state.repeats.length) === 1, 'ежемесячный расход: первая запись и один повтор');
await p6.reload(); await p6.waitForSelector('.safe-v');
ok(await reps() === '2026-11-04', 'перезапуск не создаёт дубль');
await day6('2026-12-04');
ok(await reps() === '2026-11-04,2026-12-04', 'через месяц появилась ровно одна запись');
await p6.locator('.home-grid [data-a="openTx"]').filter({ hasText: 'Гараж' }).first().click();
await p6.locator('[data-a="delTx"]').click();
await p6.reload(); await p6.waitForSelector('.safe-v');
ok(await reps() === '2026-11-04', 'удалённая запись месяца не возвращается');
await day6('2027-01-01');
await p6.locator('[data-a="repOpen"]').filter({ hasText: 'Гараж' }).click();
await p6.locator('[data-a="repStop"]').click();
ok(await st6(() => NZ.app.state.repeats.length) === 0 && await reps() === '2026-11-04' && await p6.locator('[data-a="repOpen"]').count() === 0, 'повтор останавливается из «Ближайших списаний», прошлая запись осталась');
await day6('2026-11-04');

// Перевод между своими счетами
const money6 = () => st6(() => { const s = NZ.app.state; const st = NZ.safeToday(s, NZ.today()); return { bal: s.accounts.map((a) => NZ.accBalance(s, a)), same: JSON.stringify([st.value, st.spentToday, st.spentBefore, NZ.breakdown(s, '2026-01-01', '2026-12-31').total, NZ.netWorth(s).assets]) }; });
const m0 = await money6();
await p6.locator('.fab').click();
await p6.locator('[data-a="addType"][data-v="transfer"]').click();
await type6(['2', '000']);
await p6.locator('[data-a="addSave"]').click();
const m1 = await money6();
ok(m1.bal[0] === m0.bal[0] - 2000 && m1.bal[1] === m0.bal[1] + 2000 && m1.same === m0.same, 'перевод меняет только остатки: ' + m1.bal.join(' и '));
await go6('ops');
ok(await p6.locator('#ops-list li').filter({ hasText: 'Карта → Наличные' }).count() === 1, 'перевод виден в списке');
await p6.locator('[data-a="opsType"][data-v="exp"]').click();
ok(await p6.locator('#ops-list li').filter({ hasText: 'Карта → Наличные' }).count() === 0, 'перевод не считается расходом');

// Большой список и данные версии 1.5
const n15 = await st6(() => {
  const s = JSON.parse(JSON.stringify(NZ.app.state));
  delete s.cats; delete s.repeats; delete s.profile.lastAcc;
  for (let i = 0; i < 3000; i++) s.txs.push({ id: 'old' + i, date: NZ.addDays('2026-11-04', -(i % 300)), amount: -100 - i, raw: 'OLD ' + i, op: 'manual', cat: 'groceries', own: false, merchant: 'OLD ' + i, confidence: 1, source: 'manual' });
  localStorage.setItem('nummaza.v1', JSON.stringify(s));
  return s.txs.length;
});
await p6.reload(); await go6('ops');
ok(await st6((n) => { const s = NZ.app.state; return s.txs.length === n && s.accounts.length === 2 && s.imports.length === 1 && Array.isArray(s.repeats) && Array.isArray(s.cats); }, n15), 'данные 1.5 без cats и repeats открываются без потерь');
ok(await p6.locator('#ops-list [data-a="openTx"]').count() === 100, 'большой список показан порцией по 100');
await p6.locator('[data-a="opsMore"]').click();
ok(await p6.locator('#ops-list [data-a="openTx"]').count() === 200, '«Показать ещё» добавляет следующую сотню');
// Своя ежемесячная запись без названия: смена категории не задевает ручные траты
const setc = await st6(() => {
  const S = NZ.app.state; const d = NZ.today();
  S.repeats.push({ id: 'rq', amount: -900, merchant: 'Продукты', cat: 'groceries', day: 4, start: d, skip: [] });
  const base = { date: d, amount: -900, raw: 'Продукты', merchant: 'Продукты', op: 'manual', cat: 'groceries', own: false, confidence: 1 };
  S.txs.push({ ...base, id: 'rep_rq_x', source: 'repeat', rep: 'rq' }, { ...base, id: 'mq', source: 'manual' });
  NZ.app.openSheet('tx', { id: 'rep_rq_x' });
  NZ.app.A.setCat({ dataset: { v: 'home' } });
  const T = NZ.app.state;
  return [T.txs.find((x) => x.id === 'rep_rq_x').cat, T.txs.find((x) => x.id === 'mq').cat, T.repeats.find((x) => x.id === 'rq').cat, Object.keys(T.rules).length];
});
ok(setc[0] === 'home' && setc[1] === 'groceries' && setc[2] === 'home', 'категория ежемесячной записи не меняет чужие операции: ' + setc.join(', '));
// Выход, пока на экране ещё висит «Отменить»
ok(await p6.locator('.toast-in button').count() === 1, 'перед выходом «Отменить» на экране');
await st6(() => NZ.app.A.logout());
ok(await p6.locator('.toast-in').count() === 0 && await st6(() => NZ.app.state.session === false), 'после выхода «Отменить» пропадает и не открывает аккаунт');
errors.push(...(await st6(() => NZ.missing)).map((k) => 'нет строки ' + k));
await c16.close();

const missing = await page.evaluate(() => window.NZ.missing);
ok(missing.length === 0, 'нет непереведённых строк' + (missing.length ? ': ' + missing.join(', ') : ''));
ok(errors.length === 0, 'нет ошибок в консоли' + (errors.length ? ':\n    ' + errors.join('\n    ') : ''));
await browser.close();
console.log('\nИтого: ' + passed + ' прошло, ' + failed + ' упало');
process.exit(failed ? 1 : 0);
