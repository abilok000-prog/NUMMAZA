// Разбор выписки без браузера: node tests/parser.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { console, TextDecoder, setTimeout, localStorage: { getItem: () => null, setItem() {} } };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['core', 'i18n', 'i18n-more', 'i18n-16', 'parser']) {
  vm.runInContext(fs.readFileSync(new URL('../app/js/' + f + '.js', import.meta.url), 'utf8'), ctx, { filename: f + '.js' });
}
const NZ = ctx.NZ;
let failed = 0; let passed = 0;
const eq = (got, want, name) => {
  const a = JSON.stringify(got); const b = JSON.stringify(want);
  if (a === b) { passed++; console.log('  ✓', name); } else { failed++; console.log('  ✗', name, '\n     получено ', a, '\n     ожидалось', b); }
};
const parse = (lines, rules) => NZ.parseLines([].concat(lines), rules || {}).txs;
const show = (lines) => parse(lines).map((t) => [t.date, t.amount, t.op, t.raw]);
const MAG = [['2024-10-05', -2650, 'buy', 'MAGNUM ASTANA']];

console.log('0. Настоящее уведомление Kaspi');
const kp = NZ.parsePush({ pkg: 'kz.kaspi.mobile', title: 'Kaspi Gold', text: 'Покупка: 550 ₸\nIP AYSULTAN\nДоступно: 6 983 ₸', time: 1e12 }, {});
eq([kp.amount, kp.raw, kp.op, kp.bank], [-550, 'IP AYSULTAN', 'buy', 'Kaspi'], 'покупка: сумма и магазин, без остатка');

console.log('1. Повторы при загрузке');
const bus = ['05.10.24 - 120,00 ₸ Покупка ONAY', '05.10.24 - 120,00 ₸ Покупка ONAY', '06.10.24 - 120,00 ₸ Покупка ONAY'];
const m1 = NZ.mergeTxs([], parse(bus));
eq([m1.added.length, m1.dups], [3, 0], 'два автобуса по 120 ₸ за день — две операции');
const m2 = NZ.mergeTxs(m1.added, parse(bus));
eq([m2.added.length, m2.dups], [0, 3], 'тот же файл ещё раз ничего не добавляет');
const m3 = NZ.mergeTxs(m1.added, parse(bus.concat('05.10.24 - 120,00 ₸ Покупка ONAY', '07.10.24 - 120,00 ₸ Покупка ONAY')));
eq([m3.added.map((t) => t.date), m3.dups], [['2024-10-05', '2024-10-07'], 3], 'пересекающийся период: добавлены только недостающие');
const edited = m1.added.map((t, i) => (i ? t : Object.assign({}, t, { orig: { date: t.date, amount: t.amount, raw: t.raw }, date: '2024-10-01', amount: -500, raw: 'Такси', merchant: 'Такси' })));
eq(NZ.mergeTxs(edited, parse(bus)).added.length, 0, 'исправленная пользователем операция не загружается второй раз (сравнение по orig)');

console.log('2. Склейка кусков PDF');
const W = 5; const H = 9;
const chars = (x, y, s) => [...s].map((ch, i) => ({ str: ch, transform: [H, 0, 0, H, x + i * W, y], width: W, height: H }));
const words = (x, y, s) => ({ str: s, transform: [H, 0, 0, H, x, y], width: s.length * W, height: H });
const letters = [].concat(chars(40, 700, '05.10.24'), chars(100, 700, '- 2 650,00 ₸'), chars(210, 700, 'Покупка'), chars(300, 700, 'MAGNUM ASTANA'));
eq(NZ.itemsToLines(letters), ['05.10.24 - 2 650,00 ₸ Покупка MAGNUM ASTANA'], 'текст по одной букве собран в слова');
eq(show(NZ.itemsToLines(letters.filter((i) => i.str !== ' '))), MAG, 'по одной букве без пробелов между словами');
eq(NZ.itemsToLines([words(40, 700, 'MAG'), words(55, 700, 'NUM'), words(80, 701, 'ASTANA'), words(40, 686, 'ниже')]), ['MAGNUM ASTANA', 'ниже'], 'разрыв внутри слова без пробела, соседняя строка отдельно');
eq(NZ.itemsToLines([{ str: 'A', transform: [9, 0, 0, 9, 40, 700] }, { str: 'B', transform: [9, 0, 0, 9, 50, 700] }]), ['A B'], 'нет ширины — через пробел, как раньше');
eq(show('0 5 . 1 0 . 2 4  -  2 6 5 0 , 0 0  ₸  П о к у п к а  M A G N U M  A S T A N A'), MAG, 'буквы через пробел, ширины в PDF нет');

