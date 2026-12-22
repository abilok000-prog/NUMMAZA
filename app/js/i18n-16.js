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
  add({}, {}, {});

  /* ===== конверты, цели, свои категории ===== */
  add({}, {}, {});

  /* ===== профиль, почта, восстановление пароля ===== */
  add({}, {}, {});

  /* ===== выписка ===== */
  add({}, {}, {});
})();
