#!/usr/bin/env node
/**
 * אגן ברזל (בן, 3/12): הזמנת הבוקר מגיעה כהודעה עסקית "הפירוט מצורף בתמונה".
 * וואטסאפ מעביר רק את הטקסט → מנסים למשוך את התמונה (downloadFile). הצליח → סקיצה רגילה.
 * לא הצליח → בכל זאת כרטיס בתור: "חסרה תמונה", שלא ייעלם בשקט.
 * Run: node scripts/test-wa-template-image.js
 */
const path = require('path');
const { fakeDb } = require(path.join(__dirname, '_fake-db.js'));
const inb = require(path.join(__dirname, '..', 'api', '_wa-inbound.js'));
let failed = 0;
const check = (name, actual, expected) => JSON.stringify(actual) === JSON.stringify(expected)
  ? console.log('ok    ' + name)
  : (failed++, console.error(`FAIL  ${name}\n        expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`));

const MSG = 'הזמנת מרוכזת מס׳ PHR#26134\nתאריך: 03.12.2026\n\nהפירוט מצורף בתמונה.';
const NOW = 1796270545000;
const tpl = t => ({ typeMessage: 'templateMessage', templateMessage: { contentText: t } });
const payload = (id, md, chatId) => ({ typeWebhook: 'incomingMessageReceived', idMessage: id, timestamp: NOW / 1000,
  senderData: { chatId: chatId || '972501234567@c.us', sender: chatId || '972501234567@c.us', chatName: 'אגן' }, messageData: md });
const seed = () => fakeDb({ meta: { orderCounter: 1500 },
  users: { '0501234567': { name: 'אגן', businessName: 'אגן ברזל בע"מ', customerId: '3150' } } });
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const okFetch = calls => async (url, opt) => {
  calls.push(String(url).includes('downloadFile') ? 'downloadFile' : 'get');
  if (String(url).includes('downloadFile')) return { ok: true, status: 200, json: async () => ({ downloadUrl: 'https://cdn/x.jpg' }) };
  return { ok: true, status: 200, headers: { get: () => String(JPEG.length) }, arrayBuffer: async () => JPEG };
};
const badFetch = calls => async url => { calls.push('downloadFile'); return { ok: false, status: 400, json: async () => ({}) }; };

(async () => {
  process.env.GREENAPI_ID_INSTANCE = '7107000000'; process.env.GREENAPI_TOKEN = 'tok';
  {
    const p = inb.lgWaInboundParse(payload('A1', tpl(MSG)));
    check('template "מצורף בתמונה" is recorded (kind tplimg)', [p.action, p.entry && p.entry.kind], ['record', 'tplimg']);
    check('…the customer order number becomes the caption', p.entry.caption, 'PHR#26134');
    check('…the text is kept', p.entry.text.includes('מצורף בתמונה'), true);
    check('a template with no order stays ignored', inb.lgWaInboundParse(payload('A2', tpl('בוקר טוב'))).action, 'ignore');
    check('a template in a group stays ignored', inb.lgWaInboundParse(payload('A3', tpl(MSG), '120363000000@g.us')).action, 'ignore');
  }
  {
    const db = seed(), calls = [];
    const r = await inb.lgWaInboundRecord(db, inb.lgWaInboundParse(payload('A4', tpl(MSG))).entry, NOW);
    const res = await inb.lgWaInboundProcess(db, r.key, { now: NOW + 100, by: 't', fetchImpl: okFetch(calls) });
    const o = db._data.orders[res.orderIds[0]];
    check('image pulled → ok, one order', [res.ok, res.orderIds.length], [true, 1]);
    check('…asked GREEN API for the file by message id, then downloaded it', calls, ['downloadFile', 'get']);
    check('…the sketch is the real image', String(db._data.sketches[o.id]).startsWith('data:image/jpeg;base64,'), true);
    check('…in the queue, Agan, named by the order number, no missing flag', [o.stage, o.orderClient, o.sketchName, !!o.waMissingImage], ['', 'אגן ברזל בע"מ', 'PHR#26134', false]);
  }
  {
    const db = seed(), calls = [];
    const r = await inb.lgWaInboundRecord(db, inb.lgWaInboundParse(payload('A5', tpl(MSG))).entry, NOW);
    const res = await inb.lgWaInboundProcess(db, r.key, { now: NOW + 100, by: 't', fetchImpl: badFetch(calls) });
    const o = db._data.orders[res.orderIds[0]];
    check('image not available → still ok, one order in the queue', [res.ok, res.orderIds.length, o && o.stage], [true, 1, '']);
    check('…marked "missing image", named by the order number', [o.waMissingImage, o.sketchName], [true, 'PHR#26134']);
    check('…the sketch shows the message and "חסרה תמונה"', /^data:image\/svg/.test(db._data.sketches[o.id]) && decodeURIComponent(String(db._data.sketches[o.id])).includes('חסרה תמונה') || String(db._data.sketches[o.id]).includes('חסרה'), true);
    check('…a note says what to do', /חסרה תמונה/.test(o.notes), true);
    check('…the inbox entry is done (no retries)', db._data.waInbound[r.key].state, 'done');
  }
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