console.log('3. Дата, сумма и операция на разных строках');
eq(show(['ВЫПИСКА по Kaspi Gold', 'Дата', 'Сумма', 'Операция', 'Детали', '05.10.24', '- 2 650,00 ₸', 'Покупка', 'MAGNUM ASTANA', '04.10.24', '+ 5 000,00 ₸', 'Пополнение', 'Айгерим Б.']), MAG.concat([['2024-10-04', 5000, 'topup', 'Айгерим Б.']]), 'дата → сумма → операция → детали');
eq(show(['- 2 650,00 ₸', '05.10.24', 'Покупка', 'MAGNUM ASTANA', '- 300,00 ₸', '04.10.24', 'Покупка', 'ONAY']), MAG.concat([['2024-10-04', -300, 'buy', 'ONAY']]), 'сумма строкой выше даты');
eq(show(['05.10.24', 'Покупка', 'MAGNUM ASTANA', '- 2 650,00 ₸', '04.10.24', 'Покупка', 'ONAY', '- 300,00 ₸']), MAG.concat([['2024-10-04', -300, 'buy', 'ONAY']]), 'сумма последней');
eq(show(['05.10.24', '06.10.24', 'MAGNUM ASTANA', '-2 650,00 KZT']).map((r) => r.slice(0, 2)), [['2024-10-05', -2650]], 'две даты на разных строках — одна операция');

console.log('4. Запись суммы');
eq(show('05.10.24 - ₸ 2,650.00 Purchases MAGNUM ASTANA'), MAG, '«- ₸ 2,650.00»');
eq(show('05.10.24 ₸ 2,650.00 Purchases MAGNUM ASTANA'), MAG, '«₸ 2,650.00» без знака: покупка — расход');
eq(show('05.10.24 ₸ 2,650.00 Replenishment From card')[0].slice(1, 3), [2650, 'topup'], '«₸ 2,650.00» без знака: пополнение — доход');
eq(show('05.10.24 -₸2,650.00 Purchases MAGNUM ASTANA'), MAG, '«-₸2,650.00» слитно');
eq(show('05.10.24 - 2,650.00 ₸ Purchases MAGNUM ASTANA'), MAG, '«2,650.00 ₸» не превращается в 2,65');
eq(show('05/10/2024 − 1 234 567,89 ₸ Покупка MAGNUM ASTANA')[0].slice(0, 2), ['2024-10-05', -1234568], 'миллионы, дата через «/», минус U+2212');
eq(['2 650,00', '2,650.00', '2.650,00', '2650', '2.650', '1.5'].map(NZ.parseAmount), [2650, 2650, 2650, 2650, 2650, 1.5], 'parseAmount: разные разделители');

console.log('5. Названия операций');
[['Purchases', 'buy'], ['Transfers', 'transfer'], ['Replenishment', 'topup'], ['Withdrawals', 'cash'], ['Others', 'misc'], ['Сатып алу', 'buy'], ['Аударымдар', 'transfer'], ['Толықтыру', 'topup'], ['Ақша алу', 'cash'], ['Әртүрлі', 'misc'], ['Покупки', 'buy'], ['Разное', 'misc']].forEach(([w, op]) => {
  eq(show('05.10.24 - 2 650,00 ₸ ' + w + ' MAGNUM ASTANA'), [['2024-10-05', -2650, op, 'MAGNUM ASTANA']], w + ' → ' + op + ', в описании только магазин');
});
eq(show('05.10.24 - 2 650,00 ₸ Покупка ТОО Перевод Плюс')[0][3], 'ТОО Перевод Плюс', 'слово операции внутри названия остаётся');

