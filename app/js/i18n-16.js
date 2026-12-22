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
  add({
    me: {
      edit: 'Изменить профиль', nick: 'Никнейм', pick: 'Выбрать фото', other: 'Другое фото', remove: 'Удалить фото', zoom: 'Масштаб', data: 'Мои данные', syncClean: 'Все изменения отправлены',
      cropL: 'Обрезка фото: двигайте стрелками', cropHint: 'Перетащите фото или двигайте стрелками на клавиатуре.',
      errRead: 'Не получилось прочитать это фото. Выберите JPEG или PNG (формат HEIC с iPhone открывается не везде).',
      errName: 'Никнейм — от 1 до 40 символов', errPhoto: 'Сервер не принял это фото, выберите другое',
      errOffline: 'Нет связи с сервером — изменения не сохранены', errServer: 'Сервер не ответил — изменения не сохранены'
    },
    rec: {
      section: 'Почта для восстановления', has: (e) => 'Код для нового пароля придёт на ' + e, hasNo: (e) => e + ' — не подтверждена', change: 'Изменить', verify: 'Подтвердить кодом',
      ask: 'Добавьте почту', askS: 'Вы вошли по телефону. Без почты забытый пароль не восстановить.', hint: 'Забудете пароль — пришлём на эту почту код.',
      label: 'Почта', send: 'Получить код', sentTo: (e) => 'Мы отправили код на ' + e + '. Проверьте и «Спам», код действует 15 минут.', code: 'Код из письма', confirm: 'Подтвердить',
      again: 'Отправить код ещё раз', againIn: (n) => 'Отправить ещё раз через ' + n + ' с', saved: 'Почта сохранена',
      mailOff: 'Письма на этом сервере пока не настроены, поэтому почта не привязана.', errEmail: 'Проверьте адрес почты', taken: 'Эта почта уже занята другим аккаунтом',
      wait: (n) => 'Слишком часто. Повторите через ' + n + ' с', mailFailed: 'Письмо не отправилось. Попробуйте ещё раз.', need6: 'Введите 6 цифр из письма',
      badCode: (n) => 'Неверный код' + (n === undefined ? '' : '. Осталось попыток: ' + n), expired: 'Код больше не действует — запросите новый',
      title: 'Восстановление пароля', s1: 'Введите телефон или почту, с которыми вы входите.', s2: 'Если такой аккаунт есть и к нему привязана почта, мы отправили на неё код. Проверьте и «Спам», код действует 15 минут.',
      off: 'Письма на этом сервере не настроены, поэтому восстановить пароль по почте пока нельзя.', otherLogin: 'Другой логин', newPw: 'Новый пароль', reset: 'Сменить пароль и войти', done: 'Пароль изменён, вы вошли'
    }
  }, {
    me: {
      edit: 'Профильді өзгерту', nick: 'Лақап ат', pick: 'Фото таңдау', other: 'Басқа фото', remove: 'Фотоны өшіру', zoom: 'Масштаб', data: 'Менің деректерім', syncClean: 'Барлық өзгеріс жіберілді',
      cropL: 'Фотоны қию: бағыттауыш пернелермен жылжытыңыз', cropHint: 'Фотоны саусақпен сүйреңіз немесе пернетақтадағы бағыттауыштармен жылжытыңыз.',
      errRead: 'Бұл фото ашылмады. JPEG не PNG таңдаңыз (iPhone-ның HEIC пішімі барлық жерде ашыла бермейді).',
      errName: 'Лақап ат 1-ден 40 таңбаға дейін болуы керек', errPhoto: 'Сервер бұл фотоны қабылдамады, басқасын таңдаңыз',
      errOffline: 'Сервермен байланыс жоқ — өзгерістер сақталмады', errServer: 'Сервер жауап бермеді — өзгерістер сақталмады'
    },
    rec: {
      section: 'Қалпына келтіру поштасы', has: (e) => 'Жаңа құпиясөздің коды ' + e + ' поштасына келеді', hasNo: (e) => e + ' — расталмаған', change: 'Өзгерту', verify: 'Кодпен растау',
      ask: 'Поштаңызды қосыңыз', askS: 'Сіз телефонмен кірдіңіз. Пошта болмаса, ұмытылған құпиясөзді қайтара алмайсыз.', hint: 'Құпиясөзді ұмытсаңыз, кодты осы поштаға жібереміз.',
      label: 'Пошта', send: 'Код алу', sentTo: (e) => 'Кодты ' + e + ' поштасына жібердік. «Спам» қалтасын да қараңыз, код 15 минут жарамды.', code: 'Хаттағы код', confirm: 'Растау',
      again: 'Кодты қайта жіберу', againIn: (n) => n + ' секундтан кейін қайта жіберуге болады', saved: 'Пошта сақталды',
      mailOff: 'Бұл серверде хат жіберу әлі бапталмаған, сондықтан пошта байланған жоқ.', errEmail: 'Пошта мекенжайын тексеріңіз', taken: 'Бұл пошта басқа аккаунтта тұр',
      wait: (n) => 'Тым жиі. ' + n + ' секундтан кейін қайталаңыз', mailFailed: 'Хат жіберілмеді. Тағы бір рет көріңіз.', need6: 'Хаттағы 6 цифрды енгізіңіз',
      badCode: (n) => 'Код қате' + (n === undefined ? '' : '. Қалған мүмкіндік: ' + n), expired: 'Бұл код енді жарамайды — жаңасын сұраңыз',
      title: 'Құпиясөзді қалпына келтіру', s1: 'Кіру үшін қолданатын телефоныңызды не поштаңызды енгізіңіз.', s2: 'Мұндай аккаунт болып, оған пошта байланған болса, кодты соған жібердік. «Спам» қалтасын да қараңыз, код 15 минут жарамды.',
      off: 'Бұл серверде хат жіберу бапталмаған, сондықтан құпиясөзді пошта арқылы әзірге қалпына келтіру мүмкін емес.', otherLogin: 'Басқа логин', newPw: 'Жаңа құпиясөз', reset: 'Құпиясөзді ауыстырып кіру', done: 'Құпиясөз өзгерді, сіз кірдіңіз'
    }
  }, {
    me: {
      edit: 'Edit profile', nick: 'Nickname', pick: 'Choose photo', other: 'Another photo', remove: 'Remove photo', zoom: 'Zoom', data: 'My data', syncClean: 'All changes are sent',
      cropL: 'Photo crop: move with arrow keys', cropHint: 'Drag the photo or move it with the arrow keys.',
      errRead: 'Couldn’t read this photo. Choose a JPEG or PNG (iPhone HEIC doesn’t open everywhere).',
      errName: 'Nickname must be 1 to 40 characters', errPhoto: 'The server rejected this photo, choose another',
      errOffline: 'No connection to the server — changes not saved', errServer: 'The server didn’t respond — changes not saved'
    },
    rec: {
      section: 'Recovery email', has: (e) => 'A password reset code will go to ' + e, hasNo: (e) => e + ' — not confirmed', change: 'Change', verify: 'Confirm with a code',
      ask: 'Add your email', askS: 'You sign in with a phone number. Without an email a forgotten password can’t be recovered.', hint: 'If you forget your password, we’ll send a code here.',
      label: 'Email', send: 'Get a code', sentTo: (e) => 'We sent a code to ' + e + '. Check Spam too; it is valid for 15 minutes.', code: 'Code from the email', confirm: 'Confirm',
      again: 'Send the code again', againIn: (n) => 'Send again in ' + n + ' s', saved: 'Email saved',
      mailOff: 'This server can’t send email yet, so the address was not linked.', errEmail: 'Check the email address', taken: 'This email belongs to another account',
      wait: (n) => 'Too often. Try again in ' + n + ' s', mailFailed: 'The email didn’t go out. Please try again.', need6: 'Enter the 6 digits from the email',
      badCode: (n) => 'Wrong code' + (n === undefined ? '' : '. Attempts left: ' + n), expired: 'This code no longer works — request a new one',
      title: 'Reset password', s1: 'Enter the phone or email you sign in with.', s2: 'If such an account exists and has an email, we’ve sent a code to it. Check Spam too; it is valid for 15 minutes.',
      off: 'This server can’t send email, so the password can’t be recovered by email yet.', otherLogin: 'Another login', newPw: 'New password', reset: 'Change password and sign in', done: 'Password changed, you’re signed in'
    }
  });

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
