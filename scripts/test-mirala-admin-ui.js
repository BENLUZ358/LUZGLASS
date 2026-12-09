#!/usr/bin/env node
//  Mirala — הלשונית 🛒 בתוך pricelists.html, בדפדפן מדומה (בן, 8/12): node scripts/test-mirala-admin-ui.js
//  צריך jsdom: npm i --no-save jsdom
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom'), { fakeDb } = require('./_fake-db.js');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fail = 0;
const check = (name, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : `\n     expected ${JSON.stringify(exp)}, got ${JSON.stringify(got)}`)); };
const tick = () => new Promise(r => setTimeout(r, 20));

(async () => {
  const html = read('pricelists.html').replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g, '');
  const db = fakeDb({ meta: {} });
  //  runScripts:'dangerously' — כמו דפדפן: הסקריפט של הדף רץ, ו-onchange/onclick עובדים
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://luzglass.vercel.app/pricelists.html', beforeParse(w) {
    Object.assign(w, { _lgDb: db, lgEsc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'),
      lgJsStr: s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"), lgRequireAuthAsync: async () => null,
      firebase: { auth: () => ({ currentUser: { email: 'admin@test' } }) }, confirm: () => true, scrollTo() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.eval(read('pricelists-logic.js')); w.eval(read('mirala-shapes.js') + ';window.MIRALA_ZSHAPES=MIRALA_ZSHAPES;'); w.eval(read('mirala-core.js')); w.eval(read('mirala-admin.js'));
  } });
  const w = dom.window;
  w.eval(`CAT = [{ code: '08S', name: 'זכוכית 8', kind: 'glass' }, { code: '06GAL', name: 'גלינה 6', kind: 'glass' }]`);
  const $ = s => w.document.querySelector(s), set = (lab, v) => { const el = $(`[aria-label="${lab}"]`); el.value = v; el.dispatchEvent(new w.Event('change')); };

  w.eval(`pick('__mir')`); await tick();
  check('U1 tab opens with defaults and shows "not saved yet"', [!!$('[aria-label="מלבן 5"]'), $('[aria-label="מלבן 5"]').value, /עוד לא נשמר/.test($('#mirBar').textContent)], [true, '450', true]);
  check('U2 Galina not offered for tables', [!!$('[aria-label="רגיל 08S"]'), !!$('[aria-label="רגיל 06GAL"]')], [true, false]);
  set('מלבן 5', '500'); set('רגיל 08S', '380'); set('מחוסם 08S', '520');
  $('[aria-label="מוצג 08S"]').checked = true; $('[aria-label="מוצג 08S"]').dispatchEvent(new w.Event('change'));
  check('U3 live sample: 120×70 tempered = 0.84 m² × 520 = ₪437', /₪437/.test($('#mirPrev').textContent), true);
  set('צורה 5', 'abc'); $('#okMir').click(); await tick();
  check('U4 bad number → not saved', db._data.meta.mirala == null, true);
  set('צורה 5', '650'); $('#okMir').click(); await tick(); await tick();
  const m = db._data.meta.mirala || {};
  check('U5 saved: numbers as numbers, table sku shown, site still off', [m.prices && m.prices.mir[5].rect, m.prices && m.prices.tbl['08S'], m.settings && m.settings.tblSkus['08S'], m.settings && m.settings.on],
    [500, { plain: 380, temp: 520, shapeAdd: 0 }, true, false]);
  check('U6 after save the bar is gone', $('#mirBar').textContent.trim(), '');
  //  U7 — החזרים לביצוע (הזמנה שבוטלה באתר)
  db._data.waMeta = { miralaRefunds: { o1: { amount: 501, num: 'M-1501', name: 'דנה כהן', phone: '0501234567', paidAt: 1, at: 2, done: false },
    o2: { amount: 90, num: 'M-1400', name: 'ישן', at: 1, done: true } } };
  w.eval(`pick('__mir')`); await tick(); await tick();
  const rf = $('#mirRefunds');
  check('U7 open refunds listed (done ones hidden)', [!!rf, rf && /M-1501/.test(rf.textContent), rf && /₪501/.test(rf.textContent), rf && /M-1400/.test(rf.textContent)], [true, true, true, false]);
  $('[aria-label="הוחזר M-1501"]').click(); await tick(); await tick();
  check('U7b "returned" marks it done and it leaves the list', [db._data.waMeta.miralaRefunds.o1.done, !!db._data.waMeta.miralaRefunds.o1.doneAt, !$('#mirRefunds')], [true, true, true]);
  //  U8 — כתובת איסוף ומספר וואטסאפ של האתר
  w.eval(`pick('__mir')`); await tick();
  set('כתובת איסוף', 'הרצל 5, חולון · א׳–ה׳ 8–16'); set('וואטסאפ של האתר', '050-111-2222');
  $('#okMir').click(); await tick(); await tick();
  check('U8 pickup address and site WhatsApp number saved', [db._data.meta.mirala.settings.pickupAddr, db._data.meta.mirala.settings.wa], ['הרצל 5, חולון · א׳–ה׳ 8–16', '972501112222']);
  console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
