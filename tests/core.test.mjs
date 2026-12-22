// Тесты слоя данных NUMMAZA 1.6 без браузера: свои категории, повторы, переводы, правка, цели, синхронизация.
// Запуск: node tests/core.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

const JS = new URL('../app/js/', import.meta.url).pathname;
const FILES = ['icons', 'core', 'i18n', 'i18n-more', 'i18n-16', 'money', 'parser', 'numa', 'sync'];
const TODAY = '2026-11-15';

// Отдельное «устройство» со своим хранилищем
function device(today = TODAY, stored) {
  const store = new Map(stored ? [['nummaza.v1', JSON.stringify(stored)]] : []);
  const win = {
    NZ: { _fakeToday: today }, navigator: { onLine: true, userAgent: '' }, console,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    document: { activeElement: null, addEventListener() {} }, addEventListener() {}, setInterval() {}, setTimeout: () => 0, clearTimeout() {}, TextEncoder
  };
  win.window = win;
  vm.createContext(win);
  FILES.forEach((f) => vm.runInContext(fs.readFileSync(path.join(JS, f + '.js'), 'utf8'), win, { filename: f + '.js' }));
  win.NZ.lang = 'ru';
  return win.NZ;
}
const plain = (v) => JSON.parse(JSON.stringify(v)); // объекты из vm имеют другой прототип
const same = (a, b, m) => assert.deepEqual(plain(a), plain(b), m);

function state(NZ, extra) {
  const s = NZ.defaultState();
  s.account = { name: 'Тест', login: 'a' }; s.session = true;
  Object.assign(s.profile, { income: 600000, payday: 5, onboarded: true });
  return Object.assign(s, extra);
}
let n = 0;
const tx = (date, amount, merchant, cat, more) => Object.assign({ id: 't' + ++n, date, amount, raw: merchant, merchant, op: 'buy', cat, own: false, confidence: 1, source: 'statement' }, more);
const RENT = { id: 'r1', amount: -150000, merchant: 'Аренда машины', cat: 'c_car', acc: 'a1', day: 20, start: '2026-11-15', skip: [] };
const CAR = { id: 'c_car', kind: 'exp', name: 'Аренда машины', icon: 'car', color: '#3D6FE0', words: ['Anytime'] };
const GIG = { id: 'c_gig', kind: 'inc', name: 'Подработка', icon: 'coins', color: '#2E9E5B', words: ['Yandex Pro'] };

