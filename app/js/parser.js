/* NUMMAZA — разбор выписок: PDF (в первую очередь Kaspi Gold) и CSV.
   Всё происходит на устройстве, файл никуда не отправляется. */
(function () {
  'use strict';
  const NZ = window.NZ;

  // Слова, которыми банк помечает тип операции (рус., каз. и англ. выписки)
  const OPS = [
    ['Покупка', 'buy'], ['Покупки', 'buy'], ['Сатып алу', 'buy'], ['Сатып алулар', 'buy'], ['Оплата', 'buy'], ['Платеж', 'buy'], ['Платёж', 'buy'], ['Платежи', 'buy'], ['Төлем', 'buy'], ['Төлемдер', 'buy'],
    ['Перевод', 'transfer'], ['Переводы', 'transfer'], ['Аударым', 'transfer'], ['Аударымдар', 'transfer'],
    ['Пополнение', 'topup'], ['Пополнения', 'topup'], ['Толықтыру', 'topup'], ['Толықтырулар', 'topup'],
    ['Снятие', 'cash'], ['Снятия', 'cash'], ['Ақша алу', 'cash'], ['Ақшаны шешу', 'cash'], ['Ақша шешу', 'cash'], ['Қолма-қол ақша алу', 'cash'], ['Шешіп алу', 'cash'],
    ['Разное', 'misc'], ['Әртүрлі', 'misc'], ['Басқа', 'misc'], ['Басқалар', 'misc'], ['Өзге', 'misc'],
    ['Purchase', 'buy'], ['Purchases', 'buy'], ['Payment', 'buy'], ['Payments', 'buy'], ['Transfer', 'transfer'], ['Transfers', 'transfer'],
    ['Replenishment', 'topup'], ['Replenishments', 'topup'], ['Top-up', 'topup'], ['Top-ups', 'topup'], ['Withdrawal', 'cash'], ['Withdrawals', 'cash'], ['Cash withdrawal', 'cash'], ['Cash withdrawals', 'cash'],
    ['Others', 'misc'], ['Other', 'misc'], ['Miscellaneous', 'misc']
  ];
  // Длинные слова раньше коротких: «Покупки» не должно найтись как «Покупк…», «Transfers» — как «Transfer»
  const opAlt = (list) => list.map((o) => o[0]).sort((a, b) => b.length - a.length).map((w) => w.replace(/\s+/g, '\\s+')).join('|');
  const OP_RE = new RegExp('^(' + opAlt(OPS) + ')(?=[\\s.,:;]|$)[.,:;]?\\s*(.*)$', 'i');
  const opKind = (word) => { const w = word.replace(/\s+/g, ' ').toLowerCase(); const f = OPS.find((o) => o[0].toLowerCase() === w); return f ? f[1] : 'misc'; };

  const SP = '[\\s\\u00a0\\u202f\\u2009]';
  const SIGN = '[+\\-\\u2212\\u2013\\u2014]';
  // 2650 | 2 650,00 | 2,650.00 | 2.650,00; после числа не может идти ещё одна цифра
  const NUM = '(?:\\d{1,3}(?:' + SP + '\\d{3})+|\\d{1,3}(?:,\\d{3})+|\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:[.,]\\d{1,2})?(?![\\d]|[.,]\\d)';
  // Знак тенге, в том числе испорченный шрифтом: «Т», «T», «〒», «�», знак из частной области Юникода
  const CUR = '(?:₸|〒|₮|KZT|тенге|теңге|тг\\.?|в‚ё|[\\ufffd\\ue000-\\uf8ff□▯¤]|[ТTҬŦ](?=[\\s,;+\\-\\u2212]|$)|\\?(?=\\s|$))';
  const DATE = '(?:\\d{2}[./]\\d{2}[./](?:\\d{4}|\\d{2})|\\d{4}-\\d{2}-\\d{2})(?!\\d)';
  // 05.10.24  - 2 650,00 ₸  Покупка  MAGNUM ... (не период «01.09.24 - 05.10.24»)
  const ROW_RE = new RegExp('^(' + DATE + ')' + SP + '+(' + SIGN + ')' + SP + '*(?!' + DATE + ')(?:' + CUR + SP + '*)?(' + NUM + ')' + SP + '*(?:' + CUR + ')?' + SP + '*(.*)$', 'i');

  NZ.parseAmount = function (s) {
    const clean = String(s).replace(/[\s   ₸]|KZT|тг\.?/g, '').replace(/[−–]/g, '-');
    // «1.234,56», «1,234.56», «1234,56» и «1.234.567» (точка между тройками — не копейки)
    let n = clean;
    if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(n)) n = n.replace(/\./g, '');
    else if (/,\d{1,2}$/.test(n)) n = n.replace(/\./g, '').replace(',', '.');
    else n = n.replace(/,/g, '');
    const v = parseFloat(n);
    return isNaN(v) ? null : v;
  };
  NZ.parseDate = function (s) {
    let m = /^(\d{2})\.(\d{2})\.(\d{2,4})$/.exec(s.trim());
    if (m) { let y = +m[3]; if (y < 100) y += 2000; return y + '-' + m[2] + '-' + m[1]; }
    m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = /^(\d{2})\/(\d{2})\/(\d{4}|\d{2})$/.exec(s.trim());
    if (m) return (m[3].length === 2 ? '20' : '') + m[3] + '-' + m[2] + '-' + m[1];
    return null;
  };

  // Определяем категорию и «свой ли это перевод»
  NZ.classify = function (raw, op, amount, rules) {
    const text = String(raw || '');
    const low = text.toLowerCase();
    const key = NZ.merchantKey(text);
    const merchant = text.replace(/^(в|с|на|от|to|from)\s+/i, '').replace(/\s{2,}/g, ' ').trim().slice(0, 48) || '—';
    if (/kaspi\s*депозит|с\s*депозит|на\s*депозит|депозиттен|депозитке|между\s*своими|со\s*своего|на\s*свой|own\s*account|kaspi\s*gold\s*→|с\s*kaspi\s*gold|на\s*kaspi\s*gold/i.test(low)) {
      return { cat: amount > 0 ? 'transfer_in' : 'transfers', own: true, merchant, confidence: 0.95 };
    }
    if (rules && rules[key]) return { cat: rules[key], own: false, merchant, confidence: 1 };
    // Слова из своих категорий важнее встроенных правил, но правило пользователя ещё важнее
    const own = NZ.catMatch ? NZ.catMatch(text, amount > 0 ? 'inc' : 'exp') : null;
    if (own) return { cat: own, own: false, merchant, confidence: 0.95 };
    if (amount > 0) {
      if (/зарплат|заработн|жалақы|еңбекақы|salary|payroll|аванс/i.test(low)) return { cat: 'salary', own: false, merchant, confidence: 0.9 };
      if (/кэшбэк|кешбэк|cashback|бонус/i.test(low)) return { cat: 'cashback', own: false, merchant, confidence: 0.9 };
      if (/возврат|қайтару|refund/i.test(low)) return { cat: 'refund', own: false, merchant, confidence: 0.9 };
      if (op === 'transfer' || op === 'topup') return { cat: 'transfer_in', own: false, merchant, confidence: 0.7 };
      return { cat: 'other_in', own: false, merchant, confidence: 0.5 };
    }
    for (const [re, cat] of NZ.MERCHANT_RULES) if (re.test(text)) return { cat, own: false, merchant, confidence: 0.9 };
    if (op === 'transfer') return { cat: 'transfers', own: false, merchant, confidence: 0.75 };
    if (op === 'cash') return { cat: 'other', own: false, merchant, confidence: 0.6 };
    return { cat: 'other', own: false, merchant, confidence: 0.4 };
  };

  NZ.makeTx = function (date, amount, raw, op, source, rules) {
    const c = NZ.classify(raw, op, amount, rules);
    return { id: NZ.uid(), date, amount: Math.round(amount), raw: String(raw || '').trim(), op, cat: c.cat, own: c.own, merchant: c.merchant, confidence: c.confidence, source };
  };

  /* ---------- Разбор строк текста выписки ---------- */
  const W = '(?=[\\s:.,]|$)';
  // Остатки и итоги: «Доступно на 05.10.24 + 12 345 ₸» — не операция
  const BALANCE = '(?:доступно|доступный|остаток|баланс|итого|всего|қолжетімді|қалдық|қалдығы|барлығы|жиыны|available|balance|opening\\s+balance|closing\\s+balance)' + W;
  const BALANCE_RE = new RegExp('^' + BALANCE, 'i');
  const BALANCE_AFTER_DATE = new RegExp('^(?:' + SIGN + SP + '*)?(?:(?:г\\.?|ж\\.?|жылғы|күні|күнге|күнгі)' + SP + '+)*' + BALANCE, 'i');
  const HEAD_WORD = '(?:дата|күні|date|сумма|сома|сомасы|amount|операция|transaction|operation|детали|details|толығырақ|мәліметтер|описание|description|сипаттама)';
  const HEAD_RE = new RegExp('^(?:' + HEAD_WORD + '(?:[\\s:|]+|$))+$', 'i');
  const PAGE_RE = /^(страница|стр\.|бет|page)(?=\s|$|:)|^\d+\s*(из|\/|of)\s*\d+$|^(дата|күні|date|сумма|total)(?=\s|$|:)/i;
  // Подвал и сноски банка: не продолжение описания
  const FOOT_RE = /^(за\s+период|for\s+the\s+period)|сумма\s+заблокирован|сома\s+бұғатталған|amount\s+is\s+blocked|kaspi\s*bank[»"”]?\s*,|kaspi\.kz\s*$|(^|\s)(БИК|BIC|БСК|IBAN)(\s|:|$)/i;
  const AMT = new RegExp('(^|[\\s,;])(' + SIGN + ')?' + SP + '*(' + CUR + ')?' + SP + '*(' + SIGN + ')?' + SP + '*(' + NUM + ')' + SP + '*(' + CUR + ')?(?=[\\s,;]|$)', 'gi');
  const PERIOD_RE = new RegExp('^' + DATE + SP + '*' + SIGN + SP + '*' + DATE, 'i');
  const DATE_AT = new RegExp('^(' + DATE + ')[\\s,;]*', 'i');
  const OP_SUM_RE = new RegExp('^(?:' + opAlt(OPS) + ')[\\s:]*' + SIGN + '?\\s*(?:' + CUR + ')?\\s*' + NUM + '\\s*(?:' + CUR + ')?$', 'i');

  // Суммы в строке: [{sign, value, start, end}]. Голое целое число суммой не считаем (это может быть часть названия)
  function amounts(s) {
    const out = []; let m;
    AMT.lastIndex = 0;
    while ((m = AMT.exec(s))) {
      const sign = m[2] || m[4];
      const alone = s.slice(0, m.index).trim() === '' && s.slice(AMT.lastIndex).trim() === '';
      if (m[3] || m[6] || /[.,]\d{2}$/.test(m[5]) || (sign && alone)) out.push({ sign: sign ? (sign === '+' ? 1 : -1) : 0, value: NZ.parseAmount(m[5]), start: m.index + m[1].length, end: AMT.lastIndex });
      else AMT.lastIndex = m.index + m[1].length + ((m[0].slice(m[1].length).match(/^\D*\d+/) || [m[0]])[0].length);
    }
    return out;
  }
  // Слово операции в начале описания; один-три знака, не похожих на слово, перед ним — остаток испорченного «₸»
  function takeOp(text) {
    let rest = text.trim();
    let om = OP_RE.exec(rest);
    if (!om) { const cut = rest.replace(/^(?:[^\p{L}\d]{1,3}|\S)\s+/u, ''); if (cut !== rest) om = OP_RE.exec(cut); }
    return om ? { op: opKind(om[1]), found: true, raw: om[2].trim() } : { op: 'misc', found: false, raw: rest };
  }
  // «М А Г Н У М» → «МАГНУМ» (на случай, если в PDF нет ширины букв); два пробела — граница слов
  function unspace(line) {
    const p = line.trim().split(/\s+/);
    if (p.length < 6 || p.filter((x) => x.length === 1).length < p.length * 0.8) return line;
    return line.trim().split(/\s{2,}/).map((w) => w.replace(/\s/g, '')).join(' ');
  }

  // Обычная выписка: «дата  ± сумма  операция  детали» в одной строке
  function rowsPass(lines) {
    const txs = []; let last = null;
    lines.forEach((l) => {
      const m = ROW_RE.exec(l);
      if (m) {
        const date = NZ.parseDate(m[1]); const amt = NZ.parseAmount(m[3]);
        if (!date || amt === null) return;
        const o = takeOp(m[4]);
        if (BALANCE_RE.test(o.raw)) { last = null; return; }
        last = { date, amount: (m[2] === '+' ? 1 : -1) * amt, raw: o.raw, op: o.op };
        txs.push(last);
      } else if (last && canContinue(l)) {
        // Перенос длинного описания на следующую строку
        if (last.raw.length < 60) last.raw = (last.raw + ' ' + l).trim();
      } else if (BALANCE_RE.test(l)) last = null; // дальше шапка или итоги, а не описание
    });
    return txs;
  }
  const canContinue = (l) => l.length < 80 && !BALANCE_RE.test(l) && !HEAD_RE.test(l) && !PAGE_RE.test(l) && !FOOT_RE.test(l) && !OP_SUM_RE.test(l) && !DATE_AT.test(l);

  // Запасной проход: дата, сумма и операция могут стоять в любом порядке и на разных строках
  function loosePass(lines) {
    const bare = (l) => { const a = amounts(l); return a.length === 1 && !(l.slice(0, a[0].start) + l.slice(a[0].end)).trim(); };
    // Остатки, итоги, шапка и подвал. Их дата и сумма могут стоять на следующих строках
    const src = []; let eat = 0;
    lines.forEach((l) => {
      if (eat > 0 && (bare(l) || (DATE_AT.test(l) && !l.replace(DATE_AT, '')))) { eat = bare(l) ? 0 : eat - 1; src.push(''); return; }
      eat = 0;
      if (BALANCE_RE.test(l) || BALANCE_AFTER_DATE.test(l.replace(DATE_AT, ''))) { eat = amounts(l).length ? 0 : 2; src.push(null); return; }
      if (PERIOD_RE.test(l) || OP_SUM_RE.test(l) && !src.some((x) => x && DATE_AT.test(x))) { src.push(null); return; }
      src.push(HEAD_RE.test(l) || PAGE_RE.test(l) || FOOT_RE.test(l) ? '' : l);
    });
    // Сумма стоит строкой выше даты — меняем их местами
    const firstDate = src.findIndex((l) => l && DATE_AT.test(l));
    if (firstDate > 0 && src[firstDate - 1] && bare(src[firstDate - 1]) && !amounts(src[firstDate].replace(DATE_AT, '')).length) {
      for (let i = 1; i < src.length; i++) if (src[i] && src[i - 1] && DATE_AT.test(src[i]) && bare(src[i - 1])) { const x = src[i]; src[i] = src[i - 1]; src[i - 1] = x; }
    }
    const recs = []; let cur = null;
    src.forEach((l) => {
      if (l === null) { cur = null; return; }
      if (!l) return;
      const dm = DATE_AT.exec(l);
      let rest = l;
      if (dm) {
        rest = l.slice(dm[0].length);
        // Вторая дата (дата обработки) на отдельной строке сразу после первой
        if (cur && cur.dates === 1 && cur.amt === null && !cur.text && !cur.lines && NZ.parseDate(dm[1])) cur.dates = 2;
        else { cur = { date: NZ.parseDate(dm[1]), dates: 1, amt: null, sign: 0, text: '', lines: 0 }; recs.push(cur); }
        const d2 = DATE_AT.exec(rest);
        if (d2) { cur.dates = 2; rest = rest.slice(d2[0].length); }
        rest = rest.replace(/^\d{1,2}:\d{2}(:\d{2})?(?=\s|$)[\s,;]*/, '');
      }
      if (!cur || !rest.trim()) return;
      if (cur.amt === null) {
        const a = amounts(rest);
        const hit = a.find((x) => x.sign) || a[0];
        if (hit) {
          cur.amt = hit.value; cur.sign = hit.sign;
          // Остальные суммы в этой строке — комиссия и остаток, в описание их не берём
          a.slice().reverse().forEach((x) => { rest = rest.slice(0, x.start) + ' ' + rest.slice(x.end); });
        }
      } else if (!dm && (!canContinue(rest) || bare(rest) || cur.text.length >= 60)) return;
      const add = rest.replace(/\s+/g, ' ').replace(/^[\s,;]+|[\s,;]+$/g, '');
      if (!dm) cur.lines++;
      if (add) cur.text = (cur.text + ' ' + add).trim();
    });
    return recs.map((r) => {
      if (!r.date || !r.amt) return null;
      const o = takeOp(r.text);
      // Без знака, без операции и без второй даты это, скорее всего, реквизит из шапки
      if (!r.sign && !o.found && r.dates < 2) return null;
      const plus = o.op === 'topup' || /возврат|қайтар|refund|зачислен|поступлен|зарплат|жалақы|salary/i.test(r.text);
      return { date: r.date, amount: (r.sign || (plus ? 1 : -1)) * r.amt, raw: o.raw, op: o.op, guess: !r.sign };
    }).filter(Boolean);
  }

  NZ.parseLines = function (lines, rules) {
    const norm = (l) => l.replace(/[\u0000-\u001f\u200b-\u200f\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
    const clean = lines.map(norm).filter(Boolean);
    const joined = clean.join(' ');
    let txs = rowsPass(clean);
    // Запасной проход — только когда обычный ничего не нашёл
    if (!txs.length) {
      const fixed = lines.map((l) => norm(unspace(l)).replace(/(\d) ?([.,]) (\d{2})(?!\d)/g, '$1$2$3').replace(/(\d) ([.,]\d{2})(?!\d)/g, '$1$2')).filter(Boolean);
      txs = rowsPass(fixed);
      if (!txs.length) txs = loosePass(fixed);
    }
    const bank = /kaspi/i.test(joined) ? 'Kaspi' : /halyk/i.test(joined) ? 'Halyk' : /freedom/i.test(joined) ? 'Freedom' : null;
    return { bank, txs: txs.map((t) => { const x = NZ.makeTx(t.date, t.amount, t.raw, t.op, 'statement', rules); if (t.guess && !x.own) x.confidence = Math.min(x.confidence, 0.6); return x; }) };
  };

  // Тип файла по содержимому, а не по имени: 'pdf' | 'text' | 'bin'
  NZ.fileKind = function (bytes) {
    const n = Math.min(bytes.length, 1024);
    let head = '';
    for (let i = 0; i < n; i++) head += String.fromCharCode(bytes[i]);
    if (head.includes('%PDF')) return 'pdf';
    return /[\u0000-\u0008\u000e-\u001a]/.test(head) ? 'bin' : 'text';
  };
  // CSV бывает в UTF-8 и в кодировке Windows
  NZ.fileText = function (bytes) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { return new TextDecoder('windows-1251').decode(bytes); }
  };

  // Куски текста pdf.js → строки. Пробел ставим там, где между кусками есть настоящий промежуток
  NZ.itemsToLines = function (items) {
    const rows = [];
    items.forEach((it) => {
      if (!it.str) return;
      const tr = it.transform;
      const h = it.height || Math.hypot(tr[2], tr[3]) || 10;
      const blank = !it.str.trim();
      let row = null; let best = Infinity;
      rows.forEach((r) => { const d = Math.abs(r.y - tr[5]); if (d < Math.max(2, Math.min(r.h, h) * 0.4) && d < best) { best = d; row = r; } });
      if (!row) { if (blank) return; row = { y: tr[5], h, items: [] }; rows.push(row); }
      row.items.push({ x: tr[4], w: it.width || 0, h, s: it.str, blank });
    });
    return rows.sort((a, b) => b.y - a.y).map((r) => {
      let out = ''; let prev = null; let space = false;
      r.items.sort((a, b) => a.x - b.x).forEach((i) => {
        if (i.blank) { space = true; return; }
        if (prev) {
          const gap = i.x - (prev.x + prev.w);
          if (space || !prev.w || gap > Math.min(prev.h, i.h) * 0.18) out += ' ';
        }
        out += i.s; prev = i; space = false;
      });
      return out;
    });
  };

  // PDF → строки (через pdf.js, на устройстве)
  NZ.pdfLines = async function (buf) {
    const lib = window.pdfjsLib;
    if (!lib) throw new Error('nopdf');
    const doc = await lib.getDocument({ data: buf, isEvalSupported: false, disableFontFace: true }).promise;
    const lines = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      NZ.itemsToLines((await page.getTextContent()).items).forEach((l) => lines.push(l));
    }
    return lines;
  };
  // Скан или скриншот: текста нет совсем или только пара знаков
  NZ.hasText = (lines) => lines.join('').replace(/\s/g, '').length >= 20;

  // CSV: ищем колонки «дата», «сумма» (или «приход/расход»), «описание»
  NZ.parseCsv = function (text, rules) {
    const first = text.split(/\r?\n/)[0] || '';
    const delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : first.includes('\t') ? '\t' : ',';
    const rows = [];
    let cur = ['']; let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"' && text[i + 1] === '"') { cur[cur.length - 1] += '"'; i++; } else if (ch === '"') q = false; else cur[cur.length - 1] += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) cur.push('');
      else if (ch === '\n') { rows.push(cur); cur = ['']; }
      else if (ch !== '\r') cur[cur.length - 1] += ch;
    }
    if (cur.length > 1 || cur[0]) rows.push(cur);
    if (rows.length < 2) return { bank: null, txs: [] };
    const head = rows[0].map((h) => h.toLowerCase().trim());
    const find = (re) => head.findIndex((h) => re.test(h));
    const iDate = find(/дата|күні|date/);
    const iAmt = find(/^сумма|сома|amount|sum$/);
    const iIn = find(/приход|кіріс|credit|income/);
    const iOut = find(/расход|шығыс|debit|expense/);
    const iDesc = find(/описан|детал|операц|назнач|сипат|description|details|merchant|payee/);
    const iOp = find(/^операция|^тип|type|операция түрі/);
    if (iDate < 0 || (iAmt < 0 && iIn < 0 && iOut < 0)) return { bank: null, txs: [] };
    const txs = [];
    rows.slice(1).forEach((r) => {
      const date = NZ.parseDate(r[iDate] || '');
      if (!date) return;
      let amt = null;
      if (iAmt >= 0) amt = NZ.parseAmount(r[iAmt] || '');
      else { const a = NZ.parseAmount(r[iIn] || '') || 0; const b = NZ.parseAmount(r[iOut] || '') || 0; amt = a - Math.abs(b); }
      if (amt === null || amt === 0) return;
      const desc = (iDesc >= 0 ? r[iDesc] : r.filter((_, k) => k !== iDate && k !== iAmt).join(' ')) || '';
      const op = iOp >= 0 ? opKind((r[iOp] || '').trim()) : 'misc';
      txs.push(NZ.makeTx(date, amt, desc, op, 'statement', rules));
    });
    return { bank: /kaspi/i.test(text) ? 'Kaspi' : null, txs };
  };

  /* ---------- Уведомления банков (Android) ----------
     Приходят из BankNotificationService: { pkg, title, text, time }.
     Форматы примерные, например Kaspi: «Покупка 2 500 ₸ MAGNUM. Доступно 45 000 ₸»,
     «Вам перевели 5 000 ₸ от Айгерим Б.». Перед релизом сверить с настоящими уведомлениями. */
  const PUSH_AMT = new RegExp('([+\\-\\u2212]?)' + SP + '*((?:\\d{1,3}(?:' + SP + '\\d{3})+|\\d+)(?:[.,]\\d{1,2})?)' + SP + '*(?:₸|KZT|тг\\.?|тенге|теңге)', 'i');
  const PUSH_BALANCE = new RegExp('(доступно|остаток|баланс|қолжетімді|қалдық|available|balance)[:\\s]*[\\d\\s\\u00a0\\u202f.,]+' + SP + '*(₸|KZT|тг\\.?)?', 'gi');
  const PUSH_SKIP = /одноразов|код\s*(подтвержд|для|:)|растау\s*коды|verification\s*code|\botp\b|отклонен|отклонён|не\s*прош|недостаточно|қабылданбады|declined|insufficient/i;
  const PUSH_IN = /возврат|қайтар|refund|зачисл|поступ|получен|пополнен|вам\s*перев|сізге|түсті|кіріс|толықтыр|received|credited|incoming|top-?up/i;
  const PUSH_OP = new RegExp('(' + opAlt(OPS.filter((o) => o[1] !== 'misc')) + ')', 'i');
  const BANK_PKG = [[/kaspi/, 'Kaspi'], [/halyk/, 'Halyk'], [/freedom|ffin/, 'Freedom'], [/jusan/, 'Jusan'], [/bcc/, 'BCC'], [/forte/, 'Forte'], [/homecredit/, 'Home Credit'], [/eubank/, 'Евразийский'], [/altyn/, 'Altyn'], [/otbasy/, 'Otbasy'], [/bereke/, 'Bereke']];
  NZ.pushBank = (pkg) => { const p = String(pkg || '').toLowerCase(); const f = BANK_PKG.find((b) => b[0].test(p)); return f ? f[1] : 'Bank'; };

  NZ.parsePush = function (n, rules) {
    if (!n || !n.time) return null;
    const full = (String(n.title || '') + '. ' + String(n.text || '')).replace(/\s+/g, ' ').trim();
    if (PUSH_SKIP.test(full)) return null;
    const body = full.replace(PUSH_BALANCE, ' ');
    const m = PUSH_AMT.exec(body);
    if (!m) return null;
    const amt = NZ.parseAmount(m[2]);
    if (!amt) return null;
    const om = PUSH_OP.exec(body);
    let op = om ? opKind(om[1]) : 'misc';
    // «Покупка … зачислено 25 бонусов» — всё равно трата; «Возврат покупки» — доход
    const income = m[1] === '+' || (PUSH_IN.test(body) && !(op === 'buy' && !/возврат|қайтар|refund/i.test(body)));
    if (income && op === 'misc') op = 'topup';
    // Описание: текст после суммы до точки; если там пусто — текст перед суммой без слова операции
    const clean = (s) => s.replace(/(kaspi\s*gold|карт[аеуы]?\s*\*+\s*\d+|\*\d{4})/gi, ' ').replace(/^[\s.,:;—–-]+|[\s.,:;—–-]+$/g, '').replace(/\s{2,}/g, ' ').trim();
    let raw = clean((body.slice(m.index + m[0].length).split(/[.!](?:\s|$)/)[0] || ''));
    if (!raw) raw = clean(body.slice(0, m.index).replace(PUSH_OP, ' ').replace(/^.*\.\s/, ''));
    const tx = NZ.makeTx(NZ.iso(new Date(n.time)), (income ? 1 : -1) * amt, raw || NZ.pushBank(n.pkg), op, 'push', rules);
    tx.pushTime = n.time;
    tx.bank = NZ.pushBank(n.pkg);
    return tx;
  };

  // Банк прислал сумму, но операцию разобрать не удалось (коды подтверждения и отказы сюда не попадают)
  NZ.pushUnknown = function (n) {
    const full = String((n && n.title) || '') + '. ' + String((n && n.text) || '');
    return /\d/.test(full) && !PUSH_SKIP.test(full) && !/\b\d{4,6}\b(?!\s*(₸|KZT|тг|тенге|теңге))/i.test(full) && !NZ.parsePush(n, {});
  };

  // Как операцию записал банк: после правки пользователем исходные дата, сумма и описание лежат в orig
  const bankView = (t) => t.orig || t;

  // Новые операции из уведомлений без повторов: то же уведомление может прийти дважды (обновление),
  // а одинаковые покупки подряд (два кофе) — это разные операции, если между ними больше 2 минут
  NZ.mergePushes = function (existing, incoming) {
    const pushes = existing.filter((t) => t.source === 'push');
    const added = [];
    incoming.forEach((t) => {
      const same = (x) => bankView(x).amount === t.amount && NZ.merchantKey(bankView(x).raw) === NZ.merchantKey(t.raw) && Math.abs((x.pushTime || 0) - t.pushTime) < 120000;
      if (pushes.some(same) || added.some(same)) return;
      added.push(t);
    });
    return added;
  };

  // Перенести на строку банка то, что выбрал пользователь
  function carry(to, from) {
    if (from.acc && !to.acc) to.acc = from.acc;
    if (from.confidence === 1 && from.cat && !to.own && Math.sign(from.amount) === Math.sign(to.amount)) { to.cat = from.cat; to.confidence = 1; }
  }

  // Выписка точнее уведомлений: операции из уведомлений, которые нашлись в выписке
  // (та же сумма, дата ±1 день), убираем, чтобы не было двойного счёта. Счёт и выбранная категория переходят к строке выписки
  NZ.dropPushesCovered = function (existing, statementTxs) {
    const pool = statementTxs.map((t) => ({ t, amount: t.amount, date: t.date, used: false }));
    let removed = 0;
    const kept = existing.filter((x) => {
      if (x.source !== 'push') return true;
      const hit = pool.find((p) => !p.used && p.amount === bankView(x).amount && Math.abs(NZ.daysBetween(p.date, bankView(x).date)) <= 1);
      if (!hit) return true;
      hit.used = true; removed++;
      carry(hit.t, x);
      return false;
    });
    return { kept, removed };
  };

  // Ежемесячные записи (source: 'repeat'), которые пришли от банка: та же сумма, дата ±3 дня, та же категория или магазин.
  // Запись убираем, месяц кладём в skip, счёт и категорию переносим на строку банка
  NZ.replaceRepeats = function (existing, added, repeats) {
    const gone = new Set();
    const used = new Set();
    const key = (t) => NZ.merchantKey(t.merchant || t.raw);
    // Сначала тот же магазин, потом та же категория: «Интернет» и «Вода» по одной цене не перепутаются
    [true, false].forEach((byShop) => existing.forEach((x) => {
      if (x.source !== 'repeat' || gone.has(x.id)) return;
      const o = bankView(x);
      const near = (t) => Math.min(Math.abs(NZ.daysBetween(t.date, x.date)), Math.abs(NZ.daysBetween(t.date, o.date)));
      const hit = added.filter((t) => !used.has(t) && !t.transfer && (t.amount === x.amount || t.amount === o.amount) && near(t) <= 3 && (byShop ? key(x) && key(x) === key(t) : t.cat === x.cat && !NZ.vagueCat(x.cat)))
        .sort((a, b) => near(a) - near(b))[0];
      if (!hit) return;
      used.add(hit); gone.add(x.id); if (x.rep) hit.rep = x.rep;
      carry(hit, Object.assign({}, x, { confidence: 1 }));
      const rep = (repeats || []).find((r) => r.id === x.rep);
      const ym = /_(\d{4}-\d{2})$/.exec(x.id || '');
      const month = ym ? ym[1] : o.date.slice(0, 7);
      if (rep && !(rep.skip || []).includes(month)) rep.skip = (rep.skip || []).concat(month);
    }));
    return { kept: existing.filter((x) => !gone.has(x.id)), replaced: gone.size };
  };

  // Склейка со счётом повторов: из файла пропускаем столько одинаковых строк, сколько уже есть в базе.
  // Два автобуса по 120 ₸ за день — две операции; тот же файл ещё раз ничего не добавит.
  // Если переданы repeats, строки банка заменяют ежемесячные записи; kept — прежние операции без заменённых
  NZ.mergeTxs = function (existing, incoming, repeats) {
    const k = (t) => { const b = bankView(t); return b.date + '|' + Math.round(b.amount) + '|' + NZ.merchantKey(takeOp(String(b.raw || '')).raw); };
    const left = new Map();
    existing.forEach((t) => { if (t.source !== 'repeat') left.set(k(t), (left.get(k(t)) || 0) + 1); });
    const added = []; let dups = 0;
    incoming.forEach((t) => {
      const n = left.get(k(t)) || 0;
      if (n > 0) { left.set(k(t), n - 1); dups++; return; }
      added.push(t);
    });
    const r = repeats ? NZ.replaceRepeats(existing, added, repeats) : { kept: existing, replaced: 0 };
    return { added, dups, kept: r.kept, replaced: r.replaced };
  };
})();
