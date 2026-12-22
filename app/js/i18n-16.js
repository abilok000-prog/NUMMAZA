/* NUMMAZA 1.6 — тексты новых экранов. Добавляются к словарям поверх i18n.js и i18n-more.js.
   Каждый раздел — отдельный add(ru, kk, en), чтобы правки разных экранов не пересекались. */
(function () {
  'use strict';
  const NZ = window.NZ;
  const merge = (to, from) => { Object.keys(from).forEach((k) => { const v = from[k]; if (v && typeof v === 'object' && !Array.isArray(v)) { if (!to[k] || typeof to[k] !== 'object') to[k] = {}; merge(to[k], v); } else to[k] = v; }); };
  const add = (ru, kk, en) => { merge(NZ.I18N.ru, ru); merge(NZ.I18N.kk, kk); merge(NZ.I18N.en, en); };

  /* ===== каркас: меню ===== */
  add({ nav: { ops: 'Операции' } }, { nav: { ops: 'Операциялар' } }, { nav: { ops: 'Transactions' } });

  /* ===== обзор, операции, повтор, перевод, кошелёк ===== */
  add({
    donut: { rest: (n) => 'Остальное (' + n + ')' },
    exp: { src: { repeat: 'Каждый месяц' } },
    home: { upH: 'Ближайшие списания', tipsH: 'Где сэкономить', more: (n) => 'Ещё ' + n, less: 'Свернуть' },
    tip: {
      cafe: (n, p) => 'Кафе: заказов уже ' + n + '. Выйдет на ' + p + '% больше прошлого периода', cafe2: (n) => 'Кафе и доставка: заказов за период уже ' + n,
      env: (c, x, y, f) => '«' + c + '» в минусе на ' + x + '. Переложить ' + y + ' из «' + f + '»?', hidden: 'Совет скрыт'
    },
    catS: { title: 'Операция' },
    wal: { emptyHome: 'Добавьте карту или наличные, чтобы видеть остаток.' },
    acc: { tile: 'Счёт', empty: 'Карты, наличные и депозиты в одном месте.', balHint: 'Дальше меняется сам по вашим операциям.', balHintCur: 'Меняйте вручную, в тенге пересчитаем по курсу.' },
    loan: { empty: 'Напомним о платеже и учтём его заранее.', note: 'Погасили досрочно? Измените число платежей.', hint: 'Дальше платёж раз в месяц в тот же день.' },
    st: { howShort: 'Как получить выписку' },
    ops: {
      type: 'Расход или доход', all: 'Все', exp: 'Расходы', inc: 'Доходы', cat: 'Категория', cats: 'Все категории', per: 'Период',
      p: { all: 'Всё время', cur: 'Этот период', prev: 'Прошлый период', own: 'Свои даты' }, from: 'С', to: 'По',
      reset: 'Сбросить', more: 'Показать ещё', empty: 'Операций пока нет. Загрузите выписку или добавьте первую.'
    },
    txe: {
      title: 'Правка операции', btn: 'Изменить сумму, дату, название', btnOne: 'Изменить только эту запись',
      errAmount: 'Введите сумму больше 0', errDate: 'Укажите дату не позже сегодняшней'
    },
    rep: {
      add: 'Повторять каждый месяц', next: (d) => 'Следующая запись: ' + d, title: 'Каждый месяц', every: 'каждый месяц',
      stop: 'Остановить повтор', stopNote: 'Прошлые записи останутся.', stopped: 'Повтор остановлен', delOne: 'Удалить только эту запись'
    },
    tr: { tab: 'Перевод', from: 'Откуда', to: 'Куда', hint: 'Не расход и не доход: меняются только остатки', errSame: 'Выберите разные счета' }
  }, {
    donut: { rest: (n) => 'Қалғаны (' + n + ')' },
    exp: { src: { repeat: 'Ай сайын' } },
    home: { upH: 'Жақындағы төлемдер', tipsH: 'Қайда үнемдеуге болады', more: (n) => 'Тағы ' + n, less: 'Жинау' },
    tip: {
      cafe: (n, p) => 'Кафе: ' + n + ' тапсырыс болды. Өткен кезеңнен ' + p + '% көп шығады', cafe2: (n) => 'Кафе және жеткізу: осы кезеңде ' + n + ' тапсырыс болды',
      env: (c, x, y, f) => '«' + c + '» ' + x + ' минуста. «' + f + '» конвертінен ' + y + ' ауыстырасыз ба?', hidden: 'Кеңес жасырылды'
    },
    catS: { title: 'Операция' },
    wal: { emptyHome: 'Қалдықты көру үшін карта не қолма-қол ақша қосыңыз.' },
    acc: { tile: 'Шот', empty: 'Карта, қолма-қол ақша, депозит — бәрі бір жерде.', balHint: 'Әрі қарай операцияларыңыз бойынша өзі өзгереді.', balHintCur: 'Қолмен өзгертіңіз, теңгеге бағаммен есептейміз.' },
    loan: { empty: 'Төлемді алдын ала еске салып, есепке аламыз.', note: 'Ертерек жаптыңыз ба? Төлем санын өзгертіңіз.', hint: 'Әрі қарай төлем ай сайын сол күні болады.' },
    st: { howShort: 'Үзіндіні қалай алуға болады' },
    ops: {
      type: 'Шығын не табыс', all: 'Бәрі', exp: 'Шығын', inc: 'Табыс', cat: 'Санат', cats: 'Барлық санат', per: 'Кезең',
      p: { all: 'Барлық уақыт', cur: 'Осы кезең', prev: 'Өткен кезең', own: 'Күнін таңдау' }, from: 'Басы', to: 'Соңы',
      reset: 'Тазарту', more: 'Тағы көрсету', empty: 'Әзірге операция жоқ. Үзінді жүктеңіз немесе біріншісін қосыңыз.'
    },
    txe: {
      title: 'Операцияны түзету', btn: 'Соманы, күнін, атауын өзгерту', btnOne: 'Тек осы жазбаны өзгерту',
      errAmount: '0-ден көп сома енгізіңіз', errDate: 'Бүгіннен кеш емес күнді көрсетіңіз'
    },
    rep: {
      add: 'Ай сайын қайталау', next: (d) => 'Келесі жазба: ' + d, title: 'Ай сайын', every: 'ай сайын',
      stop: 'Қайталауды тоқтату', stopNote: 'Бұрынғы жазбалар қалады.', stopped: 'Қайталау тоқтатылды', delOne: 'Тек осы жазбаны жою'
    },
    tr: { tab: 'Аударым', from: 'Қайдан', to: 'Қайда', hint: 'Шығын да, табыс та емес: тек қалдықтар өзгереді', errSame: 'Екі бөлек шотты таңдаңыз' }
  }, {
    donut: { rest: (n) => 'Other (' + n + ')' },
    exp: { src: { repeat: 'Monthly' } },
    home: { upH: 'Upcoming payments', tipsH: 'Where to save', more: (n) => n + ' more', less: 'Show less' },
    tip: {
      cafe: (n, p) => 'Cafés: ' + n + ' orders so far, heading ' + p + '% above last period', cafe2: (n) => 'Cafés & delivery: ' + n + ' orders this period',
      env: (c, x, y, f) => '“' + c + '” is over by ' + x + '. Move ' + y + ' from “' + f + '”?', hidden: 'Tip hidden'
    },
    catS: { title: 'Transaction' },
    wal: { emptyHome: 'Add a card or cash to see your balance.' },
    acc: { tile: 'Account', empty: 'Cards, cash and deposits in one place.', balHint: 'It then follows your transactions.', balHintCur: 'Update it by hand, we convert it to tenge.' },
    loan: { empty: 'We’ll remind you and count it in “Safe to spend”.', note: 'Paid early? Change the number of payments.', hint: 'Then once a month on the same day.' },
    st: { howShort: 'How to get a statement' },
    ops: {
      type: 'Expenses or income', all: 'All', exp: 'Expenses', inc: 'Income', cat: 'Category', cats: 'All categories', per: 'Period',
      p: { all: 'All time', cur: 'This period', prev: 'Last period', own: 'Custom dates' }, from: 'From', to: 'To',
      reset: 'Reset', more: 'Show more', empty: 'No transactions yet. Upload a statement or add the first one.'
    },
    txe: {
      title: 'Edit transaction', btn: 'Edit amount, date, name', btnOne: 'Edit only this entry',
      errAmount: 'Enter an amount above 0', errDate: 'Choose a date no later than today'
    },
    rep: {
      add: 'Repeat every month', next: (d) => 'Next entry: ' + d, title: 'Every month', every: 'every month',
      stop: 'Stop repeating', stopNote: 'Past entries stay.', stopped: 'Repeat stopped', delOne: 'Delete only this entry'
    },
    tr: { tab: 'Transfer', from: 'From', to: 'To', hint: 'Not spending or income: only balances change', errSame: 'Choose two different accounts' }
  });

  /* ===== конверты, цели, свои категории ===== */
  add({}, {}, {});

  /* ===== профиль, почта, восстановление пароля ===== */
  add({}, {}, {});

  /* ===== выписка ===== */
  add({
    st: {
      how: ['В приложении Kaspi.kz откройте «Мой Банк» → Kaspi Gold', 'Перейдите на вкладку «Выписка»', 'Нажмите на значок календаря и выберите период, например 2–3 месяца', 'Скачайте PDF и отправьте его в NUMMAZA через «Поделиться» или выберите файл здесь'],
      formats: 'PDF Kaspi Gold или таблица CSV',
      errType: 'Это не PDF и не CSV. Нужен файл выписки, а не фото или скриншот.',
      errPw: 'Файл защищён паролем. Скачайте в Kaspi выписку без пароля и загрузите её.',
      errNoText: 'В файле нет текста: похоже, это скан или скриншот. Скачайте PDF прямо в приложении Kaspi.',
      errEmpty: 'Файл прочитан, но операций в нём не нашлось. Проверьте, что это выписка Kaspi Gold и что за выбранный период были операции.'
    }
  }, {
    st: {
      how: ['Kaspi.kz қосымшасында «Менің Банкім» → Kaspi Gold ашыңыз', '«Үзінді» қойындысына өтіңіз', 'Күнтізбе белгішесін басып, кезеңді таңдаңыз, мысалы 2–3 ай', 'PDF жүктеп алып, «Бөлісу» арқылы NUMMAZA-ға жіберіңіз немесе файлды осы жерден таңдаңыз'],
      formats: 'Kaspi Gold PDF файлы немесе CSV кестесі',
      errType: 'Бұл PDF те, CSV де емес. Фото не скриншот емес, үзінді файлы керек.',
      errPw: 'Файл құпиясөзбен қорғалған. Kaspi-ден құпиясөзсіз үзінді жүктеп алып, соны таңдаңыз.',
      errNoText: 'Файлда мәтін жоқ: бұл скан не скриншот сияқты. PDF файлын Kaspi қосымшасының өзінен жүктеп алыңыз.',
      errEmpty: 'Файл оқылды, бірақ операция табылмады. Бұл Kaspi Gold үзіндісі екенін және таңдалған кезеңде операция болғанын тексеріңіз.'
    }
  }, {
    st: {
      how: ['In the Kaspi.kz app, open “My Bank” → Kaspi Gold', 'Go to the “Statement” tab', 'Tap the calendar icon and choose a period, e.g. 2–3 months', 'Download the PDF and send it to NUMMAZA with “Share”, or choose the file here'],
      formats: 'Kaspi Gold PDF or a CSV table',
      errType: 'This isn’t a PDF or CSV. Choose the statement file, not a photo or screenshot.',
      errPw: 'The file is password-protected. Download a statement without a password from Kaspi and upload it.',
      errNoText: 'There is no text in this file: it looks like a scan or screenshot. Download the PDF from the Kaspi app itself.',
      errEmpty: 'We read the file but found no transactions. Check that it’s a Kaspi Gold statement and that the period has transactions.'
    }
  });
})();
