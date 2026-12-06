#!/usr/bin/env node
/**
 * "חסרה תמונה" (אגן, בן 6/12): ההודעה המלאה נשמרת לבדיקה, שלוש דרכים למשוך,
 * ו-"נסה למשוך שוב" / "צרף תמונה" מהתור.
 * Run: node scripts/test-wa-tpl-image.js
 */
const path = require('path');
const { fakeDb } = require(path.join(__dirname, '_fake-db.js'));
const inb = require(path.join(__dirname, '..', 'api', '_wa-inbound.js'));
const T = require(path.join(__dirname, '..', 'api', '_wa-tpl-image.js'));
const { handleAdmin } = require(path.join(__dirname, '..', 'api', 'wa-inbound-drain.js'));
let failed = 0;
const check = (name, actual, expected) => JSON.stringify(actual) === JSON.stringify(expected)
  ? console.log('ok    ' + name)
  : (failed++, console.error(`FAIL  ${name}\n        expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`));

const MSG = 'הזמנת מרוכזת מס׳ PHR#26137\nתאריך: 06.12.2026\n\nהפירוט מצורף בתמונה.';
const NOW = 1796529612000;
const payload = (id, md) => ({ typeWebhook: 'incomingMessageReceived', idMessage: id, timestamp: NOW / 1000,
  senderData: { chatId: '972501234567@c.us', sender: '972501234567@c.us', chatName: 'אגן' }, messageData: md });
const seed = () => fakeDb({ meta: { orderCounter: 1550 },
  users: { '0501234567': { name: 'אגן', businessName: 'אגן ברזל בע"מ', customerId: '3150' } } });
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const img = () => ({ ok: true, status: 200, headers: { get: () => String(JPEG.length) }, arrayBuffer: async () => JPEG });
const no = st => ({ ok: false, status: st, text: async () => '{"message":"no"}' });
//  fetch מזויף: מה עונה כל כתובת
const fake = (calls, map) => async url => {
  const u = String(url);
  const k = u.includes('downloadFile') ? 'downloadFile' : u.includes('getMessage') ? 'getMessage' : u;
  calls.push(k);
  const h = map[k];
  return h ? h() : no(404);
};

