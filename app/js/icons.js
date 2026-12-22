/* NUMMAZA — единый набор иконок: сетка 24, линия 1.8, скруглённые концы. Читаются от 20 px.
   NZ.icon(имя, размер) — любая иконка; NZ.catIcon(id, размер) — иконка категории (встроенной или своей). */
(function () {
  'use strict';
  const NZ = (window.NZ = window.NZ || {});

  NZ.ICONS = {
    // расходы
    basket: 'M4 9h16l-1.6 9.2a2 2 0 01-2 1.8H7.6a2 2 0 01-2-1.8zM8 9l3-5M16 9l-3-5M10 13v3M14 13v3',
    cup: 'M5 9h11v6a4 4 0 01-4 4H9a4 4 0 01-4-4zM16 10.5h1.5a2.5 2.5 0 010 5H16M8.5 3.5V6M12.5 3.5V6',
    car: 'M4 16v-3.5l1.8-5A2 2 0 017.7 6h8.6a2 2 0 011.9 1.5l1.8 5V16M4 12.5h16M4 16h16v2.5h-3V16M4 16v2.5h3V16',
    bag: 'M5.5 8h13l1 12h-15zM9 10.5V7a3 3 0 016 0v3.5',
    house: 'M4 11l8-7 8 7v8a1 1 0 01-1 1h-4.5v-5.5h-5V20H5a1 1 0 01-1-1z',
    heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.3 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z',
    repeat: 'M4 11V9.5A3.5 3.5 0 017.5 6H19M16 3l3 3-3 3M20 13v1.5a3.5 3.5 0 01-3.5 3.5H5M8 21l-3-3 3-3',
    calendar: 'M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1zM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
    arrows: 'M4 8.5h15M15.5 5L19 8.5 15.5 12M20 15.5H5M8.5 12L5 15.5 8.5 19',
    gift: 'M4.5 12h15v8h-15zM3.5 8h17v4h-17zM12 8v12M12 8S10.8 3.5 8.3 3.8C6 4.2 6.5 8 9 8zM12 8s1.2-4.5 3.7-4.2C18 4.2 17.5 8 15 8z',
    dots: 'M4.5 12a1.2 1.2 0 102.4 0 1.2 1.2 0 10-2.4 0M10.8 12a1.2 1.2 0 102.4 0 1.2 1.2 0 10-2.4 0M17.1 12a1.2 1.2 0 102.4 0 1.2 1.2 0 10-2.4 0',
    // доходы
    briefcase: 'M4 8h16a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1zM8.5 8V5.5a1 1 0 011-1h5a1 1 0 011 1V8M3 13h18M12 12v2.5',
    down: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14',
    wrench: 'M20 7.5a4.8 4.8 0 01-6.3 5.6L7 19.8A2 2 0 014.2 17l6.7-6.7A4.8 4.8 0 0116.5 4l-2.7 2.7.5 3 3 .5z',
    back2: 'M9 5L4.5 9.5 9 14M4.5 9.5H15a5 5 0 010 10h-4',
    percent: 'M18 6L6 18M7.5 5.5a2 2 0 100 4 2 2 0 000-4zM16.5 14.5a2 2 0 100 4 2 2 0 000-4z',
    plus: 'M12 5v14M5 12h14',
    // запас для своих категорий
    key: 'M8 11.5a4 4 0 100 8 4 4 0 000-8zM11 12.7l8-8.2M16 7.5l2.5 2.5M13.5 10l1.5 1.5',
    plane: 'M16 10h4a2 2 0 010 4h-4l-4 7H9l2-7H7l-2 2H2l2-4-2-4h3l2 2h4L9 3h3z',
    phone: 'M8 3h8a1.5 1.5 0 011.5 1.5v15A1.5 1.5 0 0116 21H8a1.5 1.5 0 01-1.5-1.5v-15A1.5 1.5 0 018 3zM11 18h2',
    laptop: 'M6 5h12a1 1 0 011 1v9H5V6a1 1 0 011-1zM3 15h18l-1 4H4z',
    book: 'M12 6.5C10 5 7 4.5 4 5v13.5c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5V20',
    sport: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
    pet: 'M12 12.5c-2.5 0-5 2.5-5 4.8 0 3 3 1.7 5 1.7s5 1.3 5-1.7c0-2.3-2.5-4.8-5-4.8zM5 9.5V11M9.5 5v2.5M14.5 5v2.5M19 9.5V11',
    child: 'M12 4a8 8 0 100 16 8 8 0 000-16zM9 10.5v.8M15 10.5v.8M9 15c1.8 1.6 4.2 1.6 6 0M12 4c1.5 1 1.5 2.5 0 3',
    game: 'M8 7h8a5 5 0 014.9 4l.9 4.5a2.3 2.3 0 01-4 1.9L16 15H8l-1.8 2.4a2.3 2.3 0 01-4-1.9L3.1 11A5 5 0 018 7zM8 9.5v3M6.5 11h3M15 11h1.5',
    fuel: 'M5 20V5.5A1.5 1.5 0 016.5 4h6A1.5 1.5 0 0114 5.5V20M3.5 20h12M7.5 7.5h4v3h-4zM14 12h1.5a1.5 1.5 0 011.5 1.5V16a1.5 1.5 0 003 0V9l-3-3',
    tools: 'M13.5 8.5L5 17l2.5 2.5L16 11M10.5 6.5l3.5-3 6.5 6.5-3 3z',
    coins: 'M9 4.5c3 0 5 1 5 2.5S12 9.5 9 9.5 4 8.5 4 7s2-2.5 5-2.5zM4 7v8c0 1.2 1.3 2.1 3.5 2.4M4 11c0 1.2 1.3 2.1 3.5 2.4M14 7v3M15 10.5c3 0 5 1 5 2.5s-2 2.5-5 2.5-5-1-5-2.5 2-2.5 5-2.5zM10 13v4c0 1.5 2 2.5 5 2.5s5-1 5-2.5v-4',
    // цели, счета, меню
    shield: 'M12 3l7.5 3v5.5c0 4.5-3 7.8-7.5 9.5-4.5-1.7-7.5-5-7.5-9.5V6z',
    flag: 'M6 21V4M6 4.5h11.5l-2.5 4 2.5 4H6',
    card: 'M4 5.5h16a1.5 1.5 0 011.5 1.5v10a1.5 1.5 0 01-1.5 1.5H4A1.5 1.5 0 012.5 17V7A1.5 1.5 0 014 5.5zM2.5 10h19M6 14.5h4',
    cash: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM6 10v4M18 10v4',
    bank: 'M4 10l8-5.5 8 5.5zM6 10v7M10 10v7M14 10v7M18 10v7M4 20h16',
    wallet: 'M5 6h13a1 1 0 011 1v2M5 6a2 2 0 000 4h14a1.5 1.5 0 011.5 1.5v7A1.5 1.5 0 0119 20H5a2 2 0 01-2-2V8M16.5 15h.8',
    chat: 'M20 11.5a7.5 7.5 0 01-11 6.6L4 19.5l1.4-4.5A7.5 7.5 0 1120 11.5z',
    list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.6M4.5 12h.6M4.5 17.5h.6',
    camera: 'M4 7.5h3.5L9 5h6l1.5 2.5H20a1 1 0 011 1V18a1 1 0 01-1 1H4a1 1 0 01-1-1V8.5a1 1 0 011-1zM12 9.7a3.3 3.3 0 100 6.6 3.3 3.3 0 000-6.6z',
    filter: 'M4 6h16M7 12h10M10 18h4',
    edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
    // интерфейс
    env: 'M4 5h16a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1zM3 7l9 6 9-6',
    mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3M8.5 21h7',
    upload: 'M12 15V3M7 8l5-5 5 5M4 15v4a2 2 0 002 2h12a2 2 0 002-2v-4',
    close: 'M6 6l12 12M18 6L6 18',
    back: 'M15 6l-6 6 6 6',
    chev: 'M9 6l6 6-6 6',
    moon: 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',
    sun: 'M12 7a5 5 0 100 10 5 5 0 000-10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4',
    file: 'M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9zM14 3v6h6',
    send: 'M5 12h14M13 6l6 6-6 6',
    share: 'M12 3v13M7 8l5-5 5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6',
    check: 'M5 12l5 5 9-10',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5',
    wifi: 'M2 2l20 20M8.5 16.5a5 5 0 017 0M5 13a10 10 0 015.2-2.8M19 13a10 10 0 00-2.3-1.7M12 20h.01'
  };
  // Иконки, из которых выбирают при создании своей категории
  NZ.PICK_ICONS = ['key', 'car', 'fuel', 'plane', 'phone', 'laptop', 'book', 'sport', 'pet', 'child', 'game', 'tools', 'coins', 'house', 'cup', 'bag', 'heart', 'gift', 'repeat', 'briefcase', 'wrench', 'percent', 'basket', 'dots'];
  NZ.PICK_COLORS = ['#3D6FE0', '#3BA0E6', '#8E62E0', '#C44FB8', '#E0608C', '#E07A3F', '#D98E04', '#7D8F3A', '#A07850', '#6E7480'];

  NZ.icon = function (name, size) {
    const s = size || 20;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (NZ.ICONS[name] || NZ.ICONS.dots) + '"></path></svg>';
  };
  // Иконка категории: линия цвета категории на спокойной круглой подложке (.cat-ic)
  NZ.catIcon = function (id, size) {
    const s = size || 20;
    const c = NZ.cat ? NZ.cat(id) : { icon: 'dots', color: '#6E7480' };
    return '<span class="cat-ic" style="--c:' + c.color + ';width:' + Math.round(s * 1.8) + 'px;height:' + Math.round(s * 1.8) + 'px" aria-hidden="true">' + NZ.icon(c.icon, s) + '</span>';
  };
  // Иконка цели по её названию
  NZ.goalIcon = function (name) {
    const n = String(name || '').toLowerCase();
    const has = (r) => r.test(n);
    if (has(/отпуск|путеш|поездк|отдых|море|билет|самол|саяхат|демалыс|сапар|ұшақ|travel|trip|vacation|flight|holiday/)) return 'plane';
    if (has(/машин|авто|көлік|мәшине|\bcar\b/)) return 'car';
    if (has(/квартир|\bдом|жиль|ипотек|пәтер|үй|house|home|flat|apartment/)) return 'house';
    if (has(/ноут|компьют|macbook|laptop|notebook|computer/)) return 'laptop';
    if (has(/телефон|iphone|айфон|phone/)) return 'phone';
    if (has(/подушк|безопасн|резерв|қауіпсіз|қор|safety|emergency|cushion/)) return 'shield';
    return 'flag';
  };
})();
