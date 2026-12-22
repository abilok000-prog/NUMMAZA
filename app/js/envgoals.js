/* NUMMAZA 1.6 — конверты, цели и свои категории: экраны, листы, сетка категорий.
   Подключается к app.js через NZ.ext, помощники берёт из NZ.app во время отрисовки (как more.js). */
(function () {
  'use strict';
  const NZ = window.NZ;
  const EXT = NZ.ext;
  const app = () => NZ.app;
  const S = () => NZ.app.state;
  const ui = () => NZ.app.ui;
  const t = (...a) => NZ.t(...a);
  const esc = (s) => NZ.app.esc(s);
  const M = (n, o) => NZ.money(n, o);
  const today = () => NZ.today();
  const icon = (n, s) => NZ.icon(n, s);
  const num = (v) => parseInt(String(v || '').replace(/\D/g, ''), 10) || 0;
  const grp = (n) => String(n || '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const active = () => S().goals.filter((g) => g.saved < g.target);
  const goalsMonthly = () => NZ.sum(active(), (g) => g.monthly || 0);
  const btn = (cls, action, label, data) => '<button type="button" class="btn ' + cls + '" data-a="' + action + '"' + (data || '') + '>' + esc(label) + '</button>';

  /* ================= СЕТКА КАТЕГОРИЙ ================= */
  // Одна на всё приложение. action — действие по нажатию (addCat, setCat, envPick…); addKind 'exp'|'inc' — добавить плитку «Своя»
  NZ.catGrid = function (list, action, selected, addKind) {
    const kind = ' data-kind="' + addKind + '" data-act="' + action + '"';
    return '<div class="cats" role="group" aria-label="' + esc(t('catS.title')) + '">' +
      list.map((c) => '<button type="button" class="cat" data-a="' + action + '" data-v="' + esc(c) + '"' + (selected === undefined ? '' : ' aria-pressed="' + (selected === c) + '"') + '>' + NZ.catIcon(c, 20) + '<span>' + esc(NZ.catName(c)) + '</span></button>').join('') +
      (addKind ? '<button type="button" class="cat cat-new" data-a="catNew"' + kind + ' aria-label="' + esc(t('ucat.newT')) + '"><i class="cat-ic">' + icon('plus', 20) + '</i><span>' + esc(t('ucat.own')) + '</span></button>' : '') + '</div>' +
      (addKind && NZ.userCats().length ? '<button type="button" class="link small cats-my" data-a="catList">' + esc(t('ucat.list')) + icon('chev', 14) + '</button>' : '');
  };

  /* ================= КОНВЕРТЫ ================= */
  // Рисунок: задняя стенка с открытым клапаном, купюра, передний карман. k — доля остатка: 1 — купюра почти вся снаружи, 0 — конверт пуст.
  const BILL_TOP = 5; const BILL_LOW = 63;
  function envArt(k, state) {
    const y = BILL_LOW - (BILL_LOW - BILL_TOP) * Math.min(1, k);
    const bill = k > 0 ? '<g class="ev-bill" transform="translate(0 ' + y.toFixed(1) + ')"><rect x="21" y="0" width="78" height="' + Math.min(76, 104 - y).toFixed(1) + '" rx="4"></rect><circle cx="60" cy="19" r="10"></circle><path d="M55.5 14.5h9M55.5 18h9M60 18v7"></path><path d="M28 8h6M86 8h6"></path></g>' : '';
    return '<svg class="ev ev-' + state + '" viewBox="0 0 120 112" aria-hidden="true"><path class="ev-back" d="M8 46L56 15q4-2.5 8 0l48 31v56a6 6 0 01-6 6H14a6 6 0 01-6-6z"></path>' + bill +
      '<path class="ev-front" d="M8 46l48 31q4 2.5 8 0l48-31v56a6 6 0 01-6 6H14a6 6 0 01-6-6z"></path><path class="ev-fold" d="M10 106l38-34M110 106L72 72"></path></svg>';
  }
  const envState = (e) => (e.left < 0 ? 'over' : e.limit && e.ratio >= 0.8 ? 'almost' : 'ok');
  const ORDER = { over: 0, almost: 1, ok: 2 };
  function envTile(e) {
    const st = envState(e);
    const sum = M(e.left);
    const note = st === 'almost' ? t(e.left ? 'env.almost' : 'env.gone') : '';
    return '<li><button type="button" class="env" data-a="envOpen" data-v="' + esc(e.cat) + '">' + envArt(e.limit ? e.left / e.limit : 0, st) +
      '<span class="env-n">' + NZ.catIcon(e.cat, 16) + '<span>' + esc(NZ.catName(e.cat)) + '</span></span>' +
      '<b class="env-v' + (sum.length > 10 ? ' is-long' : '') + (st === 'over' ? ' neg' : '') + '">' + sum + '</b>' +
      '<span class="env-of">' + esc(e.limit ? t('env.of', M(e.limit)) : t('env.noLimit')) + '</span>' + (note ? '<span class="env-of warn-t">' + esc(note) + '</span>' : '') + '</button></li>';
  }
  // Одна полоса дохода: конверты, цели, свободно
  function incomeCard(limits, goals) {
    const inc = S().profile.income || 0;
    const free = inc - limits - goals;
    const parts = [['env', limits], ['goals', goals]].concat(inc ? [['free', Math.max(0, free)]] : []);
    return '<section class="card" aria-labelledby="inc-h"><div class="row-between"><h2 id="inc-h" class="h4">' + esc(inc ? t('env.incomeH') : t('env.planH')) + '</h2>' + (inc ? '<b class="nowrap">' + M(inc) + '</b>' : '') + '</div>' +
      (inc ? '<div class="inc-bar" aria-hidden="true">' + parts.filter((p) => p[1] > 0).map(([k, v]) => '<i class="inc-' + k + '" style="flex-grow:' + v + '"></i>').join('') + '</div>' : '') +
      '<ul class="inc-l">' + parts.map(([k, v]) => '<li><span class="inc-dot inc-' + k + '" aria-hidden="true"></span><span class="grow">' + esc(t('env.part.' + k)) + '</span><b>' + M(v) + '</b></li>').join('') + '</ul>' +
      (free < 0 && inc ? '<p class="small neg">' + esc(t(goals ? 'env.tooMuchG' : 'env.tooMuch', M(-free))) + '</p>' : '') +
      (inc ? '' : '<p class="small muted">' + esc(t('env.noIncome')) + '</p><a class="btn btn-sm" href="#profile" data-a="envIncome">' + esc(t('env.setIncome')) + '</a>') + '</section>';
  }
  EXT.views.envelopes = function () {
    const td = today();
    const env = NZ.envelopes(S(), td).sort((a, b) => ORDER[envState(a)] - ORDER[envState(b)] || (envState(a) === 'over' ? a.left - b.left : b.limit - a.limit));
    const head = '<header class="page-head"><h1 class="h2">' + esc(t('env.title')) + '</h1>' + btn('btn-sm', 'envAdd', t('env.addCat')) + '</header>';
    if (!env.length) return head + '<section class="card empty"><h2 class="h3">' + esc(t('env.emptyT')) + '</h2><p class="muted">' + esc(t('env.emptyS')) + '</p><div class="row-gap wrap">' + btn('btn-primary', 'envSuggest', t('env.suggest')) + btn('', 'envAdd', t('env.manual')) + '</div></section>';
    const left = NZ.sum(env, (e) => Math.max(0, e.left));
    const over = NZ.sum(env, (e) => Math.max(0, -e.left));
    const tip = NZ.tips(Object.assign({}, S(), { dismissed: {} }), td).find((x) => x.kind === 'env');
    return head + '<section class="env-top"><span class="muted">' + esc(t('env.leftH')) + '</span><b class="env-sum">' + M(left) + '</b><span class="muted small">' + esc(t('env.spent', M(NZ.sum(env, (e) => e.spent))) + ' · ' + t('env.toPay', NZ.period(td, S().profile.payday).daysLeft)) + '</span>' + (over ? '<span class="small neg">' + esc(t('env.overAll', M(over))) + '</span>' : '') + '</section>' +
      (tip ? '<section class="env-tip"><p>' + esc(t('env.move', M(tip.amount), NZ.catName(tip.from), NZ.catName(tip.cat))) + '</p><button type="button" class="btn btn-sm" data-a="envMove" data-from="' + esc(tip.from) + '" data-to="' + esc(tip.cat) + '" data-v="' + tip.amount + '">' + esc(t('env.moveBtn')) + '</button></section>' : '') +
      '<ul class="env-grid">' + env.map(envTile).join('') + '</ul>' + incomeCard(NZ.sum(env, (e) => e.limit), goalsMonthly());
  };

  // Сколько ещё можно дать этому конверту, не выходя за доход
  function maxLimitFor(cat) {
    const inc = S().profile.income || 0;
    if (!inc) return Infinity;
    const others = NZ.sum(Object.keys(S().envelopes).filter((c) => c !== cat), (c) => S().envelopes[c]);
    return Math.max(0, inc - goalsMonthly() - others);
  }
  // Уменьшить лимит можно всегда, даже если сумма всё ещё больше дохода
  const limitErr = (cat, v) => { const max = maxLimitFor(cat); return v > max && v > (S().envelopes[cat] || 0) ? t('env.maxErr', M(max)) : ''; };

  EXT.sheets.env = function () {
    const c = ui().sheetData.cat;
    const td = today();
    const p = NZ.period(td, S().profile.payday);
    const e = NZ.envelopes(S(), td).find((x) => x.cat === c) || { cat: c, limit: 0, spent: 0, left: 0, ratio: 0 };
    const st = envState(e);
    const ops = NZ.spendIn(S().txs, p.start, NZ.addDays(td, 1)).filter((x) => x.cat === c).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const from = NZ.addMonths(NZ.ym(td), -2) + '-01';
    const hist = NZ.spendIn(S().txs, from, p.start).filter((x) => x.cat === c);
    const months = Math.max(1, new Set(hist.map((x) => NZ.ym(x.date))).size);
    const avg = NZ.sum(hist, (x) => -x.amount) / months;
    const err = ui().sheetData.err;
    return [NZ.catName(c), '<div class="env-in">' + envArt(e.limit ? e.left / e.limit : 0, st) + '<div class="grow"><span class="small muted">' + esc(t('env.leftL')) + '</span><b class="env-sum' + (st === 'over' ? ' neg' : '') + '">' + M(e.left) + '</b><span class="small muted">' + esc(e.limit ? t('env.spentOf', M(e.spent), M(e.limit)) : t('env.spent', M(e.spent))) + '</span>' + (st === 'almost' ? '<span class="small warn-t">' + esc(t(e.left ? 'env.almost' : 'env.gone')) + '</span>' : '') + '</div></div>' +
      '<form class="stack-10" data-form="env"><label class="field"><span>' + esc(t('env.limitL')) + '</span><input id="env-lim" inputmode="numeric" ' + (e.limit ? '' : 'data-autofocus ') + 'value="' + esc(grp(ui().sheetData.v != null ? ui().sheetData.v : S().envelopes[c])) + '" aria-invalid="' + !!err + '">' + (avg ? '<span class="hint">' + esc(t('env.limitHint', M(Math.round(avg / 100) * 100))) + '</span>' : '') + (err ? '<span class="err">' + esc(err) + '</span>' : '') + '</label><button class="btn btn-primary" type="submit">' + esc(t('c.save')) + '</button></form>' +
      '<section><h3 class="h4">' + esc(t('env.ops')) + '</h3>' + (ops.length ? '<ul class="list">' + ops.slice(0, 20).map(app().txRow).join('') + '</ul>' : '<p class="muted small">' + esc(t('env.noOps')) + '</p>') + '</section>' +
      (NZ.cat(c).custom ? btn('', 'catEdit', t('ucat.editBtn'), ' data-v="' + esc(c) + '"') : '') + btn('btn-danger-t', 'envRemove', t('env.remove'), ' data-v="' + esc(c) + '"')];
  };
  EXT.forms.env = function () {
    const c = ui().sheetData.cat;
    const v = num(document.getElementById('env-lim').value);
    const err = limitErr(c, v);
    if (err) { ui().sheetData.err = err; ui().sheetData.v = v; app().renderSheet(); document.getElementById('env-lim').focus(); return; }
    const before = app().snapshot();
    S().envelopes[c] = v; ui().sheet = null; NZ.save(S()); app().render(); app().toast(t('env.set'), app().restore(before));
  };
  EXT.sheets.envAdd = function () {
    const free = NZ.EXP_CATS.filter((c) => S().envelopes[c] == null);
    return [t('env.addCat'), NZ.catGrid(free, 'envPick', undefined, 'exp') + (Object.keys(S().envelopes).length ? '' : btn('btn-primary', 'envSuggest', t('env.suggest')))];
  };
  EXT.actions.envIncome = function () {
    app().go('profile');
    const el = document.querySelector('[data-ch="income"]');
    if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); }
  };

  /* ================= ЦЕЛИ ================= */
  // Путь к цели: одна кривая вверх. Длину меряем по точкам, поэтому отметка стоит ровно на своём проценте пути.
  const WAY = [[12, 116], [118, 114], [150, 40], [262, 32]];
  const wayPts = (function () {
    const out = []; let len = 0;
    for (let i = 0; i <= 160; i++) {
      const u = i / 160; const v = 1 - u;
      const p = [0, 1].map((a) => v * v * v * WAY[0][a] + 3 * v * v * u * WAY[1][a] + 3 * v * u * u * WAY[2][a] + u * u * u * WAY[3][a]);
      if (i) len += Math.hypot(p[0] - out[i - 1].x, p[1] - out[i - 1].y);
      out.push({ x: p[0], y: p[1], len });
    }
    return out;
  })();
  const wayD = (pts) => 'M' + pts.map((p) => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L');
  function goalArt(g, label) {
    const k = Math.min(1, Math.max(0, g.target ? g.saved / g.target : 0));
    const at = k * wayPts[wayPts.length - 1].len;
    const n = Math.max(1, wayPts.findIndex((p) => p.len >= at - 1e-6));
    const a = wayPts[n - 1]; const b = wayPts[n];
    const f = b.len > a.len ? Math.min(1, Math.max(0, (at - a.len) / (b.len - a.len))) : 0;
    const dot = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    return '<svg class="way' + (k >= 1 ? ' way-done' : '') + '" viewBox="0 0 320 128" data-k="' + k.toFixed(4) + '" ' + (label ? 'role="img" aria-label="' + esc(label) + '"' : 'aria-hidden="true"') + '>' +
      (k < 1 ? '<path class="way-rest" d="' + wayD([dot].concat(wayPts.slice(n))) + '"></path>' : '') + (k > 0 ? '<path class="way-go" d="' + wayD(wayPts.slice(0, n).concat([dot])) + '"></path>' : '') +
      '<circle class="way-end" cx="294" cy="26" r="21"></circle><svg class="way-ic" x="282" y="14" width="24" height="24" viewBox="0 0 24 24"><path d="' + NZ.ICONS[NZ.goalIcon(g.name)] + '"></path></svg>' +
      '<circle class="way-dot" cx="' + dot.x.toFixed(1) + '" cy="' + dot.y.toFixed(1) + '" r="7"></circle></svg>';
  }
  const longDate = (d) => NZ.fmtDate(d) + ' ' + d.slice(0, 4);
  function goalCard(g) {
    const td = today();
    const st = NZ.goalStatus(g, td);
    const late = g.deadline < td;
    const plan = late ? t('goal.late') : st.status === 'on' ? t('goal.planOn') : t(st.diffSum > 0 ? 'goal.planAhead' : 'goal.planBehind', M(Math.abs(st.diffSum)));
    const rows = [[t('goal.leftL'), M(g.target - g.saved)], [t('goal.monthL'), M(st.needMonthly)]].concat(late ? [] : [[t('goal.timeL'), t('c.months', st.monthsLeft)]]);
    const shift = g.monthly ? Math.ceil((g.target - g.saved) / g.monthly - st.monthsLeft) : 0;
    const last = (g.history || []).slice(-3).reverse();
    return '<article class="card goal"><div><h2 class="h3 goal-n">' + esc(g.name) + '</h2><span class="small muted">' + esc(t('goal.deadline') + ': ' + longDate(g.deadline)) + '</span></div>' + goalArt(g, g.name + ': ' + st.pct + '%') +
      '<div><b class="goal-v">' + M(g.saved) + '</b><span class="muted">' + esc(t('goal.of', M(g.target)) + ' · ' + st.pct + '%') + '</span></div>' +
      '<p class="goal-p ' + (late || st.status === 'behind' ? 'warn-t' : st.status === 'ahead' ? 'pos' : '') + '">' + esc(plan) + '</p>' +
      '<dl class="goal-f">' + rows.map(([l, v]) => '<div><dt>' + esc(l) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl>' +
      (!late && st.status === 'behind' && shift > 0 ? '<p class="small muted">' + esc(t('goal.twoWays', M(g.monthly), t('c.months', shift))) + '</p>' : '') +
      '<div class="row-gap">' + btn('btn-primary grow', 'goalAdd', t('goal.contribute'), ' data-v="' + esc(g.id) + '"') + btn('', 'goalEdit', t('c.edit'), ' data-v="' + esc(g.id) + '"') + '</div>' +
      (last.length ? '<div><h3 class="small muted goal-h">' + esc(t('goal.last')) + '</h3><ul class="goal-l">' + last.map((h) => '<li><span class="muted">' + esc(NZ.fmtDate(h.date)) + '</span><b>' + M(h.amount, { sign: true }) + '</b></li>').join('') + '</ul></div>' : '') + '</article>';
  }
  EXT.views.goals = function () {
    const goals = S().goals;
    const act = active();
    const done = goals.filter((g) => g.saved >= g.target);
    const monthly = goalsMonthly();
    const head = '<header class="page-head"><h1 class="h2">' + esc(t('goal.title')) + '</h1>' + btn('btn-sm', 'goalNew', t('goal.add')) + '</header>';
    if (!goals.length) return head + '<section class="card empty"><h2 class="h3">' + esc(t('goal.emptyT')) + '</h2><p class="muted">' + esc(t('goal.emptyS')) + '</p>' + btn('btn-primary', 'goalNew', t('goal.newT')) + '</section>';
    return head + (goals.length > 1 ? '<section class="env-top goal-total"><span class="muted">' + esc(t('goal.total')) + '</span><b class="env-sum">' + M(NZ.sum(goals, (g) => g.saved)) + '</b>' + (monthly ? '<span class="small muted">' + esc(t('goal.auto', M(monthly))) + '</span>' : '') + '</section>' : '') +
      (act.length ? '<div class="goal-grid">' + act.map(goalCard).join('') + '</div>' : '') +
      (done.length ? '<details class="card"' + (act.length ? '' : ' open') + '><summary class="h4">' + esc(t('goal.archive')) + ' · ' + done.length + '</summary><ul class="list">' + done.map((g) => '<li class="li"><span class="grow"><b>' + esc(g.name) + '</b></span><b>' + M(g.saved) + '</b></li>').join('') + '</ul></details>' : '');
  };
  EXT.sheets.goal = function () {
    const d = ui().sheetData;
    const g = d.id ? S().goals.find((x) => x.id === d.id) : null;
    const e = d.err || {};
    const v = Object.assign(g ? { name: g.name, target: g.target, saved: g.saved, monthly: g.monthly, dl: g.deadline.slice(0, 7) } : { name: '', target: '', saved: 0, monthly: '', dl: NZ.addMonths(NZ.ym(today()), 12) }, d.v);
    return [g ? t('goal.editT') : t('goal.newT'), '<form class="stack-14" data-form="goal"><label class="field"><span>' + esc(t('goal.name')) + '</span><input id="g-name" maxlength="60" data-autofocus value="' + esc(v.name) + '" placeholder="' + esc(t('goal.namePh')) + '" aria-invalid="' + !!e.name + '">' + (e.name ? '<span class="err">' + esc(e.name) + '</span>' : '') + '</label>' +
      '<div class="grid-2"><label class="field"><span>' + esc(t('goal.target')) + '</span><input id="g-target" inputmode="numeric" data-in="goalCalc" value="' + esc(grp(v.target)) + '" aria-invalid="' + !!e.target + '">' + (e.target ? '<span class="err">' + esc(e.target) + '</span>' : '') + '</label><label class="field"><span>' + esc(t('goal.saved')) + '</span><input id="g-saved" inputmode="numeric" data-in="goalCalc" value="' + esc(grp(v.saved) || '0') + '"></label></div>' +
      '<div class="grid-2"><label class="field"><span>' + esc(t('goal.deadline')) + '</span><input id="g-dl" type="month" data-ch="goalCalc" min="' + NZ.addMonths(NZ.ym(today()), 1) + '" value="' + esc(v.dl) + '"></label><label class="field"><span>' + esc(t('goal.monthly')) + '</span><input id="g-monthly" inputmode="numeric" value="' + esc(grp(v.monthly)) + '"><span class="hint" id="g-hint"></span></label></div>' +
      '<button class="btn btn-primary btn-lg" type="submit">' + esc(g ? t('c.save') : t('goal.create')) + '</button>' + (g ? btn('btn-danger-t', 'goalDel', t('goal.del'), ' data-v="' + esc(g.id) + '"') : '') + '</form>'];
  };
  EXT.sheets.goalAdd = function () {
    const g = S().goals.find((x) => x.id === ui().sheetData.id);
    if (!g) return ['', ''];
    const need = NZ.goalStatus(g, today()).needMonthly;
    const sugg = [need, 10000, 50000].filter((v, i, a) => v > 0 && a.indexOf(v) === i);
    return [g.name, '<form class="stack-14" data-form="goalAdd"><label class="field"><span>' + esc(t('goal.amount')) + '</span><input id="ga-amt" inputmode="numeric" data-autofocus value="' + grp(need) + '"></label><div class="row-gap wrap">' + sugg.map((v) => '<button type="button" class="chip-btn" data-a="gaSet" data-v="' + v + '">' + M(v) + '</button>').join('') + '</div><button class="btn btn-primary btn-lg" type="submit">' + esc(t('goal.contribute')) + '</button></form>'];
  };
  EXT.sheets.celebrate = function () {
    const g = S().goals.find((x) => x.id === ui().sheetData.id);
    if (!g) return [t('goal.celebT'), ''];
    return [t('goal.celebT'), '<div class="celebrate">' + goalArt(g) + '<p class="h3 center">' + esc(t('goal.celebS', g.name, M(g.saved))) + '</p>' + btn('btn-primary btn-lg', 'goalNew', t('goal.celebNew')) + '</div>'];
  };

  /* ================= СВОИ КАТЕГОРИИ ================= */
  // Лист поверх листа: закрыли — вернулись туда, откуда пришли (closeSheet в app.js смотрит sheetData.back)
  function openOver(name, data) {
    const u = ui();
    app().openSheet(name, Object.assign({}, data, { back: u.sheet ? { sheet: u.sheet, data: u.sheetData } : null }));
  }
  function backTo(b) { const u = ui(); u.sheet = b ? b.sheet : null; u.sheetData = b ? b.data : null; }
  const opsOf = (id) => S().txs.filter((x) => x.cat === id).length;
  const splitWords = (s) => { const seen = {}; return String(s || '').split(/[,;\n]+/).map((w) => w.trim().slice(0, 40)).filter((w) => /[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(w) && !seen[w.toLowerCase()] && (seen[w.toLowerCase()] = 1)).slice(0, 20); };

  EXT.actions.catNew = function (el) {
    const kind = el.dataset.kind === 'inc' ? 'inc' : 'exp';
    const used = NZ.userCats().map((c) => c.color);
    openOver('ucat', { kind, act: el.dataset.act || '', v: { name: '', icon: kind === 'inc' ? 'coins' : NZ.PICK_ICONS[0], color: NZ.PICK_COLORS.find((c) => !used.includes(c)) || NZ.PICK_COLORS[0], limit: '', words: '' } });
  };
  EXT.actions.catEdit = function (el) {
    const c = S().cats.find((x) => x.id === el.dataset.v);
    if (c) openOver('ucat', { id: c.id, kind: c.kind, v: { name: c.name, icon: NZ.cat(c.id).icon, color: NZ.cat(c.id).color, words: (c.words || []).join(', ') } });
  };
  EXT.actions.catList = function () { openOver('ucats', {}); };
  EXT.sheets.ucats = function () {
    const part = (kind) => {
      const list = S().cats.filter((c) => (c.kind === 'inc') === (kind === 'inc'));
      return list.length ? '<section><h3 class="small muted">' + esc(t('ucat.' + kind)) + '</h3><ul class="list">' + list.map((c) => '<li><button type="button" class="li li-btn" data-a="catEdit" data-v="' + esc(c.id) + '">' + NZ.catIcon(c.id, 20) + '<span class="grow"><b>' + esc(NZ.catName(c.id)) + '</b>' + ((c.words || []).length ? '<span class="small muted">' + esc(c.words.join(', ')) + '</span>' : '') + '</span>' + icon('chev', 16) + '</button></li>').join('') + '</ul></section>' : '';
    };
    return [t('ucat.list'), part('exp') + part('inc')];
  };
  EXT.sheets.ucat = function () {
    const d = ui().sheetData; const v = d.v; const e = d.err || {};
    const pick = (f, list, html, names) => list.map((x, i) => '<button type="button" class="pick" data-a="catPick" data-f="' + f + '" data-v="' + x + '" aria-pressed="' + (v[f] === x) + '" aria-label="' + esc(names[i] || x) + '">' + html(x) + '</button>').join('');
    const err = (f) => (e[f] ? '<span class="err">' + esc(e[f]) + '</span>' : '');
    return [t(d.id ? 'ucat.editT' : d.kind === 'inc' ? 'ucat.newInc' : 'ucat.newT'), '<form class="stack-14" data-form="ucat"><label class="field"><span>' + esc(t('ucat.name')) + '</span><span class="ucat-n"><span class="cat-ic" style="--c:' + v.color + '" aria-hidden="true">' + icon(v.icon, 24) + '</span><input id="uc-name" data-in="ucat" data-f="name" maxlength="24" autocomplete="off" ' + (v.name ? '' : 'data-autofocus ') + 'value="' + esc(v.name) + '" placeholder="' + esc(t(d.kind === 'inc' ? 'ucat.namePhInc' : 'ucat.namePh')) + '" aria-invalid="' + !!e.name + '"></span>' + err('name') + '</label>' +
      '<fieldset class="field"><legend>' + esc(t('ucat.icon')) + '</legend><div class="picks">' + pick('icon', NZ.PICK_ICONS, (x) => icon(x, 22), t('ucat.icons')) + '</div></fieldset>' +
      '<fieldset class="field"><legend>' + esc(t('ucat.color')) + '</legend><div class="picks picks-c">' + pick('color', NZ.PICK_COLORS, (x) => '<i style="background:' + x + '"></i>', t('ucat.colors')) + '</div></fieldset>' +
      (d.kind === 'exp' ? '<label class="field"><span>' + esc(t('ucat.words')) + '</span><input id="uc-words" data-in="ucat" data-f="words" autocomplete="off" value="' + esc(v.words) + '" placeholder="Anytime"><span class="hint">' + esc(t('ucat.wordsHint')) + '</span></label>' : '') +
      (d.kind === 'exp' && !d.id ? '<label class="field"><span>' + esc(t('ucat.limit')) + '</span><input id="uc-limit" data-in="ucat" data-f="limit" inputmode="numeric" value="' + esc(v.limit) + '" aria-invalid="' + !!e.limit + '">' + err('limit') + '</label>' : '') +
      '<button class="btn btn-primary btn-lg" type="submit">' + esc(t(d.id ? 'c.save' : 'ucat.create')) + '</button>' + (d.id ? btn('btn-danger-t', 'catDel', t('ucat.del'), ' data-v="' + esc(d.id) + '"') : '') + '</form>'];
  };
  EXT.input.ucat = function (el) { ui().sheetData.v[el.dataset.f] = el.value; };
  EXT.actions.catPick = function (el) {
    const f = el.dataset.f; const x = el.dataset.v;
    ui().sheetData.v[f] = x; app().renderSheet();
    const b = document.querySelector('.pick[data-f="' + f + '"][data-v="' + x + '"]'); if (b) b.focus({ preventScroll: true });
  };
  EXT.forms.ucat = function () {
    const d = ui().sheetData; const v = d.v;
    const name = v.name.replace(/\s+/g, ' ').trim();
    const limit = num(v.limit);
    const ids = d.kind === 'inc' ? NZ.INC_CATS : NZ.EXP_CATS;
    const err = {};
    if (!name) err.name = t('ucat.errName');
    else if (ids.some((c) => c !== d.id && NZ.catName(c).toLowerCase() === name.toLowerCase())) err.name = t('ucat.errDup');
    if (limit) { const m = limitErr('', limit); if (m) err.limit = m; }
    if (Object.keys(err).length) { d.err = err; app().renderSheet(); document.getElementById(err.name ? 'uc-name' : 'uc-limit').focus(); return; }
    const before = app().snapshot();
    const f = { name: name.slice(0, 24), icon: v.icon, color: v.color, words: d.kind === 'exp' ? splitWords(v.words) : [] };
    let c = d.id && S().cats.find((x) => x.id === d.id);
    if (c) Object.assign(c, f); else { c = Object.assign({ id: 'c_' + NZ.uid(), kind: d.kind }, f); S().cats.push(c); }
    if (limit) S().envelopes[c.id] = limit;
    NZ.save(S());
    // Назад, откуда пришли: новую категорию сразу выбираем той же кнопкой, что и в сетке
    backTo(d.back);
    let msg = '';
    if (d.id) msg = t('c.saved');
    else if (d.act === 'envPick' && limit) { ui().sheet = null; msg = t('env.set'); }
    else if (d.act) (app().A[d.act] || EXT.actions[d.act])({ dataset: { v: c.id } });
    else msg = t('c.saved');
    if (NZ.catCandidates(S(), c).length) openOver('ucatMove', { id: c.id });
    app().render();
    if (msg) app().toast(msg, app().restore(before));
  };
  // «Найдено 6 операций Anytime. Перенести?»
  EXT.sheets.ucatMove = function () {
    const c = S().cats.find((x) => x.id === ui().sheetData.id);
    const list = c ? NZ.catCandidates(S(), c) : [];
    if (!list.length) return [t('ucat.moveT'), '<p>' + esc(t('ucat.moveNone')) + '</p>'];
    const rows = list.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);
    return [t('ucat.moveT'), '<p>' + esc(t('ucat.moveQ', list.length, c.words.join(', '))) + '</p><ul class="list">' + rows.map((x) => '<li class="li">' + NZ.catIcon(NZ.txCat(x).id, 18) + '<span class="grow"><b>' + esc(x.merchant) + '</b><span class="small muted">' + esc(NZ.fmtDate(x.date) + ' · ' + NZ.txCatName(x)) + '</span></span><b>' + M(x.amount, { sign: true }) + '</b></li>').join('') + '</ul>' +
      (list.length > rows.length ? '<p class="small muted">' + esc(t('ucat.more', list.length - rows.length)) + '</p>' : '') +
      '<div class="row-gap"><button type="button" class="btn grow" data-a="closeSheet">' + esc(t('ucat.moveNo')) + '</button><button type="button" class="btn btn-primary grow" data-a="catMoveYes" data-autofocus>' + esc(t('ucat.moveYes')) + '</button></div>'];
  };
  EXT.actions.catMoveYes = function () {
    const d = ui().sheetData;
    const c = S().cats.find((x) => x.id === d.id);
    const list = c ? NZ.catCandidates(S(), c) : [];
    const before = app().snapshot();
    list.forEach((x) => {
      x.cat = c.id; x.confidence = 1;
      const k = NZ.merchantKey(x.raw); // старое правило для этого магазина вернуло бы новые операции обратно
      if (S().rules[k] && S().rules[k] !== c.id) S().rules[k] = c.id;
    });
    backTo(d.back);
    NZ.save(S()); app().render();
    if (list.length) app().toast(t('ucat.moved', t('c.ops', list.length), NZ.catName(c.id)), app().restore(before));
  };
  EXT.actions.catDel = function (el) {
    const id = el.dataset.v; const c = S().cats.find((x) => x.id === id);
    if (!c) return;
    const inc = c.kind === 'inc'; const n = opsOf(id);
    const text = [n ? t('ucat.delOps', t('c.ops', n), NZ.catName(inc ? 'other_in' : 'other')) : '', S().envelopes[id] != null ? t('ucat.delEnv') : ''].filter(Boolean).join(' ') || t('ucat.delNone');
    let back = ui().sheetData.back;
    openOver('confirm', { title: t('ucat.delT', c.name), text, yes: t('c.del'), fn() {
      const before = app().snapshot();
      NZ.removeCat(S(), id);
      const a = ui().add;
      if (a && a.cat === id) a.cat = inc ? 'salary' : 'groceries';
      while (back && ((back.sheet === 'env' && back.data.cat === id) || (back.sheet === 'ucats' && !S().cats.length))) back = back.data.back;
      backTo(back);
      NZ.save(S()); app().toast(t('ucat.delDone'), app().restore(before));
    } });
  };
})();
