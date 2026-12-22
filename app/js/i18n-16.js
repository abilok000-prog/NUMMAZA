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
    exp: { src: { repeat: 'Каждый месяц' } }
  }, {
    donut: { rest: (n) => 'Қалғаны (' + n + ')' },
    exp: { src: { repeat: 'Ай сайын' } }
  }, {
    donut: { rest: (n) => 'Other (' + n + ')' },
    exp: { src: { repeat: 'Monthly' } }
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
