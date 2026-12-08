#!/usr/bin/env node
//  Mirala — הודעות וואטסאפ בנוסח Mirala (בן, 8/12): node scripts/test-mirala-wa.js
const { fakeDb } = require('./_fake-db.js');
const P = require('../api/_wa-provider');
const core = require('../api/_wa-drain-core');
const { lgWaEnqueue } = require('../api/_wa-outbox');
let fail = 0;
const check = (name, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : `\n     expected ${JSON.stringify(exp)}, got ${JSON.stringify(got)}`)); };

const TOK = 'T'.repeat(24);
const mOrder = (o) => Object.assign({ source: 'manual', customerId: '99', orderNum: 'L1501', privateName: 'דנה כהן', sketchName: 'Mirala M-1501', stage: 'done',
  manualNotify: { phone: '0501234567', original: 'send' }, mirala: { token: TOK, num: 'M-1501', total: 501, lead: 4, ship: { kind: 'pickup' } } }, o);
const seed = orders => fakeDb({ orders, waMeta: { manualOrders: { o1: { phone: '0501234567', original: 'send', customerId: '99', privateName: 'דנה כהן', at: 1, by: 'mirala' },
  p1: { phone: '0529999999', original: 'send', customerId: '99', privateName: 'משה', at: 1, by: 'ben' } } } });
const sent = [];
const prov = { name: 'fake', configured: true, checksState: false, globalSlot: false, maxPerRun: 9, nextGap: () => 0, gate: () => ({ allowed: true }),
  send: async f => { sent.push({ to: f.to, text: P.renderText(f) }); return { ok: true, messageId: 'm' + sent.length, httpStatus: 200 }; } };
const drain = async db => core.drainKeys(db, prov, Object.keys(db._data.waOutbox || {}), 'test', Date.now(), 60000);
const q = (db, e) => lgWaEnqueue(db, Object.assign({ to: '0501234567', clientName: 'דנה כהן', orderNums: ['L1501'], sketchNames: ['Mirala M-1501'], orderIds: ['o1'], queuedBy: 'test', accountKey: '99' }, e));

(async () => {
  //  W1 — "מוכן" על הזמנת Mirala
  let db = seed({ o1: mOrder() });
  await q(db, { kind: 'ready' }); sent.length = 0; await drain(db);
  const t = (sent[0] || {}).text || '';
  check('W1 ready on a Mirala order: to the customer, Mirala wording + tracking link, no LuzGlass name', [sent.length, (sent[0] || {}).to, /Mirala/.test(t), t.includes('#status/' + TOK), /LuzGlass|לוז|סקיצ/.test(t), /איסוף/.test(t)],
    [1, '0501234567', true, true, false, true]);
  db = seed({ o1: mOrder({ mirala: Object.assign(mOrder().mirala, { ship: { kind: 'delivery', city: 'רמת גן' } }) }) });
  await q(db, { kind: 'ready' }); sent.length = 0; await drain(db);
  check('W1b delivery order: "ready, we will coordinate delivery"', /משלוח/.test((sent[0] || {}).text || ''), true);

  db = seed({ o1: mOrder() }); db._data.meta = { mirala: { settings: { pickupAddr: 'הרצל 5, חולון · א׳–ה׳ 8:00–16:00' } } };
  await q(db, { kind: 'ready' }); sent.length = 0; await drain(db);
  check('W6 pickup ready message carries the address and hours from the Mirala tab', /הרצל 5, חולון/.test((sent[0] || {}).text || ''), true);

  //  W3 — "התקבלה" (kind mirala) נשלחת ולא מסמנת את "מוכן" כנשלח
  db = seed({ o1: mOrder({ stage: '' }) });
  await q(db, { kind: 'mirala', extraLines: ['היי דנה', '', 'Mirala'], keySuffix: 'received' }); sent.length = 0; await drain(db);
  check('W3 received message goes out with its own lines; ready stamp untouched', [sent.length, (sent[0] || {}).text, !!db._data.orders.o1.whatsapp, !!db._data.orders.o1.miralaWa],
    [1, 'היי דנה\n\nMirala', false, true]);

  //  W4 — ביטול: ההזמנה נמחקה, ההודעה יוצאת מהעותק, ההזמנה לא חוזרת לחיים
  db = seed({});
  db._data.waMeta.miralaCancels = { o1: { order: mOrder({ stage: 'chash' }), at: 1 } };
  await q(db, { kind: 'mirala', extraLines: ['בוטלה'], keySuffix: 'cancelled' }); sent.length = 0; await drain(db);
  check('W4 cancel message sent from the kept copy, order not recreated', [sent.length, (sent[0] || {}).to, (db._data.orders || {}).o1], [1, '0501234567', undefined]);

  //  W5 — kind mirala על הזמנה ידנית רגילה (לא מהאתר) — חסום
  db = seed({ p1: { source: 'manual', customerId: '99', orderNum: 'L9' } });
  await q(db, { kind: 'mirala', to: '0529999999', orderIds: ['p1'], extraLines: ['x'] }); sent.length = 0; await drain(db);
  check('W5 mirala kind on a plain manual order is blocked', sent.length, 0);

  //  W2 — הזמנה ידנית רגילה: "מוכן" בנוסח הקיים בדיוק
  db = seed({ p1: { source: 'manual', customerId: '99', orderNum: 'L9' } });
  await q(db, { kind: 'ready', to: '0529999999', clientName: 'דנה', orderNums: ['L1'], sketchNames: ['ש1'], orderIds: ['p1'] }); sent.length = 0; await drain(db);
  check('W2 plain manual ready text unchanged', (sent[0] || {}).text,
    "שלום דנה,\n\nסקיצה אחת מוכנה לאיסוף.\n• ש1\n\nלפרטים נוספים בפורטל:\nhttps://luzglass.vercel.app/portal.html?tab=ready\n\nלוז זגגות ומראות האחים בע\"מ");

  console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