console.log('6. Испорченный знак тенге');
['₸', 'Т', 'T', '〒', '\ufffd', '\ue001', '□', '?', 'KZT', 'тг.', 'в‚ё', '#'].forEach((c) => eq(show('05.10.24 - 2 650,00 ' + c + ' Покупка MAGNUM ASTANA'), MAG, 'знак «' + c + '» не попал в описание'));
eq(show('05.10.24 - 2 650,00 ₸ Покупка TOO Рога')[0][3], 'TOO Рога', '«TOO» не принято за знак тенге');

console.log('7. Дата, дата, описание, сумма');
eq(show('05.10.2024 06.10.2024 MAGNUM ASTANA −2 650,00 KZT').map((r) => [r[0], r[1], r[3]]), [['2024-10-05', -2650, 'MAGNUM ASTANA']], '«дата дата описание −2 650,00 KZT»');
eq(show('05.10.2024, 06.10.2024, MAGNUM 24, −2 650,00 KZT').map((r) => [r[1], r[3]]), [[-2650, 'MAGNUM 24']], 'то же через запятые, число в названии не сумма');
eq(show('05.10.2024 06.10.2024 MAGNUM ASTANA −2 650,00 KZT 0,00 KZT 120 000,00 KZT').map((r) => [r[1], r[3]]), [[-2650, 'MAGNUM ASTANA']], 'комиссия и остаток в той же строке отброшены');

console.log('8. Остатки, итоги, шапка');
const totals = ['Доступно на 05.10.24 + 12 345,00 ₸', 'Доступно на 05.10.24', '+ 12 345,00 ₸', 'Available on 05.10.24: + ₸ 12,345.00', '05.10.24 күні қолжетімді: + 12 345,00 ₸', '05.10.24 ж. қалдық 12 345,00 ₸', 'Остаток на конец периода 12 345,00 ₸', 'Итого: - 99 000,00 ₸', 'Покупки - 99 000,00 ₸', '01.09.24 - 05.10.24', 'за период с 01.09.24 по 05.10.24', 'Дата Сумма Операция Детали'];
eq(show(totals), [], '«Доступно на …», Available on, қолжетімді, итоги и период — не операции');
eq(show(totals.concat('05.10.24 - 2 650,00 ₸ Покупка MAGNUM ASTANA', totals, 'АО «Kaspi Bank», БИК CASPKZKA, www.kaspi.kz')), MAG, 'и не попадают в описание соседней операции');
eq(show(totals.concat('05.10.24 ₸ 2,650.00 Purchases MAGNUM ASTANA', totals)), MAG, 'то же в запасном проходе');
eq(show(['05.10.24', 'Лимит по карте', '100 000,00 ₸']), [], 'дата документа и лимит — не операция');
eq(show(['05.10.24 - 2 650,00 ₸ Покупка MAGNUM', 'ASTANA']), MAG, 'перенос описания на вторую строку сохранён');

console.log('9. Тип файла по содержимому');
const bytes = (s) => Uint8Array.from(Buffer.from(s));
eq([NZ.fileKind(bytes('%PDF-1.7\n\u0000')), NZ.fileKind(bytes('\n\n%PDF-1.4')), NZ.fileKind(bytes('Дата;Сумма\n')), NZ.fileKind(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0]))], ['pdf', 'pdf', 'text', 'bin'], 'PDF, PDF с мусором в начале, CSV, картинка');
eq([NZ.hasText(['', ' 1 ']), NZ.hasText(['Уважаемый клиент, операций нет'])], [false, true], 'скан без текста отличается от файла без операций');
eq(NZ.parseCsv(NZ.fileText(Uint8Array.from([0xc4, 0xe0, 0xf2, 0xe0, 0x3b, 0xd1, 0xf3, 0xec, 0xec, 0xe0, 0x0a, ...Buffer.from('05.10.2024;-2650')])), {}).txs.length, 1, 'CSV в кодировке Windows');
['ru', 'kk', 'en'].forEach((l) => {
  const st = NZ.I18N[l].st;
  eq(new Set([st.errPw, st.errNoText, st.errEmpty, st.errType, st.errRead].filter(Boolean)).size, 5, l + ': пять разных ошибок');
  eq([st.how.length, /halyk|freedom|jusan/i.test(JSON.stringify([st, NZ.I18N[l].push]))], [4, false], l + ': инструкция из 4 шагов, непроверенных банков нет');
});

