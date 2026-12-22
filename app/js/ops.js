/* NUMMAZA 1.6 — «Операции» (фильтры, календарь, список порциями), правка операции,
   ежемесячные операции и перевод между своими счетами. Помощники берём из NZ.app во время отрисовки. */
(function () {
  'use strict';
  const NZ = window.NZ;
  const EXT = NZ.ext;
  const app = () => NZ.app;
  const S = () => NZ.app.state;
  const ui = () => NZ.app.ui;
  const t = (...a) => NZ.t(...a);
  const M = (n, o) => NZ.money(n, o);
  const esc = (s) => NZ.app.esc(s);
  const icon = (n, s) => NZ.icon(n, s);
  const PAGE = 100;

  NZ.ownAccs = (s) => (s.accounts || []).filter((a) => !a.cur || a.cur === 'KZT');
  NZ.repeatOf = (s, x) => (x.rep && (s.repeats || []).find((r) => r.id === x.rep)) || null;

  // Сохранить изменение и показать тост с отменой
  function change(msg, fn) {
    const before = app().snapshot();
    fn(S());
    ui().sheet = null;
    NZ.save(S()); app().render();
    app().toast(msg, app().restore(before));
  }
  const options = (list, val) => list.map(([v, n]) => '<option value="' + esc(v) + '"' + (v === val ? ' selected' : '') + '>' + esc(n) + '</option>').join('');

  /* ================= ОПЕРАЦИИ ================= */
  const flt = () => { const u = ui(); if (!u.ops) u.ops = {}; return u.ops; }; // { q, type, cat, per, from, to, review, n }
  const doubt = (x) => x.confidence < 0.7 && !x.own;
  const active = (f) => !!(f.q || f.type || f.cat || f.per || f.review);
  function range(f) {
    const p = NZ.period(NZ.today(), S().profile.payday);
    if (f.per === 'cur') return [p.start, p.end];
    if (f.per === 'prev') return [NZ.period(NZ.addDays(p.start, -1), S().profile.payday).start, p.start];
    if (f.per !== 'own') return ['', '9999'];
    const [a, b] = [f.from || '', f.to || '9999'];
    return a <= b ? [a, b === '9999' ? b : NZ.addDays(b, 1)] : [b, NZ.addDays(a, 1)];
  }
  // Свои переводы — не расход и не доход: под этими фильтрами их нет, в сумму они не входят
  const typed = (x, type) => !type || (!x.own && (type === 'exp' ? x.amount < 0 : x.amount > 0));
  function found(f) {
    const q = (f.q || '').trim().toLowerCase();
    const [a, b] = range(f);
    return S().txs.filter((x) => typed(x, f.type) && x.date >= a && x.date < b && (!f.review || doubt(x)) && (!f.cat || NZ.txCat(x).id === f.cat) &&
      (!q || (x.merchant + ' ' + x.raw + ' ' + NZ.txCatName(x)).toLowerCase().includes(q))).sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));
  }
  // Сумма найденного, календарь (пока ничего не ищем) и список
  function outHtml() {
    const f = flt();
    const list = found(f);
    const on = active(f);
    const money = list.filter((x) => !x.own);
    const exp = NZ.sum(money.filter((x) => x.amount < 0), (x) => -x.amount);
    const inc = NZ.sum(money.filter((x) => x.amount > 0), (x) => x.amount);
    const n = f.n || PAGE;
    const groups = {};
    list.slice(0, n).forEach((x) => { (groups[x.date] = groups[x.date] || []).push(x); });
    return '<div class="ops-sum" role="status"><span class="muted">' + esc(t('c.ops', list.length)) + '</span>' +
      (f.type !== 'inc' ? '<span>' + esc(t('add.exp')) + ' <b id="ops-exp">' + M(exp) + '</b></span>' : '') + (f.type !== 'exp' ? '<span>' + esc(t('add.inc')) + ' <b id="ops-inc" class="pos">' + M(inc) + '</b></span>' : '') +
      (on ? '<button type="button" class="link small" data-a="opsReset">' + esc(t('ops.reset')) + '</button>' : '') + '</div>' +
      (on ? '' : app().calendarCard(NZ.safeToday(S(), NZ.today()))) +
      '<div id="ops-list">' + (list.length ? Object.keys(groups).map((d) => '<section class="card"><h2 class="small muted cap">' + esc(NZ.fmtDate(d, true)) + '</h2><ul class="list">' + groups[d].map(app().txRow).join('') + '</ul></section>').join('') : '<p class="muted">' + esc(t('st.none')) + '</p>') +
      (list.length > n ? '<button type="button" class="btn" data-a="opsMore">' + esc(t('ops.more')) + '</button>' : '') + '</div>';
  }
  const refresh = () => { const box = document.getElementById('ops-out'); if (box) box.innerHTML = outHtml(); };
  EXT.views.ops = function () {
    const f = flt();
    const head = '<header class="page-head"><h1 class="h2">' + esc(t('nav.ops')) + '</h1></header><a class="btn btn-primary" href="#statements">' + icon('upload', 18) + esc(t('home.loadSt')) + '</a>';
    if (!S().txs.length) return head + '<p class="muted">' + esc(t('ops.empty')) + '</p>';
    const cats = {};
    S().txs.forEach((x) => { if (typed(x, f.type)) cats[NZ.txCat(x).id] = NZ.txCatName(x); });
    if (f.cat && !cats[f.cat]) f.cat = '';
    const catList = Object.keys(cats).map((k) => [k, cats[k]]).sort((a, b) => a[1].localeCompare(b[1], NZ.lang));
    const nDoubt = S().txs.filter(doubt).length;
    const sel = (id, key, label, list, val) => '<label class="ops-sel"><span class="sr">' + esc(label) + '</span><select id="' + id + '" data-ch="opsSel" data-k="' + key + '">' + options(list, val || '') + '</select></label>';
    const day = (key, label) => '<label class="field"><span>' + esc(label) + '</span><input type="date" data-ch="opsDay" data-k="' + key + '" value="' + esc(f[key] || '') + '" max="' + NZ.today() + '"></label>';
    return head +
      '<div class="ops-filters"><label class="search"><span class="sr">' + esc(t('st.search')) + '</span>' + icon('search', 18) + '<input id="ops-q" type="search" data-in="opsq" value="' + esc(f.q || '') + '" placeholder="' + esc(t('st.search')) + '"></label>' +
      '<div class="seg seg-full" role="group" aria-label="' + esc(t('ops.type')) + '">' + [['', 'all'], ['exp', 'exp'], ['inc', 'inc']].map(([v, k]) => '<button type="button" data-a="opsType" data-v="' + v + '" aria-pressed="' + ((f.type || '') === v) + '">' + esc(t('ops.' + k)) + '</button>').join('') + '</div>' +
      '<div class="grid-2">' + sel('ops-cat', 'cat', t('ops.cat'), [['', t('ops.cats')]].concat(catList), f.cat) +
      sel('ops-per', 'per', t('ops.per'), [['', t('ops.p.all')], ['cur', t('ops.p.cur')], ['prev', t('ops.p.prev')], ['own', t('ops.p.own')]], f.per) + '</div>' +
      (f.per === 'own' ? '<div class="grid-2">' + day('from', t('ops.from')) + day('to', t('ops.to')) + '</div>' : '') +
      (nDoubt || f.review ? '<div><button type="button" class="chip-btn" data-a="opsReview" aria-pressed="' + !!f.review + '">' + esc(t('st.check')) + '</button></div>' : '') + '</div>' +
      '<div id="ops-out">' + outHtml() + '</div>';
  };
  EXT.input.opsq = (el) => { const f = flt(); f.q = el.value; f.n = 0; refresh(); };
  EXT.change.opsSel = (el) => {
    const f = flt(); const id = el.id;
    f[el.dataset.k] = el.value; f.n = 0;
    if (f.per === 'own' && !f.from) { f.from = NZ.ym(NZ.today()) + '-01'; f.to = NZ.today(); }
    app().render(); document.getElementById(id).focus();
  };
  EXT.change.opsDay = (el) => { const f = flt(); f[el.dataset.k] = el.value; f.n = 0; refresh(); };
  Object.assign(EXT.actions, {
    opsType(el) { const f = flt(); f.type = el.dataset.v; f.n = 0; app().render(); document.querySelector('[data-a="opsType"][data-v="' + f.type + '"]').focus(); },
    opsReview() { const f = flt(); f.review = !f.review; f.n = 0; app().render(); },
    opsReset() { ui().ops = null; app().render(); },
    opsMore() { const f = flt(); f.n = (f.n || PAGE) + PAGE; refresh(); }
  });

  /* ================= ЛИСТ ОПЕРАЦИИ ================= */
  const accName = (id) => { const a = (S().accounts || []).find((x) => x.id === id); return a ? a.name : t('acc.none'); };
  // Название перевода — из имён счетов; если счёт удалён, остаётся прежнее
  const trName = (x) => (x.acc && x.accTo ? accName(x.acc) + ' → ' + accName(x.accTo) : x.merchant);
  const transferHead = (x) => '<div class="li">' + NZ.catIcon('transfers', 18) + '<span class="grow"><b>' + esc(trName(x)) + '</b><span class="small muted block">' + esc(NZ.fmtDate(x.date)) + '</span></span><b>' + M(Math.abs(x.amount)) + '</b></div><p class="small muted">' + esc(t('tr.hint')) + '</p>';
  function txFoot(x) {
    const r = NZ.repeatOf(S(), x);
    return (r ? '<p class="small muted">' + esc(t('rep.title') + ' · ' + M(r.amount, { sign: true })) + '</p>' : '') +
      '<button type="button" class="btn" data-a="txEdit">' + icon('edit', 18) + esc(r ? t('txe.btnOne') : t('txe.btn')) + '</button>' +
      (r ? '<button type="button" class="btn" data-a="repStop" data-v="' + esc(r.id) + '">' + icon('close', 18) + esc(t('rep.stop')) + '</button>' : '') +
      '<button type="button" class="btn btn-danger-t" data-a="delTx">' + icon('trash', 18) + esc(r ? t('rep.delOne') : t('catS.delTx')) + '</button>';
  }
  // «1 250,50» → 1250.5; запятая перед тремя цифрами — разделитель тысяч (английский формат)
  function parseSum(v) {
    const s = String(v).replace(/[\s₸]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.');
    const n = /^\d{1,9}(\.\d{1,2})?$/.test(s) ? parseFloat(s) : 0;
    return n > 0 ? n : 0;
  }
  function showSum(n) {
    const [a, b] = String(Math.round(Math.abs(n) * 100) / 100).split('.');
    const en = NZ.lang === 'en';
    return a.replace(/\B(?=(\d{3})+(?!\d))/g, en ? ',' : ' ') + (b ? (en ? '.' : ',') + b : '');
  }
  const accSelect = (id, label, val, none) => '<label class="field"><span>' + esc(label) + '</span><select id="' + id + '">' + options((none ? [['', t('acc.none')]] : []).concat(NZ.ownAccs(S()).map((a) => [a.id, a.name])), val || '') + '</select></label>';
  EXT.sheets.txEdit = function () {
    const d = ui().sheetData;
    const x = S().txs.find((y) => y.id === d.id);
    if (!x) return [t('txe.title'), ''];
    const v = d.v || { sum: showSum(x.amount), date: x.date, name: x.merchant, acc: x.acc, accTo: x.accTo };
    const e = d.err || {};
    const err = (k) => (e[k] ? '<span class="err">' + esc(e[k]) + '</span>' : '');
    return [t('txe.title'), '<form class="stack-14" data-form="txEdit" novalidate>' +
      '<label class="field"><span>' + esc(t('goal.amount')) + '</span><input id="tx-sum" class="input-xl" inputmode="decimal" autocomplete="off" value="' + esc(v.sum) + '" aria-invalid="' + !!e.sum + '">' + err('sum') + '</label>' +
      (x.transfer ? '' : '<label class="field"><span>' + esc(t('acc.name')) + '</span><input id="tx-name" maxlength="80" value="' + esc(v.name) + '" aria-invalid="' + !!e.name + '">' + err('name') + '</label>') +
      '<label class="field"><span>' + esc(t('add.date')) + '</span><input id="tx-date" type="date" max="' + NZ.today() + '" value="' + esc(v.date) + '" aria-invalid="' + !!e.date + '">' + err('date') + '</label>' +
      (x.transfer ? '<div class="grid-2">' + accSelect('tx-acc', t('tr.from'), v.acc, !x.acc) + accSelect('tx-to', t('tr.to'), v.accTo, !x.accTo) + '</div>' + err('acc') : NZ.ownAccs(S()).length ? accSelect('tx-acc', t('acc.from'), v.acc, true) : '') +
      '<button type="submit" class="btn btn-primary btn-lg">' + esc(t('c.save')) + '</button></form>'];
  };
  EXT.forms.txEdit = function () {
    const d = ui().sheetData;
    const x = S().txs.find((y) => y.id === d.id);
    if (!x) return;
    const val = (id) => { const el = document.getElementById(id); return el ? el.value : undefined; };
    const v = { sum: val('tx-sum'), date: val('tx-date'), name: val('tx-name'), acc: val('tx-acc'), accTo: val('tx-to') };
    const sum = parseSum(v.sum);
    const err = {};
    if (!sum) err.sum = t('txe.errAmount');
    if (!v.date || v.date > NZ.today() || v.date < '2000-01-01') err.date = t('txe.errDate');
    if (!x.transfer && !v.name.trim()) err.name = t('acc.errName');
    if (x.transfer && v.acc && v.acc === v.accTo) err.acc = t('tr.errSame');
    if (Object.keys(err).length) {
      d.v = v; d.err = err; app().renderSheet();
      const bad = document.querySelector('.sheet [aria-invalid="true"]'); if (bad) bad.focus();
      return;
    }
    // Поле не меняли — сумма и название остаются как в выписке, до тиына
    const f = { date: v.date, acc: v.acc };
    if (v.sum !== showSum(x.amount)) f.amount = x.amount < 0 ? -sum : sum;
    if (!x.transfer && v.name.trim() !== x.merchant) f.merchant = v.name;
    change(t('c.saved'), () => {
      if (x.transfer) { if (v.accTo) x.accTo = v.accTo; f.merchant = trName({ acc: v.acc, accTo: x.accTo, merchant: x.merchant }); }
      NZ.editTx(x, f);
    });
  };

  /* ================= КАЖДЫЙ МЕСЯЦ ================= */
  // Первая будущая дата повтора
  function nextDate(r) {
    const td = NZ.today();
    for (let ym = NZ.ym(td); ; ym = NZ.addMonths(ym, 1)) {
      const d = NZ.repeatDate(r, ym);
      if (d > td && d > r.start && !(r.skip || []).includes(ym)) return d;
    }
  }
  const nextText = (r) => t('rep.next', NZ.fmtDate(nextDate(r)));
  const draftNext = (a) => (a.rep ? nextText({ day: +a.date.slice(8), start: a.date }) : '');
  function repeatToggle(a) {
    return '<div class="row-between rep-row"><span class="grow"><b id="rep-l">' + esc(t('rep.add')) + '</b><span class="small muted block" id="rep-next">' + esc(draftNext(a)) + '</span></span><button type="button" role="switch" class="switch" aria-checked="' + !!a.rep + '" aria-labelledby="rep-l" data-a="addRep"><i></i></button></div>';
  }
  function nextHint(a) { const el = document.getElementById('rep-next'); if (el) el.textContent = draftNext(a); }
  // Новый повтор: первая запись — та, что ввёл человек, с id этого месяца, поэтому второй такой не появится
  function startRepeat(tx) {
    const s = S();
    const r = { id: NZ.uid(), amount: tx.amount, merchant: tx.merchant, cat: tx.cat, day: +tx.date.slice(8), start: tx.date, skip: [] };
    if (tx.acc) r.acc = tx.acc;
    s.repeats = (s.repeats || []).concat(r);
    Object.assign(tx, { id: NZ.repeatId(r, NZ.ym(tx.date)), source: 'repeat', rep: r.id });
  }
  EXT.sheets.rep = function () {
    const r = (S().repeats || []).find((x) => x.id === ui().sheetData.id);
    if (!r) return [t('rep.title'), ''];
    return [t('rep.title'), '<div class="li">' + NZ.catIcon(r.cat, 18) + '<span class="grow"><b>' + esc(r.merchant) + '</b><span class="small muted block">' + esc(nextText(r)) + '</span></span><b>' + M(r.amount, { sign: true }) + '</b></div>' +
      '<p class="small muted">' + esc(t('rep.stopNote')) + '</p><button type="button" class="btn btn-danger-t" data-a="repStop" data-v="' + esc(r.id) + '">' + icon('close', 18) + esc(t('rep.stop')) + '</button>'];
  };

  /* ================= ПЕРЕВОД МЕЖДУ СВОИМИ СЧЕТАМИ ================= */
  // Подставить существующие и разные счета; false — переводить некуда
  function fixTransfer(a) {
    const ids = NZ.ownAccs(S()).map((x) => x.id);
    if (ids.length < 2) return false;
    if (!ids.includes(a.from)) a.from = ids.includes(S().profile.lastAcc) ? S().profile.lastAcc : ids[0];
    if (!ids.includes(a.to) || a.to === a.from) a.to = ids.find((x) => x !== a.from);
    return true;
  }
  function sheetTransfer(a) {
    const n = parseInt(a.amount || '0', 10);
    const accs = NZ.ownAccs(S());
    const sel = (key, label) => '<label class="field"><span>' + esc(label) + '</span><select id="tr-' + key + '" data-ch="trAcc" data-k="' + key + '">' + options(accs.map((x) => [x.id, x.name]), a[key]) + '</select><span class="hint">' + M(NZ.accBalance(S(), accs.find((x) => x.id === a[key]))) + '</span></label>';
    return [t('add.title'), app().addTabs(a) +
      '<div class="amount"><output aria-live="polite" aria-label="' + esc(t('add.amount')) + '">' + M(n) + '</output><span class="small">' + esc(t('tr.hint')) + '</span></div>' +
      '<div class="grid-2">' + sel('from', t('tr.from')) + sel('to', t('tr.to')) + '</div>' +
      '<label class="field"><span>' + esc(t('add.date')) + '</span><input type="date" id="add-date" data-ch="addDate" value="' + a.date + '" max="' + NZ.today() + '" min="' + NZ.addDays(NZ.today(), -90) + '"></label>' + app().keypad() +
      '<button type="button" class="btn btn-primary btn-lg" data-a="addSave" ' + (n > 0 ? '' : 'disabled') + '>' + esc(t('c.save')) + '</button>'];
  }
  function saveTransfer(a, n) {
    if (!fixTransfer(a)) return;
    const tx = { id: NZ.uid(), date: a.date, amount: -n, merchant: '', cat: 'transfers', own: true, transfer: true, acc: a.from, accTo: a.to, source: 'manual', confidence: 1, op: 'manual' };
    tx.merchant = tx.raw = trName(tx);
    ui().add = null; S().draft = null;
    change(t('c.saved'), (s) => { s.txs.push(tx); });
  }
  EXT.change.trAcc = (el) => {
    const a = ui().add; const k = el.dataset.k; const other = k === 'from' ? 'to' : 'from';
    if (el.value === a[other]) a[other] = a[k]; // выбрали тот же счёт — меняем местами
    a[k] = el.value;
    app().renderSheet(); document.getElementById('tr-' + k).focus();
  };

  Object.assign(EXT.actions, {
    txEdit() { app().openSheet('txEdit', { id: ui().sheetData.id, back: { sheet: 'tx', data: ui().sheetData } }); },
    addRep() { ui().add.rep = !ui().add.rep; app().renderSheet(); document.querySelector('[data-a="addRep"]').focus(); },
    repOpen(el) { app().openSheet('rep', { id: el.dataset.v }); },
    repStop(el) { change(t('rep.stopped'), (s) => { s.repeats = s.repeats.filter((r) => r.id !== el.dataset.v); }); }
  });

  NZ.ops = { txFoot, transferHead, repeatToggle, nextHint, startRepeat, fixTransfer, sheetTransfer, saveTransfer };
})();