(async () => {
  process.env.GREENAPI_ID_INSTANCE = '7107000000'; process.env.GREENAPI_TOKEN = 'SECRETTOK';

  check('media scan finds links at any depth', T.lgWaTplMedia({ a: { b: [{ url: 'https://x/1.jpg' }] }, c: 'not a link' }).urls, ['https://x/1.jpg']);
  check('media scan notices a thumbnail', !!T.lgWaTplMedia({ templateMessage: { jpegThumbnail: 'A'.repeat(300) } }).thumb, true);

  {
    //  קישור בתוך ההודעה עצמה → משם, בלי לשאול את GREEN API
    const md = { typeMessage: 'templateMessage', templateMessage: { contentText: MSG, imageMessage: { url: 'https://mmg/x.enc' } } };
    const p = inb.lgWaInboundParse(payload('B1', md));
    check('link inside the message is kept on the entry', p.entry.tplUrls, ['https://mmg/x.enc']);
    const db = seed(), calls = [];
    const r = await inb.lgWaInboundRecord(db, p.entry, NOW);
    const res = await inb.lgWaInboundProcess(db, r.key, { now: NOW + 1, by: 't', fetchImpl: fake(calls, { 'https://mmg/x.enc': img }) });
    const o = db._data.orders[res.orderIds[0]];
    check('…image taken from that link first', [calls, !!o.waMissingImage], [['https://mmg/x.enc'], false]);
    check('…probe says how', db._data.waMeta.tplProbe[r.key].got, 'url1');
  }
  {
    //  downloadFile נכשל → getMessage עם קישור → תמונה
    const md = { typeMessage: 'templateMessage', templateMessage: { contentText: MSG } };
    const db = seed(), calls = [];
    const r = await inb.lgWaInboundRecord(db, inb.lgWaInboundParse(payload('B2', md)).entry, NOW);
    const gm = () => ({ ok: true, status: 200, text: async () => JSON.stringify({ typeMessage: 'imageMessage', downloadUrl: 'https://cdn/gm.jpg' }) });
    const res = await inb.lgWaInboundProcess(db, r.key, { now: NOW + 1, by: 't',
      fetchImpl: fake(calls, { downloadFile: () => no(500), getMessage: gm, 'https://cdn/gm.jpg': img }) });
    const o = db._data.orders[res.orderIds[0]];
    check('downloadFile fails → getMessage link works', [calls, !!o.waMissingImage], [['downloadFile', 'getMessage', 'https://cdn/gm.jpg'], false]);
    const pr = db._data.waMeta.tplProbe[r.key];
    check('…probe keeps every try', pr.tries.map(t => [t.how, t.ok]), [['downloadFile', false], ['getMessage', true]]);
    check('…the token never lands in the probe', JSON.stringify(pr).includes('SECRETTOK'), false);
  }
  {
    //  הכל נכשל → חסרה תמונה, ואז "צרף תמונה" ו-"נסה שוב" מהתור
    const md = { typeMessage: 'templateMessage', templateMessage: { contentText: MSG } };
    const db = seed(), calls = [];
    const r = await inb.lgWaInboundRecord(db, inb.lgWaInboundParse(payload('B3', md)).entry, NOW);
    const res = await inb.lgWaInboundProcess(db, r.key, { now: NOW + 1, by: 't', fetchImpl: fake(calls, {}) });
    const id = res.orderIds[0];
    check('all fail → missing card', db._data.orders[id].waMissingImage, true);
    check('…probe records getMessage reply', typeof db._data.waMeta.tplProbe[r.key].tries, 'object');

    const r1 = await handleAdmin({ action: 'tpl-retry', orderId: id }, { db, by: '0500000000', fetchImpl: fake([], {}) });
    check('retry still nothing → clear message, still missing', [r1.ok, r1.code, db._data.orders[id].waMissingImage], [false, 'not-found', true]);

    const bad = await handleAdmin({ action: 'tpl-attach', orderId: id, dataUrl: 'data:image/jpeg;base64,AAAA' }, { db, by: '0500000000' });
    check('attach of a non-image is refused', [bad.ok, bad.code], [false, 'bad-image']);

    const ok = await handleAdmin({ action: 'tpl-attach', orderId: id, dataUrl: 'data:image/jpeg;base64,' + JPEG.toString('base64') }, { db, by: '0500000000', now: NOW + 5 });
    const o = db._data.orders[id];
    check('attach a screenshot → ok, sketch replaced, flag and note cleared',
      [ok.ok, String(db._data.sketches[id]).startsWith('data:image/jpeg;base64,'), !!o.waMissingImage, o.notes, o.waImageFixed.how],
      [true, true, false, '', 'attach']);
    const again = await handleAdmin({ action: 'tpl-attach', orderId: id, dataUrl: 'data:image/jpeg;base64,' + JPEG.toString('base64') }, { db, by: '0500000000' });
    check('…a second attach is refused (already has an image)', again.code, 'bad-order');
  }
  {
    const md = { typeMessage: 'templateMessage', templateMessage: { contentText: MSG } };
    const db = seed();
    const r = await inb.lgWaInboundRecord(db, inb.lgWaInboundParse(payload('B4', md)).entry, NOW);
    const res = await inb.lgWaInboundProcess(db, r.key, { now: NOW + 1, by: 't', fetchImpl: fake([], {}) });
    const id = res.orderIds[0];
    const ok = await handleAdmin({ action: 'tpl-retry', orderId: id }, { db, by: '0500000000',
      fetchImpl: fake([], { downloadFile: () => ({ ok: true, status: 200, text: async () => '{"downloadUrl":"https://cdn/late.jpg"}' }), 'https://cdn/late.jpg': img }) });
    check('retry that now works → image in, flag cleared', [ok.ok, !!db._data.orders[id].waMissingImage, db._data.orders[id].waImageFixed.how], [true, false, 'downloadFile']);
    const other = await handleAdmin({ action: 'tpl-retry', orderId: 'nope' }, { db, by: 'x' });
    check('unknown order refused', other.code, 'bad-order');
  }
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