console.log('10. Слова своих категорий');
const wasMatch = NZ.catMatch;
NZ.catMatch = (text, kind) => (/magnum/i.test(text) && kind === 'exp' ? 'c_food' : /айгерим/i.test(text) && kind === 'inc' ? 'c_rent' : null);
const row = '05.10.24 - 2 650,00 ₸ Покупка MAGNUM ASTANA';
eq(parse(row)[0].cat, 'c_food', 'выписка: своё слово важнее встроенного правила');
eq(parse(row, { 'magnum astana': 'gifts' })[0].cat, 'gifts', 'правило пользователя важнее слова');
eq(parse('05.10.24 + 5 000,00 ₸ Пополнение Айгерим Б.')[0].cat, 'c_rent', 'доход: своя категория');
const push = (text, time = new Date(2024, 9, 5, 12).getTime()) => NZ.parsePush({ pkg: 'kz.kaspi.mobile', title: 'Kaspi', text, time }, {});
eq(push('Покупка 2 500 ₸ MAGNUM. Доступно 45 000 ₸').cat, 'c_food', 'уведомление банка: своё слово');
NZ.catMatch = undefined;
eq(parse(row)[0].cat, 'groceries', 'без catMatch работают встроенные правила');
NZ.catMatch = wasMatch;

console.log('11. Ежемесячная запись и строка банка');
const reps = () => [{ id: 'r1', amount: -2990, merchant: 'Netflix', cat: 'subs', acc: 'a1', day: 5, start: '2024-09-05', skip: [] }];
const rep = { id: 'rep_r1_2024-10', rep: 'r1', source: 'repeat', date: '2024-10-05', amount: -2990, merchant: 'Netflix', raw: 'Netflix', cat: 'subs', acc: 'a1', confidence: 1 };
let R = reps();
let r = NZ.mergeTxs([rep], parse('07.10.24 - 2 990,00 ₸ Покупка NETFLIX.COM'), R);
eq([r.kept.length, r.added.length, r.added[0].acc, r.added[0].cat, R[0].skip], [0, 1, 'a1', 'subs', ['2024-10']], 'строка выписки заменила запись, счёт перенесён, месяц в skip');
R = reps(); r = NZ.mergeTxs([rep], parse(['10.10.24 - 2 990,00 ₸ Покупка NETFLIX.COM', '05.10.24 - 2 990,00 ₸ Покупка MAGNUM']), R);
eq([r.kept.length, r.added.length, R[0].skip], [1, 2, []], 'через 5 дней или другой магазин и категория — запись остаётся');
R = reps(); r = NZ.mergeTxs([rep], parse(['05.10.24 - 2 990,00 ₸ Покупка NETFLIX.COM', '05.10.24 - 2 990,00 ₸ Покупка NETFLIX.COM']), R);
eq([r.kept.length, r.added.length, r.added.filter((t) => t.acc).length], [0, 2, 1], 'одна запись заменяется одной строкой');
R = reps(); const p1 = push('Покупка 2 990 ₸ NETFLIX.COM');
const viaPush = NZ.replaceRepeats([rep], NZ.mergePushes([rep], [p1]), R);
eq([viaPush.kept.length, p1.acc, R[0].skip], [0, 'a1', ['2024-10']], 'уведомление тоже заменяет запись');
const st = parse('05.10.24 - 2 990,00 ₸ Покупка NETFLIX.COM');
eq([NZ.dropPushesCovered([p1], st).kept.length, st[0].acc], [0, 'a1'], 'потом выписка заменяет уведомление, счёт не теряется');
eq(Object.keys(NZ.mergeTxs([rep], [])).slice(0, 2), ['added', 'dups'], 'старый вызов mergeTxs без третьего аргумента работает');

console.log('\nПройдено: ' + passed + ', ошибок: ' + failed);
process.exit(failed ? 1 : 0);