test('встроенные категории: у всех есть цвет и существующая иконка', () => {
  const NZ = device();
  Object.keys(NZ.CATS).forEach((k) => { assert.match(NZ.CATS[k].color, /^#[0-9A-F]{6}$/); assert.ok(NZ.ICONS[NZ.CATS[k].icon], k); });
  assert.equal(NZ.CATS.groceries.color, '#3D6FE0');
});

test('свои категории: списки обновляются на месте, неизвестная → «Другое»', () => {
  const NZ = device();
  const ref = NZ.EXP_CATS;
  const s = state(NZ, { cats: [CAR, GIG] });
  NZ.save(s);
  assert.equal(NZ.EXP_CATS, ref);
  assert.ok(ref.includes('c_car') && NZ.MANUAL_EXP.includes('c_car') && !ref.includes('c_gig'));
  assert.ok(NZ.INC_CATS.includes('c_gig') && NZ.MANUAL_INC.includes('c_gig'));
  assert.equal(NZ.catName('c_car'), 'Аренда машины');
  assert.equal(NZ.cat('c_car').custom, true);
  assert.equal(NZ.userCats().length, 2);
  assert.equal(NZ.cat('c_нет').id, 'other');
  assert.equal(NZ.cat('c_нет', 'inc').id, 'other_in');
  assert.equal(NZ.cat('constructor').id, 'other');
  assert.equal(NZ.catName('c_нет'), 'Другое');
  NZ.useCats([]);
  assert.ok(!ref.includes('c_car'));
  assert.equal(NZ.load().cats.length, 2); // load снова подключает
  assert.ok(ref.includes('c_car'));
  NZ.wipe();
  assert.equal(NZ.userCats().length, 0);
});

test('свои категории: испорченные цвет, иконка и id не попадают в разметку', () => {
  const NZ = device();
  NZ.useCats([{ id: 'c_x', kind: 'exp', name: 'X', color: 'red;background:url(x)', icon: 'constructor' }, { id: 'c_"><b', kind: 'exp', name: 'Y' }, null]);
  assert.equal(NZ.cat('c_x').color, NZ.CATS.other.color);
  assert.equal(NZ.cat('c_x').icon, 'dots');
  assert.equal(NZ.EXP_CATS.filter((c) => c.startsWith('c_')).length, 1);
});

test('catMatch: регистр, вид, короткие слова только целиком, длинное слово важнее', () => {
  const NZ = device();
  NZ.useCats([CAR, GIG, { id: 'c_go', kind: 'exp', name: 'Go', words: ['go'] }, { id: 'c_any', kind: 'exp', name: 'Any', words: ['anytime drive'] }]);
  assert.equal(NZ.catMatch('ТОО ANYTIME*KZ', 'exp'), 'c_car');
  assert.equal(NZ.catMatch('Anytime Drive ALA', 'exp'), 'c_any');
  assert.equal(NZ.catMatch('ANYTIME', 'inc'), null);
  assert.equal(NZ.catMatch('MANGO ALMATY', 'exp'), null);
  assert.equal(NZ.catMatch('YANDEX.GO', 'exp'), 'c_go');
  assert.equal(NZ.catMatch('', 'exp'), null);
});

test('catCandidates и removeCat', () => {
  const NZ = device();
  const s = state(NZ, { cats: [CAR, GIG], envelopes: { c_car: 160000, cafe: 1 }, rules: { anytime: 'c_car', wolt: 'cafe' }, repeats: [Object.assign({}, RENT)] });
  s.txs = [tx('2026-11-06', -5000, 'ANYTIME KZ', 'transport'), tx('2026-11-07', -5000, 'Anytime', 'c_car'), tx('2026-11-07', 5000, 'Anytime возврат', 'refund'), tx('2026-11-08', -100, 'Magnum', 'groceries'), tx('2026-11-08', 9000, 'Yandex Pro', 'c_gig')];
  NZ.useCats(s.cats);
  same(NZ.catCandidates(s, CAR).map((x) => x.id), [s.txs[0].id]);
  same(NZ.catCandidates(s, 'c_car').map((x) => x.id), [s.txs[0].id]);
  NZ.removeCat(s, 'c_car'); NZ.removeCat(s, 'c_gig'); NZ.removeCat(s, 'groceries');
  assert.equal(s.txs[1].cat, 'other'); assert.equal(s.txs[4].cat, 'other_in'); assert.equal(s.txs[3].cat, 'groceries');
  assert.equal(s.repeats[0].cat, 'other');
  same(s.envelopes, { cafe: 1 }); same(s.rules, { wolt: 'cafe' }); same(s.cats, []);
  assert.ok(!NZ.EXP_CATS.includes('c_car'));
});

test('траты неизвестной категории складываются с «Другим», а не отдельной строкой', () => {
  const NZ = device();
  const s = state(NZ, { txs: [tx(TODAY, -100, 'A', 'c_gone'), tx(TODAY, -200, 'B', 'other')], envelopes: { c_gone: 5, other: 1000 } });
  same(NZ.breakdown(s, TODAY, TODAY).segs, [{ cat: 'other', sum: 300 }]);
  same(NZ.envelopes(s, TODAY).map((e) => [e.cat, e.spent]), [['other', 300]]);
});

test('правка операции: orig ставится один раз', () => {
  const NZ = device();
  const x = tx('2026-11-01', -2650, 'MAGNUM ALMATY', 'groceries');
  NZ.editTx(x, { acc: 'a1' });
  assert.equal(x.orig, undefined); assert.equal(x.acc, 'a1');
  NZ.editTx(x, { date: '2026-11-02', amount: -3000, merchant: ' Магнум ' });
  NZ.editTx(x, { amount: -3500, acc: '' });
  same(x.orig, { date: '2026-11-01', amount: -2650, raw: 'MAGNUM ALMATY' });
  assert.equal(x.date + x.amount + x.merchant, '2026-11-02-3500Магнум');
  assert.equal(x.raw, 'MAGNUM ALMATY'); assert.ok(!('acc' in x));
});

test('перевод между своими счетами: меняются только остатки', () => {
  const NZ = device();
  const s = state(NZ, { accounts: [{ id: 'a1', name: 'Карта', cur: 'KZT', balance: 100000, since: '2026-11-01' }, { id: 'a2', name: 'Наличные', cur: 'KZT', balance: 5000, since: '2026-11-01' }, { id: 'u', name: 'USD', cur: 'USD', balance: 10 }] });
  const before = NZ.safeToday(s, TODAY); const worth = NZ.netWorth(s).assets;
  s.txs.push({ id: 'p', date: TODAY, amount: -20000, merchant: 'Карта → Наличные', raw: 'x', cat: 'transfers', own: true, transfer: true, acc: 'a1', accTo: 'a2', source: 'manual', confidence: 1 });
  assert.equal(NZ.accBalance(s, s.accounts[0]), 80000);
  assert.equal(NZ.accBalance(s, s.accounts[1]), 25000);
  assert.equal(NZ.accBalance(s, s.accounts[2]), 10);
  assert.equal(NZ.netWorth(s).assets, worth);
  assert.equal(NZ.safeToday(s, TODAY).value, before.value);
  assert.equal(NZ.breakdown(s, TODAY, TODAY).total, 0);
  assert.equal(NZ.monthStats(s, '2026-11').total, 0);
  assert.ok(NZ.exportCsv(s).includes('Карта → Наличные'));
  NZ.detachAcc(s, 'a2');
  assert.equal(NZ.accBalance(s, s.accounts[0]), 80000);
  assert.ok(!('accTo' in s.txs[0]));
});

test('повтор: запись в свой день один раз, 31-е → последний день месяца, пропущенные месяцы догоняются', () => {
  const NZ = device();
  const s = state(NZ, { repeats: [Object.assign({}, RENT, { day: 31, start: '2026-01-31' })] });
  assert.equal(NZ.applyRepeats(s, '2026-04-29'), 3);
  same(s.txs.map((x) => x.date), ['2026-01-31', '2026-02-28', '2026-03-31']);
  assert.equal(NZ.applyRepeats(s, '2026-04-29'), 0);
  NZ.applyRepeats(s, '2026-04-30');
  same(s.txs[3], { id: 'rep_r1_2026-04', date: '2026-04-30', amount: -150000, raw: 'Аренда машины', op: 'manual', cat: 'c_car', own: false, merchant: 'Аренда машины', confidence: 1, source: 'repeat', rep: 'r1', acc: 'a1' });
});

test('повтор: до даты начала ничего не создаётся; запись формы с тем же id не задваивается', () => {
  const NZ = device();
  const s = state(NZ, { repeats: [Object.assign({}, RENT, { day: 10 })] });
  assert.equal(NZ.applyRepeats(s, TODAY), 0);
  s.repeats[0].day = 15;
  s.txs = [tx(TODAY, -150000, 'Аренда машины', 'c_car', { id: 'rep_r1_2026-11', source: 'repeat', rep: 'r1' })];
  assert.equal(NZ.applyRepeats(s, TODAY), 0);
  same(NZ.repeatDuesIn(s, TODAY, '2026-12-05'), []);
});

test('повтор дохода создаётся, но не попадает в списания', () => {
  const NZ = device();
  const s = state(NZ, { repeats: [{ id: 'g', amount: 40000, merchant: 'Подработка', cat: 'side', day: 20, start: '2026-11-01' }] });
  same(NZ.upcoming(s, TODAY), []);
  NZ.applyRepeats(s, '2026-11-20');
  assert.equal(s.txs[0].amount, 40000);
});

test('повтор: операция из банка ±3 дня заменяет запись, далёкая или другая — нет', () => {
  const NZ = device();
  const make = (t) => state(NZ, { repeats: [Object.assign({}, RENT)], txs: [t] });
  let s = make(tx('2026-11-18', -150000, 'ANYTIME', 'c_car'));
  assert.equal(NZ.applyRepeats(s, '2026-11-20'), 1);
  assert.equal(s.txs.length, 1); same(s.repeats[0].skip, ['2026-11']); assert.equal(s.txs[0].acc, 'a1');
  s = make(tx('2026-11-22', -150000, 'Аренда машины', 'other', { source: 'push' })); // тот же магазин
  NZ.applyRepeats(s, '2026-11-22'); assert.equal(s.txs.length, 1); assert.equal(s.txs[0].cat, 'c_car');
  for (const t of [tx('2026-11-16', -150000, 'ANYTIME', 'c_car'), tx('2026-11-20', -149000, 'ANYTIME', 'c_car'), tx('2026-11-20', -150000, 'Sulpak', 'shopping'), tx('2026-11-20', -150000, 'X', 'c_car', { source: 'manual' })]) {
    s = make(t); NZ.applyRepeats(s, '2026-11-22'); assert.equal(s.txs.length, 2, t.merchant + t.date);
  }
});

test('повтор: выписка пришла после записи — остаётся строка выписки; удалили выписку — месяц снова открыт', () => {
  const NZ = device();
  const s = state(NZ, { repeats: [Object.assign({}, RENT)] });
  NZ.applyRepeats(s, '2026-11-20');
  s.txs.push(tx('2026-11-21', -150000, 'ANYTIME', 'c_car', { importId: 'i1' })); s.imports = [{ id: 'i1' }];
  assert.ok(NZ.applyRepeats(s, '2026-11-22') > 0);
  same(s.txs.map((x) => x.source), ['statement']);
  assert.equal(NZ.applyRepeats(s, '2026-11-22'), 0);
  NZ.removeImport(s, 'i1');
  same([s.txs.length, s.imports.length, s.repeats[0].skip.length], [0, 0, 0]);
  NZ.applyRepeats(s, '2026-11-22');
  same(s.txs.map((x) => x.id), ['rep_r1_2026-11']);
});

test('два одинаковых повтора и одна операция банка: закрыт только один', () => {
  const NZ = device();
  const s = state(NZ, { repeats: [Object.assign({}, RENT), Object.assign({}, RENT, { id: 'r2' })], txs: [tx('2026-11-20', -150000, 'ANYTIME', 'c_car')] });
  NZ.applyRepeats(s, '2026-11-21');
  assert.equal(s.txs.length, 2);
  assert.equal(NZ.applyRepeats(s, '2026-11-21'), 0);
});

test('удалённая запись повтора не возвращается', () => {
  const NZ = device();
  const s = state(NZ, { repeats: [Object.assign({}, RENT)] });
  NZ.applyRepeats(s, '2026-11-20');
  NZ.removeTx(s, 'rep_r1_2026-11');
  same(s.repeats[0].skip, ['2026-11']);
  assert.equal(NZ.applyRepeats(s, '2026-11-25'), 0);
  assert.equal(s.txs.length, 0);
  NZ.applyRepeats(s, '2026-12-20');
  same(s.txs.map((x) => x.id), ['rep_r1_2026-12']); // следующий месяц — как обычно
});

test('списания: повтор с будущим днём периода входит один раз и уменьшает «Сегодня можно»', () => {
  const NZ = device();
  const s = state(NZ);
  const was = NZ.safeToday(s, TODAY);
  s.repeats = [Object.assign({}, RENT)];
  const now = NZ.safeToday(s, TODAY);
  same(now.upcomingList, [{ merchant: 'Аренда машины', cat: 'c_car', amount: 150000, date: '2026-11-20', rep: 'r1' }]);
  assert.equal(was.pool - now.pool, 150000);
  // В свой день запись создана: сумма перешла из списаний в траты, остаток тот же
  NZ.applyRepeats(s, '2026-11-20');
  const day = NZ.safeToday(s, '2026-11-20');
  same([day.upcoming, day.spentToday, day.leftTotal], [0, 150000, now.leftTotal]);
  // День в следующем календарном месяце, но в этом периоде (до 5 декабря)
  s.repeats = [Object.assign({}, RENT, { id: 'r3', day: 3 })];
  same(NZ.upcoming(s, TODAY).map((u) => u.date), ['2026-12-03']);
  s.repeats[0].day = 5;
  same(NZ.upcoming(s, TODAY), []);
});

test('списания: повтор + найденный регулярный платёж + рассрочка не считаются дважды', () => {
  const NZ = device();
  const hist = ['2026-09-20', '2026-10-20'].flatMap((d) => [tx(d, -5990, 'Beeline', 'home'), tx(d, -38000, 'ИП Иванов', 'home'), tx(d, -2990, 'NETFLIX', 'subs')]);
  const rep = (id, amount, merchant, cat, day = 20) => ({ id, amount, merchant, cat, day, start: '2026-11-01' });
  const s = state(NZ, { txs: hist, loans: [{ id: 'l', name: 'Sulpak', kind: 'inst', monthly: 23250, left: 5, next: '2026-11-19' }] });
  const base = NZ.sum(NZ.upcoming(s, TODAY), (u) => u.amount);
  assert.equal(base, 5990 + 38000 + 2990 + 23250);
  s.repeats = [rep('a', -5990, 'Beeline', 'home'), rep('b', -38000, 'Аренда', 'home'), rep('c', -23250, 'Рассрочка Sulpak', 'installments')];
  assert.equal(NZ.sum(NZ.upcoming(s, TODAY), (u) => u.amount), base);
  // Другая подписка с той же ценой, но в другой день — это отдельный платёж
  s.repeats = [rep('d', -2990, 'Spotify', 'subs', 27)];
  assert.equal(NZ.sum(NZ.upcoming(s, TODAY), (u) => u.amount), base + 2990);
  // Уже оплачено в этом месяце раньше срока — в списаниях нет ни повтора, ни регулярного платежа
  s.repeats = [rep('b', -38000, 'Аренда', 'home')];
  s.txs = s.txs.concat(tx('2026-11-17', -38000, 'ИП Иванов', 'home'));
  assert.equal(NZ.upcoming(s, '2026-11-18').filter((u) => u.cat === 'home' && u.amount === 38000).length, 0);
});

test('записи удалённого повтора не превращаются в регулярный платёж', () => {
  const NZ = device();
  const s = state(NZ, { repeats: [{ id: 'z', amount: -38000, merchant: 'Аренда', cat: 'home', day: 20, start: '2026-09-01' }] });
  NZ.applyRepeats(s, TODAY);
  assert.equal(s.txs.length, 2);
  assert.equal(NZ.upcoming(s, TODAY).length, 1);
  s.repeats = [];
  assert.equal(NZ.upcoming(s, TODAY).length, 0);
});

test('напоминания: повтор на 31 день вперёд, без дублей', () => {
  const NZ = device();
  const s = state(NZ, { repeats: [Object.assign({}, RENT), Object.assign({}, RENT, { id: 'r9', merchant: 'Гараж', day: 14, amount: -9000 })] });
  const pay = NZ.reminderPlan(s, NZ.parseISO(TODAY).getTime()).filter((x) => x.id.startsWith('pay:'));
  same(pay.map((x) => x.id), ['pay:2026-11-20:Аренда машины', 'pay:2026-12-14:Гараж']);
});

test('экспорт: имя своей категории и источник повтора', () => {
  const NZ = device();
  const s = state(NZ, { cats: [CAR], repeats: [Object.assign({}, RENT)] });
  NZ.useCats(s.cats); NZ.applyRepeats(s, '2026-11-20');
  const csv = NZ.exportCsv(s);
  assert.ok(csv.includes('Аренда машины') && csv.includes('Каждый месяц') && !csv.includes('c_car'));
});

test('цели: плановая сумма и отклонение', () => {
  const NZ = device();
  const g = { saved: 60000, target: 110000, startSaved: 10000, createdAt: '2026-11-05', deadline: '2026-11-25' };
  const st = NZ.goalStatus(g, TODAY);
  same([st.planned, st.diffSum, st.status], [60000, 0, 'on']);
  same([NZ.goalStatus({ ...g, saved: 86000 }, TODAY).diffSum, NZ.goalStatus({ ...g, saved: 20000 }, TODAY).diffSum], [26000, -40000]);
  const done = NZ.goalStatus({ ...g, saved: 110000 }, TODAY);
  same([done.status, done.diffSum], ['done', 50000]);
});

test('Numa видит свою категорию по имени и словам', () => {
  const NZ = device();
  const s = state(NZ, { cats: [CAR], txs: [tx(TODAY, -7000, 'ANYTIME', 'c_car')] });
  NZ.useCats(s.cats);
  assert.ok(NZ.numaAnswer(s, 'Сколько на аренда машины?', TODAY).lead.includes('Аренда машины'));
  assert.ok(NZ.numaAnswer(s, 'сколько ушло на Anytime', TODAY).lead.includes('Аренда машины'));
  const ctx = NZ.numaContext(s, TODAY);
  assert.equal(ctx.byCategory['Аренда машины'], 7000);
  assert.ok(!JSON.stringify(ctx).includes('c_car'));
});

test('тексты: анализа нет, donut.rest есть на трёх языках', () => {
  const NZ = device();
  assert.equal(NZ.analysis, undefined);
  for (const l of ['ru', 'kk', 'en']) { assert.equal(NZ.I18N[l].an, undefined); assert.ok(NZ.I18N[l].donut.rest(3).includes('3')); assert.ok(NZ.I18N[l].exp.src.repeat && NZ.I18N[l].exp.src.push); }
});

test('данные 1.5 открываются без потерь', () => {
  const old = { v: 1, account: { name: 'А', login: 'a' }, session: true, profile: { lang: 'kk', income: 5, payday: 10, onboarded: true }, txs: [tx('2026-11-01', -100, 'Magnum', 'groceries')], imports: [], envelopes: { cafe: 10 }, goals: [{ id: 'g', name: 'Ц', target: 10, saved: 5, deadline: '2027-01-01' }], rules: { x: 'cafe' }, loans: [], accounts: [{ id: 'a', name: 'К', balance: 7, cur: 'KZT' }], sync: null };
  const NZ = device(TODAY, old);
  const s = NZ.load();
  same([s.cats, s.repeats], [[], []]);
  Object.keys(old).filter((k) => k !== 'profile').forEach((k) => same(s[k], old[k], k));
  assert.equal(s.profile.lang, 'kk');
  assert.equal(NZ.applyRepeats(s, TODAY), 0);
  NZ.upcoming(s, TODAY); NZ.exportCsv(s); NZ.netWorth(s); NZ.goalStatus(s.goals[0], TODAY); NZ.reminderPlan(s);
  assert.ok(NZ.save(s));
  same(NZ.load().txs, old.txs);
});

/* ---------- Синхронизация: сервер в памяти по правилам server/routes/sync.js ---------- */
// PostgreSQL (jsonb) возвращает поля записи в другом порядке
const jsonb = (v) => (Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort((x, y) => x.length - y.length || (x < y ? -1 : 1)).map((k) => [k, jsonb(v[k])])) : v);
function server() {
  const recs = new Map(); let seq = 0;
  return { recs, sync({ cursor, changes }) {
    plain(changes).forEach((c) => {
      const k = c.kind + ':' + c.id; const r = recs.get(k);
      if (!r || r.updatedAt < c.updatedAt) recs.set(k, { ...c, data: c.deleted ? null : c.data, seq: ++seq });
    });
    const out = [...recs.values()].filter((r) => r.seq > cursor).sort((a, b) => a.seq - b.seq);
    return Promise.resolve({ cursor: out.length ? out[out.length - 1].seq : cursor, more: false, changes: jsonb(plain(out)) });
  } };
}
function client(srv, extra) {
  const NZ = device('2026-11-20');
  const s = state(NZ, Object.assign({ sync: { cursor: 0, outbox: [], clock: 0 } }, extra));
  s.account.server = true;
  NZ.api = { enabled: () => true, hasSession: () => true, sync: (b) => srv.sync(b) };
  NZ.app = { state: s, render() {}, ui: {} };
  NZ.syncResetBase(s);
  return { NZ, get s() { return NZ.app.state; }, sync: () => NZ.sync.run(), repeats() { if (NZ.applyRepeats(s, NZ.today())) NZ.save(s); } };
}
async function pair() {
  const srv = server();
  const a = client(srv); const b = client(srv);
  a.s.cats = [plain(CAR)]; a.s.repeats = [plain(RENT)]; a.NZ._fakeToday = '2026-11-15'; b.NZ._fakeToday = '2026-11-15';
  a.NZ.save(a.s); await a.sync(); await b.sync();
  a.NZ._fakeToday = b.NZ._fakeToday = '2026-11-20';
  return { srv, a, b };
}
const settle = async (a, b) => { for (let i = 0; i < 3; i++) { await a.sync(); await b.sync(); } };

test('sync: свои категории и повторы приходят на второе устройство, удаление тоже', async () => {
  const { a, b } = await pair();
  same(b.s.cats, [CAR]); same(b.s.repeats, [RENT]);
  assert.equal(b.NZ.catName('c_car'), 'Аренда машины');
  a.NZ.removeCat(a.s, 'c_car'); a.NZ.save(a.s);
  await settle(a, b);
  same(b.s.cats, []); assert.ok(!b.NZ.EXP_CATS.includes('c_car')); assert.equal(b.s.repeats[0].cat, 'other');
});

test('sync: два устройства офлайн создают одну запись', async () => {
  const { srv, a, b } = await pair();
  a.repeats(); b.repeats();
  same(a.s.txs, b.s.txs);
  await settle(a, b);
  same([a.s.txs.length, b.s.txs.length, [...srv.recs.keys()].filter((k) => k.startsWith('tx:')).length], [1, 1, 1]);
});

test('sync: удалённая на одном устройстве запись не возвращается со второго, даже если skip потерялся', async () => {
  for (const loseSkip of [false, true]) {
    const { a, b } = await pair();
    a.repeats(); await a.sync();
    a.NZ.removeTx(a.s, 'rep_r1_2026-11');
    if (loseSkip) a.s.repeats[0].skip = [];
    a.NZ.save(a.s); if (loseSkip) a.s.repeats[0].skip = ['2026-11'];
    b.repeats(); // офлайн, про удаление ещё не знает
    assert.equal(b.s.txs.length, 1);
    await settle(a, b);
    same([a.s.txs.length, b.s.txs.length], [0, 0]);
    same(b.s.repeats[0].skip, ['2026-11']);
    a.repeats(); b.repeats(); await settle(a, b);
    same([a.s.txs.length, b.s.txs.length], [0, 0]);
  }
});

test('sync: автозапись второго устройства не затирает правку первого', async () => {
  const { a, b } = await pair();
  a.repeats(); a.NZ.editTx(a.s.txs[0], { amount: -140000 }); a.NZ.save(a.s); await a.sync();
  b.repeats();
  await settle(a, b);
  same([a.s.txs[0].amount, b.s.txs[0].amount, b.s.txs.length], [-140000, -140000, 1]);
});

test('sync: отмена удаления возвращает запись на обоих устройствах', async () => {
  const { a, b } = await pair();
  a.repeats(); await settle(a, b);
  const snap = JSON.stringify(a.s);
  a.NZ.removeTx(a.s, 'rep_r1_2026-11'); a.NZ.save(a.s); await settle(a, b);
  assert.equal(b.s.txs.length, 0);
  const cur = a.s.sync; const back = JSON.parse(snap); back.sync = cur; // «Отменить»
  a.NZ.app.state = back; a.NZ.save(back);
  await settle(a, b);
  same([a.s.txs.length, b.s.txs.length], [1, 1]);
});

/* ---------- Ошибки, найденные при проверке перед выпуском 1.6 ---------- */
test('sync: после обновления с 1.5 пропущенные категории и повторы приходят, очередь цела', async () => {
  const { srv, a } = await pair();
  const c = client(srv);
  c.s.sync.cursor = Math.max(...[...srv.recs.values()].map((r) => r.seq)); // 1.5 сдвинула курсор, а категории пропустила
  c.s.txs.push(tx('2026-11-10', -500, 'Своя', 'cafe', { source: 'manual' })); c.NZ.save(c.s);
  await c.sync(); await a.sync();
  same(c.s.cats, [CAR]); same(c.s.repeats, [RENT]);
  assert.ok(a.s.txs.some((x) => x.merchant === 'Своя'));
  assert.equal(c.s.sync.v, 16);
});

test('отмена не трогает операции, пришедшие с другого устройства', async () => {
  const { a, b } = await pair();
  const before = JSON.stringify(a.s);
  a.s.txs.push(tx('2026-11-18', -100, 'На A', 'cafe', { id: 'a1' })); a.s.envelopes.cafe = 5000; a.NZ.save(a.s);
  const after = JSON.stringify(a.s);
  b.s.txs.push(tx('2026-11-17', -200, 'На B', 'cafe', { id: 'b1' })); b.s.envelopes.fun = 7000; b.NZ.save(b.s);
  await settle(a, b);
  a.NZ.app.state = a.NZ.undoState(JSON.parse(before), JSON.parse(after), a.s); a.NZ.save(a.s);
  await settle(a, b);
  [a, b].forEach((d) => { same(d.s.txs.map((x) => x.id).filter((i) => !i.startsWith('rep_')), ['b1']); assert.equal(d.s.envelopes.cafe, undefined); assert.equal(d.s.envelopes.fun, 7000); });
});

test('отмена удаления и правки без обмена возвращает ровно прежнее состояние', () => {
  const NZ = device();
  const s = state(NZ, { txs: [tx('2026-11-01', -1, 'А', 'cafe'), tx('2026-11-01', -2, 'Б', 'cafe'), tx('2026-11-02', -3, 'В', 'cafe')], goals: [{ id: 'g1', saved: 1 }, { id: 'g2', saved: 2 }] });
  const before = plain(s); const next = plain(s);
  next.txs.splice(1, 1); next.goals = [{ id: 'g2', saved: 9 }]; next.profile.income = 1;
  same(NZ.undoState(before, plain(next), next), before);
});

test('sync: удалили выписку — заменённая ею ежемесячная запись вернулась на всех устройствах', async () => {
  const { srv, a, b } = await pair();
  a.repeats(); await settle(a, b);
  const bank = tx('2026-11-20', -150000, 'Аренда машины', 'c_car', { id: 'bank1', importId: 'i1' });
  const m = a.NZ.mergeTxs(a.s.txs, [bank], a.s.repeats);
  a.s.txs = m.kept.concat(m.added); a.s.imports = [{ id: 'i1', name: 'x', count: 1 }]; a.NZ.save(a.s); await settle(a, b);
  same(b.s.txs.map((x) => x.id), ['bank1']);
  a.NZ.removeImport(a.s, 'i1'); a.NZ.save(a.s); await settle(a, b);
  const c = client(srv); await c.sync(); await settle(a, b); await c.sync();
  [a, b, c].forEach((d) => same(d.s.txs.map((x) => x.id), ['rep_r1_2026-11']));
});

test('две ежемесячные траты с одной суммой: банк заменяет ту, что совпала по магазину', () => {
  const NZ = device();
  const rep = (id, merchant) => ({ id, amount: -5000, merchant, cat: 'home', day: 9, start: '2026-11-01', skip: [] });
  const bank = () => tx('2026-11-09', -5000, 'Вода', 'home', { id: 'w' });
  const s = state(NZ, { repeats: [rep('net', 'Интернет'), rep('wat', 'Вода')] });
  NZ.applyRepeats(s, TODAY);
  same(NZ.mergeTxs(s.txs, [bank()], s.repeats).kept.map((x) => x.merchant), ['Интернет']);
  const s2 = state(NZ, { repeats: [rep('net', 'Интернет'), rep('wat', 'Вода')], txs: [bank()] });
  NZ.applyRepeats(s2, TODAY);
  same(s2.txs.map((x) => x.merchant).sort(), ['Вода', 'Интернет']);
});

test('повтор в «Другое» не принимает чужой перевод за свой', () => {
  const NZ = device();
  const s = state(NZ, { repeats: [{ id: 'g', amount: -5000, merchant: 'Аренда гаража', cat: 'other', day: 9, start: '2026-11-01', skip: [] }], txs: [tx('2026-11-08', -5000, 'Иван', 'other')] });
  NZ.applyRepeats(s, TODAY);
  assert.equal(s.txs.length, 2);
});

test('sync: запись с разметкой в id не принимается', async () => {
  const srv = server(); const a = client(srv);
  srv.sync({ cursor: 0, changes: [{ kind: 'goal', id: 'a"><img src=x>', data: { name: 'x' }, updatedAt: 1 }, { kind: 'rule', id: 'кафе у дома', data: { cat: 'cafe' }, updatedAt: 1 }] });
  await a.sync();
  same(a.s.goals, []); assert.equal(a.s.rules['кафе у дома'], 'cafe');
});
