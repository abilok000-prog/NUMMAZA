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
  add({
    env: {
      leftH: 'Осталось в конвертах', leftL: 'Осталось', spent: (x) => 'Потрачено ' + x, spentOf: (x, l) => 'Потрачено ' + x + ' из ' + l, toPay: (n) => 'до зарплаты ' + NZ.t('c.days', n),
      overAll: (x) => 'Перерасход ' + x, of: (x) => 'из ' + x, noLimit: 'лимит не задан', almost: 'почти закончилось', gone: 'закончилось',
      incomeH: 'Доход за месяц', planH: 'План на месяц', part: { env: 'Разложено по конвертам', goals: 'На цели', free: 'Свободно' },
      tooMuch: (x) => 'Лимиты больше дохода на ' + x, tooMuchG: (x) => 'Лимиты и цели больше дохода на ' + x,
      noIncome: 'Укажите доход, и станет видно, сколько денег ещё свободно.', setIncome: 'Указать доход',
      emptyS: 'Посмотрим на ваши траты за последние месяцы и предложим лимиты. Их можно поменять в любой момент.'
    },
    goal: {
      ahead: 'вы впереди плана', on: 'идёте по плану', behind: 'отстаёте от плана',
      planAhead: (x) => 'Вы впереди плана на ' + x, planOn: 'Идёте по плану', planBehind: (x) => 'Отстаёте на ' + x, late: 'Срок прошёл. Поставьте новый',
      of: (x) => 'из ' + x, leftL: 'Осталось накопить', monthL: 'Нужно в месяц', timeL: 'Времени осталось', last: 'Последние пополнения',
      twoWays: (a, b) => 'Если откладывать по ' + a + ' в месяц, как сейчас, срок сдвинется на ' + b + '.',
      emptyS: 'Создайте цель, и мы посчитаем, сколько откладывать каждый месяц.', celebS: (n, x) => '«' + n + '»: накоплено ' + x + '. Поздравляем!',
      delConfirm: (x) => 'Удалить цель? Накопленные ' + x + ' останутся у вас, просто перестанем их считать.'
    },
    ucat: {
      own: 'Своя', list: 'Мои категории', exp: 'Расходы', inc: 'Доходы', newT: 'Своя категория', newInc: 'Своя категория дохода', editT: 'Изменить категорию', editBtn: 'Изменить категорию',
      name: 'Название', namePh: 'Например, аренда машины', namePhInc: 'Например, сдаю квартиру', icon: 'Иконка', color: 'Цвет', limit: 'Лимит на месяц, ₸ (необязательно)',
      words: 'Магазины и сервисы (необязательно)', wordsHint: 'Через запятую. Операции с этими словами сами попадут в эту категорию.', create: 'Создать категорию',
      errName: 'Введите название', errDup: 'Такая категория уже есть', del: 'Удалить категорию', delT: (n) => 'Удалить «' + n + '»?',
      delOps: (n, o) => 'В категории ' + n + ', всё перейдёт в «' + o + '».', delEnv: 'Конверт с лимитом тоже удалится.', delNone: 'В этой категории пока нет операций.', delDone: 'Категория удалена',
      moveT: 'Прошлые операции', moveQ: (n, w) => (n % 10 === 1 && n % 100 !== 11 ? 'Найдена ' : 'Найдено ') + NZ.t('c.ops', n) + ' ' + w + '. Перенести?', moveYes: 'Перенести', moveNo: 'Не переносить', moveNone: 'Переносить нечего.',
      more: (n) => 'и ещё ' + n, moved: (n, c) => 'Перенесли ' + n + ' в «' + c + '»',
      icons: ['ключ', 'машина', 'топливо', 'самолёт', 'телефон', 'ноутбук', 'книга', 'спорт', 'питомец', 'ребёнок', 'игра', 'инструменты', 'монеты', 'дом', 'чашка', 'сумка', 'сердце', 'подарок', 'повтор', 'портфель', 'гаечный ключ', 'процент', 'корзина', 'точки'],
      colors: ['синий', 'голубой', 'фиолетовый', 'пурпурный', 'розовый', 'оранжевый', 'жёлтый', 'оливковый', 'коричневый', 'серый']
    }
  }, {
    env: {
      leftH: 'Конверттерде қалған ақша', leftL: 'Қалғаны', spent: (x) => x + ' жұмсалды', spentOf: (x, l) => l + ' ішінен ' + x + ' жұмсалды', toPay: (n) => 'жалақыға ' + NZ.t('c.days', n) + ' бар',
      overAll: (x) => 'Лимиттен ' + x + ' асып кетті', of: (x) => 'лимит ' + x, noLimit: 'лимит қойылмаған', almost: 'таусылуға жақын', gone: 'таусылды',
      incomeH: 'Айлық табыс', planH: 'Айлық жоспар', part: { env: 'Конверттерге бөлінген', goals: 'Мақсаттарға', free: 'Бос ақша' },
      tooMuch: (x) => 'Лимиттер табыстан ' + x + ' артық', tooMuchG: (x) => 'Лимиттер мен мақсаттар табыстан ' + x + ' артық',
      noIncome: 'Табысыңызды жазсаңыз, қанша ақша бос екені көрінеді.', setIncome: 'Табысты көрсету',
      emptyS: 'Соңғы айлардағы шығындарыңызға қарап, лимит ұсынамыз. Оны кез келген уақытта өзгерте аласыз.'
    },
    goal: {
      ahead: 'жоспардан оздыңыз', on: 'жоспармен келесіз', behind: 'жоспардан қалдыңыз',
      planAhead: (x) => 'Жоспардан ' + x + ' оздыңыз', planOn: 'Жоспармен келе жатырсыз', planBehind: (x) => 'Жоспардан ' + x + ' қалып тұрсыз', late: 'Мерзімі өтті. Жаңасын қойыңыз',
      of: (x) => 'керегі ' + x, leftL: 'Тағы жинау керек', monthL: 'Айына керек', timeL: 'Қалған уақыт', last: 'Соңғы салымдар',
      twoWays: (a, b) => 'Қазіргідей айына ' + a + ' салсаңыз, мерзім ' + b + ' кешігеді.',
      emptyS: 'Мақсат қойыңыз, айына қанша салу керегін есептеп береміз.', celebS: (n, x) => '«' + n + '»: ' + x + ' жиналды. Құттықтаймыз!',
      delConfirm: (x) => 'Мақсатты жою керек пе? Жиналған ' + x + ' өзіңізде қалады, тек есептеуді тоқтатамыз.'
    },
    ucat: {
      own: 'Өзімдікі', list: 'Менің санаттарым', exp: 'Шығыстар', inc: 'Табыстар', newT: 'Жеке санат', newInc: 'Жеке табыс санаты', editT: 'Санатты өзгерту', editBtn: 'Санатты өзгерту',
      name: 'Атауы', namePh: 'Мысалы, көлік жалдау', namePhInc: 'Мысалы, пәтер ақысы', icon: 'Белгіше', color: 'Түсі', limit: 'Айлық лимит, ₸ (міндетті емес)',
      words: 'Дүкендер мен сервистер (міндетті емес)', wordsHint: 'Үтір арқылы жазыңыз. Осы сөздер бар операциялар осы санатқа өзі түседі.', create: 'Санат қосу',
      errName: 'Атауын жазыңыз', errDup: 'Мұндай санат бар', del: 'Санатты жою', delT: (n) => '«' + n + '» санатын жою керек пе?',
      delOps: (n, o) => 'Бұл санатта ' + n + ' бар, бәрі «' + o + '» санатына ауысады.', delEnv: 'Лимиті бар конверт те жойылады.', delNone: 'Бұл санатта әзірге операция жоқ.', delDone: 'Санат жойылды',
      moveT: 'Бұрынғы операциялар', moveQ: (n, w) => w + ' бойынша ' + NZ.t('c.ops', n) + ' табылды. Ауыстырайық па?', moveYes: 'Ауыстыру', moveNo: 'Қалсын', moveNone: 'Ауыстыратын операция жоқ.',
      more: (n) => 'тағы ' + n, moved: (n, c) => n + ' «' + c + '» санатына ауысты',
      icons: ['кілт', 'көлік', 'жанармай', 'ұшақ', 'телефон', 'ноутбук', 'кітап', 'спорт', 'үй жануары', 'бала', 'ойын', 'құралдар', 'тиындар', 'үй', 'кесе', 'сөмке', 'жүрек', 'сыйлық', 'қайталау', 'портфель', 'сомын кілт', 'пайыз', 'себет', 'нүктелер'],
      colors: ['көк', 'көгілдір', 'күлгін', 'қызылкүрең', 'қызғылт', 'қызғылт сары', 'сары', 'зәйтүн түсті', 'қоңыр', 'сұр']
    }
  }, {
    env: {
      leftH: 'Left in envelopes', leftL: 'Left', spent: (x) => 'Spent ' + x, spentOf: (x, l) => 'Spent ' + x + ' of ' + l, toPay: (n) => NZ.t('c.days', n) + ' to payday',
      overAll: (x) => 'Overspent by ' + x, of: (x) => 'of ' + x, noLimit: 'no limit set', almost: 'almost gone', gone: 'all spent',
      incomeH: 'Monthly income', planH: 'Monthly plan', part: { env: 'In envelopes', goals: 'For goals', free: 'Free' },
      tooMuch: (x) => 'Limits are ' + x + ' more than your income', tooMuchG: (x) => 'Limits and goals are ' + x + ' more than your income',
      noIncome: 'Add your income to see how much money is still free.', setIncome: 'Add income',
      emptyS: 'We’ll look at your recent spending and suggest limits. You can change them any time.'
    },
    goal: {
      ahead: 'ahead of plan', on: 'on plan', behind: 'behind plan',
      planAhead: (x) => 'You’re ' + x + ' ahead of plan', planOn: 'You’re on plan', planBehind: (x) => 'You’re ' + x + ' behind plan', late: 'The deadline has passed. Set a new one',
      of: (x) => 'of ' + x, leftL: 'Left to save', monthL: 'Needed per month', timeL: 'Time left', last: 'Latest top-ups',
      twoWays: (a, b) => 'If you keep saving ' + a + ' a month, you’ll finish ' + b + ' late.',
      emptyS: 'Create a goal and we’ll work out how much to save each month.', celebS: (n, x) => '“' + n + '”: ' + x + ' saved. Congratulations!',
      delConfirm: (x) => 'Delete this goal? The ' + x + ' you saved stays with you, we just stop tracking it.'
    },
    ucat: {
      own: 'My own', list: 'My categories', exp: 'Expenses', inc: 'Income', newT: 'New category', newInc: 'New income category', editT: 'Edit category', editBtn: 'Edit category',
      name: 'Name', namePh: 'e.g. car rental', namePhInc: 'e.g. flat rent', icon: 'Icon', color: 'Colour', limit: 'Monthly limit, ₸ (optional)',
      words: 'Shops and services (optional)', wordsHint: 'Separate with commas. Transactions with these words go to this category automatically.', create: 'Create category',
      errName: 'Enter a name', errDup: 'This category already exists', del: 'Delete category', delT: (n) => 'Delete “' + n + '”?',
      delOps: (n, o) => 'It has ' + n + '. Everything will move to “' + o + '”.', delEnv: 'Its envelope and limit will be deleted too.', delNone: 'There are no transactions in this category.', delDone: 'Category deleted',
      moveT: 'Past transactions', moveQ: (n, w) => 'Found ' + NZ.t('c.ops', n) + ' for ' + w + '. Move them?', moveYes: 'Move', moveNo: 'Don’t move', moveNone: 'Nothing to move.',
      more: (n) => 'and ' + n + ' more', moved: (n, c) => 'Moved ' + n + ' to “' + c + '”',
      icons: ['key', 'car', 'fuel', 'plane', 'phone', 'laptop', 'book', 'sport', 'pet', 'child', 'game', 'tools', 'coins', 'house', 'cup', 'bag', 'heart', 'gift', 'repeat', 'briefcase', 'wrench', 'percent', 'basket', 'dots'],
      colors: ['blue', 'light blue', 'violet', 'purple', 'pink', 'orange', 'yellow', 'olive', 'brown', 'grey']
    }
  });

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
