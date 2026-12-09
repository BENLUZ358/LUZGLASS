#!/usr/bin/env node
//  Mirala — שרת: קטלוג, קופה, תשלום בדיקה, יצירת הזמנה (בן, 8/12): node scripts/test-mirala-api.js
const { fakeDb } = require('./_fake-db.js');
const M = require('../api/_mirala.js'), C = require('../mirala-core.js');
let fail = 0;
const check = (name, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : `\n     expected ${JSON.stringify(exp)}, got ${JSON.stringify(got)}`)); };

const prices = { mir: { 4: { rect: 400, shape: 600 }, 5: { rect: 450, shape: 650 }, 6: { rect: 500, shape: 700 } }, tbl: { '08S': { plain: 380, temp: 520, shapeAdd: 15 } } };
const settings = { on: true, previewKey: 'sod123', ledOn: false, floatM2: 120, ledM2: 300, install: 250, cornersAdd: 60, minPol: 0.2, minTmp: 0.5,
  limits: { min: 10, maxW: 320, maxH: 222, floatMaxKg: 35 }, lead: { cut: 2, shape: 4, temp: 5, floatExtra: 1 },
  ship: { pickup: true, zones: [{ name: 'מרכז', price: 150, cities: ['רמת גן'] }] }, lacobel: [], tblSkus: { '08S': true, '06GAL': true }, mirSku: { 4: '4MIRM', 5: '5MIRM', 6: '6MIRM' } };
const seed = () => fakeDb({ meta: { mirala: { prices, settings }, orderCounter: 1500 },
  skuCatalog: { a: { code: '08S', name: 'זכוכית 8 שקוף' }, b: { code: '06GAL', name: 'גלינה 6' } } });
const mir = o => Object.assign({ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue' }, o);
const tbl = o => Object.assign({ type: 'tbl', sku: '08S', shape: 'rect', w: 120, h: 70, temp: true, under: 'legs' }, o);
const cust = { name: 'דנה כהן', phone: '050-1234567', email: 'dana@example.com', biz: null };
const ship = { kind: 'delivery', city: 'רמת גן', street: 'הרצל 1', floor: '2', lift: 'כן' };
const total = (cart, sh) => C.miralaCartCheck(cart, sh || ship, prices, settings).total;
let SKETCH = async () => 'data:image/png;base64,AAAA';
const call = (db, a, body, query) => M.handleMirala({ method: body ? 'POST' : 'GET', query: Object.assign({ mirala: '1', a, preview: 'sod123' }, query || {}), body: body || {} },
  { db, now: () => 1796700000000, sketch: (...x) => SKETCH(...x), provider: 'test' });

(async () => {
  let db = seed();
  let r = await call(db, 'catalog');
  check('P1 catalog: prices, no previewKey, Galina never offered', [r.status, r.body.on, !!r.body.prices, 'previewKey' in r.body.settings, r.body.tblGlass.map(g => g.sku)], [200, true, true, false, ['08S']]);
  db._data.meta.mirala.settings.on = false;
  r = await call(db, 'catalog', null, { preview: '' });
  check('P1b site off → only on:false, no prices', [r.body.on, r.body.prices], [false, undefined]);
  r = await call(db, 'catalog', null, { preview: 'sod123' });
  check('P1c site off + right preview key → full catalog', [r.body.on, !!r.body.prices], [true, true]);
  r = await call(db, 'checkout', { cart: [mir()], ship, customer: cust, seen_total: total([mir()]) }, { preview: '' });
  check('P1d checkout refused while site off (no preview)', r.status, 403);
  db._data.meta.mirala.settings.on = true;

  const cart = [mir({ price: 1 }), tbl({ price: 1 })];
  r = await call(db, 'checkout', { cart, ship, customer: cust, seen_total: total(cart) });
  const pid = r.body.pid, pend = db._data.waMeta.miralaPending[pid];
  check('P2 fake price in cart ignored: pending total is the server price', [r.status, pend.total, pend.cart.map(c => c.price)],
    [200, total(cart), cart.map(c => Math.round(C.miralaPrice(c, prices, settings).total))]);
  check('P2b test provider gives a pay-test page link', /pay-test\.html\?pid=/.test(r.body.payUrl), true);
  r = await call(db, 'checkout', { cart: [mir({ hang: 'float', w: 150, h: 200, thick: 6 })], ship, customer: cust, seen_total: 1 });
  check('P3 floating 45kg → 400 with Hebrew message', [r.status, /35/.test(r.body.error)], [400, true]);
  r = await call(db, 'checkout', { cart: [mir({ install: true })], ship: { kind: 'pickup' }, customer: cust, seen_total: 1 });
  check('P4 install + pickup → 400', [r.status, /הרכבה/.test(r.body.error)], [400, true]);
  r = await call(db, 'checkout', { cart: [mir()], ship, customer: cust, seen_total: total([mir()]) - 50 });
  check('P5 seen total differs → 409 with the new total', [r.status, r.body.newTotal], [409, total([mir()])]);
  r = await call(db, 'checkout', { cart: [mir()], ship, customer: Object.assign({}, cust, { phone: '123' }), seen_total: total([mir()]) });
  check('P5b bad phone → 400', r.status, 400);
  r = await call(db, 'checkout', { cart: [mir()], ship: Object.assign({}, ship, { street: '' }), customer: cust, seen_total: total([mir()]) });
  check('P5c delivery without street → 400', r.status, 400);

  //  P6 — תשלום פעמיים = הזמנה אחת
  const a = await call(db, 'paytest', { pid, ok: true }), b = await call(db, 'paytest', { pid, ok: true });
  const orders = Object.values(db._data.orders || {});
  check('P6 paid twice → one order, same id both times', [orders.length, a.body.orderId === b.body.orderId, !!a.body.orderId], [1, true, true]);
  const o = orders[0], id = a.body.orderId, tok = db._data.waMeta.miralaPending[pid].token;
  check('P7a order: card 99, manual (ready/invoice work), Mirala marked, queue stage', [o.customerId, o.source, o.stage, !!o.mirala, o.mirala.total, o.orderNum],
    ['99', 'manual', '', true, total(cart), 'L1501']);
  check('P7b manualOrders record with the phone', db._data.waMeta.manualOrders[id], { phone: '0501234567', original: 'send', customerId: '99', privateName: 'דנה כהן', at: 1796700000000, by: 'mirala' });
  check('P7c items: mirror SKU by thickness, table SKU, sizes in mm', o.items.map(i => [i.sku, i.w, i.h]), [['5MIRM', 600, 900], ['08S', 1200, 700]]);
  check('P7d sketch saved, token → order', [db._data.sketches[id], db._data.waMeta.miralaToken[tok]], ['data:image/png;base64,AAAA', id]);
  check('P7e "received" WhatsApp queued to the customer', Object.values(db._data.waOutbox || {}).map(m => [m.kind, m.to, m.orderIds[0]]), [['mirala', '0501234567', id]]);
  check('P7f privateName + sketchName for Hashavshevet line', [o.privateName, o.sketchName], ['דנה כהן', 'Mirala ' + o.mirala.num]);

  //  P8 — paytest רק בספק בדיקה
  r = await M.handleMirala({ method: 'POST', query: { mirala: '1', a: 'paytest' }, body: { pid, ok: true } }, { db, now: () => 1, sketch: async () => '', provider: 'real' });
  check('P8 paytest refused when provider is not test', r.status, 404);
  //  ביטול בדף התשלום — ההזמנה לא נוצרת
  db = seed();
  r = await call(db, 'checkout', { cart: [mir()], ship, customer: cust, seen_total: total([mir()]) });
  const c = await call(db, 'paytest', { pid: r.body.pid, ok: false });
  check('P9 cancel on pay page → back to checkout, no order', [/#checkout/.test(c.body.redirect), db._data.orders], [true, undefined]);
  check('P10 unknown pid → 404', (await call(db, 'paytest', { pid: 'nope', ok: true })).status, 404);

  const realCat = ['4MIRM', '5MIRM', '5MIRS', '5MIRR', '6MIRM', '6MIRS'].map(code => ({ code }));
  check('P11 mirror code from the catalog: shape→MIRS, round→MIRR, rect→MIRM, 4mm shape (no 4MIRS)→4MIRM',
    [mir(), mir({ shape: 'round' }), mir({ shape: 'rect' }), mir({ thick: 4 })].map(it => M.lgMiralaMirSku(it, settings, realCat)), ['5MIRS', '5MIRR', '5MIRM', '4MIRM']);
  const tCat = ['10SM', '10SMH', '08HM'].map(code => ({ code }));
  check('P12 table code follows tempering: 10SM+temp→10SMH, 10SMH plain→10SM, no tempered code→stays',
    [tbl({ sku: '10SM', temp: true }), tbl({ sku: '10SMH', temp: false }), tbl({ sku: '08HM', temp: true }), tbl({ sku: '10SM', temp: false })].map(it => M.lgMiralaTblSku(it, tCat)), ['10SMH', '10SM', '08HM', '10SM']);
  //  S — מעקב וביטול
  db = seed();
  r = await call(db, 'checkout', { cart: [mir()], ship, customer: cust, seen_total: total([mir()]) });
  const p2 = await call(db, 'paytest', { pid: r.body.pid, ok: true }), oid = p2.body.orderId, tk = db._data.waMeta.miralaPending[r.body.pid].token;
  check('S1 unknown token → 404', (await call(db, 'status', null, { t: 'x'.repeat(24) })).status, 404);
  let st = await call(db, 'status', null, { t: tk });
  check('S2a new order: step 0, can cancel, items + total, no phone', [st.status, st.body.stageStep, st.body.canCancel, st.body.items.length, st.body.total, JSON.stringify(st.body).includes('0501234567')],
    [200, 0, true, 1, total([mir()]), false]);
  db._data.orders[oid].stage = 'chash';
  check('S2b queue for drafter (chash) → step 1, can cancel', [(await call(db, 'status', null, { t: tk })).body.stageStep, (await call(db, 'status', null, { t: tk })).body.canCancel], [1, true]);
  db._data.orders[oid].stage = 'opty';
  st = await call(db, 'status', null, { t: tk });
  const cx = await call(db, 'cancel', { t: tk });
  check('S2c opty → step 2, cannot cancel, cancel 409 and order untouched', [st.body.stageStep, st.body.canCancel, cx.status, db._data.orders[oid].stage], [2, false, 409, 'opty']);
  db._data.orders[oid].stage = 'done';
  check('S2d done = ready → step 3; collected → step 4', [(await call(db, 'status', null, { t: tk })).body.stageStep, (db._data.orders[oid].stage = 'collected', (await call(db, 'status', null, { t: tk })).body.stageStep)], [3, 4]);
  db._data.orders[oid].stage = 'chash';
  const ok = await call(db, 'cancel', { t: tk });
  const rf = (db._data.waMeta.miralaRefunds || {})[oid] || {};
  check('S3 cancel: order removed, copy kept, refund to do with the amount, customer told', [ok.status, db._data.orders[oid], !!db._data.waMeta.miralaCancels[oid].order, rf.amount, rf.done,
    Object.values(db._data.waOutbox).filter(m => m.kind === 'mirala').length], [200, undefined, true, total([mir()]), false, 2]);
  st = await call(db, 'status', null, { t: tk });
  check('S4 after cancel: status says cancelled, cancel again 409', [st.body.cancelled, (await call(db, 'cancel', { t: tk })).status], [true, 409]);
  check('S5 eta skips Friday/Saturday', M.lgMiralaEta(Date.UTC(2026, 11, 10, 8), 2), '2026-12-14');

  //  F — תיקוני סקירה
  const pay = async (db, cart, sh) => { const c = await call(db, 'checkout', { cart, ship: sh || ship, customer: cust, seen_total: total(cart, sh) }); const p = await call(db, 'paytest', { pid: c.body.pid, ok: true }); return { pid: c.body.pid, id: p.body.orderId, tok: db._data.waMeta.miralaPending[c.body.pid].token }; };
  db = seed(); let f = await pay(db, [mir()]);
  await call(db, 'cancel', { t: f.tok });
  r = await call(db, 'paytest', { pid: f.pid, ok: true });
  check('F1 payment confirmed again after cancel → no order back, counter unchanged, pending cancelled',
    [db._data.orders && db._data.orders[f.id], db._data.meta.orderCounter, db._data.waMeta.miralaPending[f.pid].status, (await call(db, 'status', null, { t: f.tok })).body.cancelled], [undefined, 1501, 'cancelled', true]);
  db = seed(); f = await pay(db, [mir()]);
  db._data.orders[f.id].items[0].optyJob = 'M00600';
  check('F2a glass already linked to OptyWay → cannot cancel even in the queue', [(await call(db, 'status', null, { t: f.tok })).body.canCancel, (await call(db, 'cancel', { t: f.tok })).status, !!db._data.orders[f.id]], [false, 409, true]);
  delete db._data.orders[f.id].items[0].optyJob; db._data.orders[f.id].stage = 'drafter';
  check('F2b at the drafter → cannot cancel', (await call(db, 'cancel', { t: f.tok })).status, 409);
  db._data.orders[f.id].stage = ''; db._data.orders[f.id].hashavshevet = { sentAt: 5 };
  check('F2c already sent to Hashavshevet → cannot cancel', (await call(db, 'cancel', { t: f.tok })).status, 409);
  db = seed(); f = await pay(db, [mir()]);
  const oref = db.ref.bind(db); db.ref = p => { const r = oref(p); if (p === 'orders/' + f.id) r.transaction = async () => { throw new Error('boom'); }; return r; };
  try { await call(db, 'cancel', { t: f.tok }); } catch (e) {}
  db.ref = oref;
  check('F3 cancel writes the copy first: a crash mid-way keeps the order and the copy', [!!db._data.orders[f.id], !!(db._data.waMeta.miralaCancels || {})[f.id]], [true, true]);
  db = seed();
  r = await call(db, 'checkout', { cart: [mir()], ship, customer: cust, seen_total: total([mir()]) }, { preview: '' });
  check('F4 test payment only with the preview code (site open, no real provider)', r.status, 403);
  r = await call(db, 'checkout', { cart: [tbl({ shape: 'constructor' })], ship, customer: cust, seen_total: 1 });
  const r2 = await call(db, 'checkout', { cart: [mir({ hang: 'nails' })], ship, customer: cust, seen_total: 1 });
  check('F5 forged shape / hanging refused', [r.status, r2.status], [400, 400]);
  db = seed(); SKETCH = async () => { throw new Error('canvas'); };
  f = await pay(db, [mir()]); SKETCH = async () => 'data:image/png;base64,AAAA';
  check('F6 drawing fails → order still created, marked, error recorded', [!!db._data.orders[f.id], db._data.orders[f.id].hasSketch, !!db._data.waMeta.miralaToken[f.tok], Object.keys(db._data.waMeta.miralaErrors || {}).length], [true, false, true, 1]);
  db = seed(); f = await pay(db, [mir()]);
  const g = await pay(db, [mir()], { kind: 'pickup' });
  check('F7 delivery order is a delivery customer; pickup is not', [db._data.orders[f.id].deliveryClient, db._data.orders[g.id].deliveryClient], [true, false]);
  const hs = require('fs').readFileSync(require('path').join(__dirname, '..', 'api', 'hashavshevet-order.js'), 'utf8');
  check('F8 site orders are held back from Hashavshevet (invoice by hand until the accountant decides)', hs.indexOf("code: 'mirala-manual'") > 0 && hs.indexOf("code: 'mirala-manual'") < hs.indexOf('const accountKey = await pickAccountKey'), true);
  check('F9 drawing sizes in mm', require('../api/_mirala-sketch.js').lgMiralaSketchRow({ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue' }, {}).lines[0], 'מידה: 600 × 900 מ"מ');
  { const SK = require('../api/_mirala-sketch.js'), row = SK.lgMiralaSketchRow({ type: 'mir', shape: 'z05', w: 90, h: 76, thick: 5, hang: 'glue', flip: true }, {});
    const png = await SK.lgMiralaSketch({ title: 'בדיקה', sub: '' }, [row]);
    check('F10 ZGAGI shape: drawing named like the model, flipped noted, picture made', [row.title, row.lines.includes('הצורה הפוכה'), String(png).startsWith('data:image/png') && png.length > 5000], ['מראה שעועית — הפוכה', true, true]); }
  { const SK = require('../api/_mirala-sketch.js'), row = SK.lgMiralaSketchRow({ type: 'mir', shape: 'z05', w: 90, h: 76, thick: 5, hang: 'glue', flip: true }, {});
    const st = SK.lgMiralaSketchRow({ type: 'mir', shape: 'z05', w: 120, h: 76, thick: 5, hang: 'glue', sku: '5MIRS' }, {}), joined = st.lines.join(' | ');
    check('F11 factory drawing: flipped in the title, seen from the front, model file + original size, uneven stretch spelled out',
      [row.title, /מבט מלפנים/.test(row.lines.join(' ')), /דגם: שעועית · צורתית 5 \| קובץ השרטוט: Mirors\.dwg/.test(joined), /מקור 900 × 756 מ"מ/.test(joined), /רוחב ×1\.33, גובה ×1.01/.test(joined), /מתיחה/.test(row.lines.join(' '))],
      ['מראה שעועית — הפוכה', true, true, true, true, false]); }

  //  F12–F15 — לד, קרשים, פירוק מחיר, משלוח כבוי (בן, 9/12)
  { db = seed(); db._data.meta.mirala.settings.ledOn = true;
    const on = Object.assign({}, settings, { ledOn: true }), it = mir({ hang: 'float', led: true, ledColor: 'neutral', power: 'no', install: true });
    const c = await call(db, 'checkout', { cart: [it], ship, customer: cust, seen_total: C.miralaCartCheck([it], ship, prices, on).total });
    const p = await call(db, 'paytest', { pid: c.body.pid, ok: true }), o = db._data.orders[p.body.orderId], x = o.items[0];
    check('F12 LED colour + power point kept; price split per part on the item; delivery and quote number on the order',
      [c.status, x.miralaOpts.ledColor, x.miralaOpts.power, x.priceLines.map(l => l.key), x.priceLines.reduce((t, l) => t + l.amount, 0) === x.price, o.mirala.quote, o.mirala.shipPrice],
      [200, 'neutral', 'no', ['mirror', 'float', 'led', 'install'], true, C.miralaQuoteId([it]), 150]);
    const glued = mir({ led: true, ledColor: 'cool' });
    check('F13 LED on a glued mirror refused by the server', (await call(db, 'checkout', { cart: [glued], ship, customer: cust, seen_total: 1 })).status, 400); }
  { const SK = require('../api/_mirala-sketch.js'), row = SK.lgMiralaSketchRow({ type: 'mir', shape: 'rect', w: 80, h: 100, thick: 5, hang: 'float', led: true, ledColor: 'neutral', power: 'yes' }, {}), t = row.lines.join(' | ');
    check('F14 factory drawing: LED colour + touch switch + power point, suggested battens, weight',
      [/לד: טבעי · 4000 קלווין/.test(t), /מתג מגע/.test(t), /נקודת חשמל: יש/.test(t), /קרשים — מוצע/.test(t), /מספר קרשים: 2 · אורך 70 ס"מ/.test(t), /15% ו-85%/.test(t), /משקל: ~10 ק"ג/.test(t)], [true, true, true, true, true, true, true]); }
  { db = seed(); db._data.meta.mirala.settings.ship = { delivery: false, pickup: true, zones: settings.ship.zones };
    r = await call(db, 'checkout', { cart: [mir()], ship, customer: cust, seen_total: total([mir()]) });
    const pk = await call(db, 'checkout', { cart: [mir()], ship: { kind: 'pickup' }, customer: cust, seen_total: total([mir()], { kind: 'pickup' }) });
    check('F15 delivery switched off: delivery refused with a clear reason, pickup works', [r.status, /איסוף/.test(r.body.error), pk.status], [400, true, 200]); }
  { db = seed(); const it = mir({ hang: 'float' }), it2 = mir({ shape: 'rect' });
    const c = await call(db, 'checkout', { cart: [it, it2], ship, customer: cust, seen_total: total([it, it2]) });
    db._data.meta.mirala.prices.mir[5].shape = 9999;                              //  המחיר שונה בין הקופה לתשלום
    const p = await call(db, 'paytest', { pid: c.body.pid, ok: true }), o = db._data.orders[p.body.orderId];
    check('F16 price split frozen at checkout (price list changed before payment); quote number per item',
      [o.items[0].priceLines.every(l => l.amount >= 0), o.items[0].priceLines.reduce((t, l) => t + l.amount, 0) === o.items[0].price, o.items[0].priceLines[0].amount < 9999 * 0.54, o.items.map(x => x.quote), o.mirala.quote],
      [true, true, true, [C.miralaQuoteId([it]), C.miralaQuoteId([it2])], C.miralaQuoteId([it]) + ', ' + C.miralaQuoteId([it2])]); }
  console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
