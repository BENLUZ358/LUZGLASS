'use strict';
// DB-00004 — שליחת החשבונית והסקיצות ללקוח, מיד, בערוץ שבו ההזמנות הגיעו (בן, 29/10).
//   • וואטסאפ → תור waOutbox + שליחה מיידית (drain) עם קבצים
//   • מייל (שולח מקושר) → תור המייל, הסקריפט מושך כל קובץ ב-outbox-file
//   • פורטל → לא נשלח כלום; חסרה סקיצה → נשלח עם הסקיצות שיש (בן, 4/11); ניסיון → מדלגים; פעם אחת בלבד
// Run: node scripts/test-invoice-deliver.js
const assert = require('node:assert/strict');
const path = require('node:path');
const { fakeDb } = require('./_fake-db');

const sa = id => JSON.stringify({ project_id: id, client_email: 'x@y', private_key: 'k' });
process.env.FIREBASE_SERVICE_ACCOUNT = sa('luz-glass-test');
process.env.EMAIL_ONLY_TO = 'client@shop.co.il';
delete process.env.WA_PROVIDER;

const D = require('../api/_invoice-deliver');
const ob = require('../api/_email-outbox');
const core = require('../api/_wa-drain-core');
const { renderText } = require('../api/_wa-provider');
const { handleUpload } = require('../api/_invoice-upload');

//  קבצים אמיתיים — מאז 2/11 החשבונית והסקיצות מתאחדות לקובץ PDF אחד, וזה דורש PDF ותמונה קריאים
const { PDFDocument } = require('pdf-lib');
const { createCanvas } = require('@napi-rs/canvas');
let PDF, JPG;
async function fixtures() {
  const d = await PDFDocument.create(); d.addPage([595, 842]);
  PDF = Buffer.from(await d.save()).toString('base64');
  const c = createCanvas(40, 30); c.getContext('2d').fillRect(0, 0, 40, 30);
  JPG = 'data:image/jpeg;base64,' + c.toBuffer('image/jpeg').toString('base64');
}
const GROUP = '120363000000000001@g.us';
const NOW = 1793280000000;

const rec = over => ({ state: 'ready', docNumber: '67346', date: '2026-10-29', client: 'אגן ברזל', clientPhone: '0501234567',
  accountKey: '3150', orderIds: ['a', 'b'], orderNums: ['L1', 'L2'], sketchNames: ['מקלחון', 'מראה'],
  archivePath: '2026/10/x/2026-10-29_67346.pdf', ...over });
const waOrder = { source: 'whatsapp', waGroup: GROUP, waMessageId: 'w1', customerId: '3150', orderNum: 'L1' };
const emOrder = { source: 'email', emailMessageId: 'm1', emailThreadId: 't1', emailFrom: 'Client <client@shop.co.il>',
  customerId: '3150', orderNum: 'L1' };
const portal = { orderNum: 'L2', customerId: '3150' };
const base = (orders, over) => fakeDb({
  invoicePdf: { k1: rec(over) }, invoicePdfBlobs: { k1: { original: PDF, copy: PDF } },
  orders, sketches: { a: JPG, b: JPG },
  waGroups: { [GROUP.replace(/[.#$[\]/]/g, '_')]: { customerId: '3150' } },
  waMeta: { emailSenders: { 'client@shop,co,il': { customerId: '3150', customerName: 'אגן ברזל' } } },
});
const noDrain = async () => ({ results: [] });

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log('ok ' + name); }

(async () => {
  await fixtures();
  await test('text: invoice message names the document and counts the sketches', () => {
    const t = renderText({ kind: 'invoice', clientName: 'אגן ברזל', orderNums: ['L1', 'L2'], sketchNames: ['מקלחון', ''], docNumber: '67346' });
    assert.match(t, /חשבונית מס 67346/); assert.match(t, /2 סקיצות/); assert.match(t, /• מקלחון/);
    assert.doesNotMatch(t, /מוכנות לאיסוף/);
  });
  await test('files: ONE pdf — the invoice, then a page per sketch (בן, 2/11)', async () => {
    const f = await D.lgInvoiceFiles(base({ a: waOrder, b: portal }), 'k1');
    assert.equal(f.ok, true, JSON.stringify(f).slice(0, 200));
    assert.deepEqual(f.files.map(x => [x.name, x.mime]), [['חשבונית 67346 - אגן ברזל.pdf', 'application/pdf']]);
    assert.equal((await PDFDocument.load(f.files[0].buf)).getPageCount(), 3);
  });
  //  בן, 4/11: סקיצה חסרה / שבורה לא עוצרת — יוצאות הסקיצות שיש
  await test('files: an unreadable sketch is left out, the rest still go (בן, 4/11)', async () => {
    const db = base({ a: waOrder, b: portal });
    db._data.sketches.b = 'data:image/jpeg;base64,' + Buffer.from('broken').toString('base64');
    const f = await D.lgInvoiceFiles(db, 'k1');
    assert.equal(f.ok, true, JSON.stringify(f).slice(0, 200));
    assert.deepEqual(f.missing, ['L2']);
    assert.equal((await PDFDocument.load(f.files[0].buf)).getPageCount(), 2);
  });
  await test('files: a missing sketch is left out; too big → separate files without it', async () => {
    const db = base({ a: waOrder, b: portal }); db._data.sketches = { b: JPG };
    const f = await D.lgInvoiceFiles(db, 'k1');
    assert.deepEqual([f.ok, f.missing], [true, ['L1']]);
    assert.equal((await PDFDocument.load(f.files[0].buf)).getPageCount(), 2);
    const big = await D.lgInvoiceFiles(db, 'k1', { maxMergedBytes: 10 });
    assert.deepEqual(big.files.map(x => x.name), ['חשבונית 67346.pdf', 'סקיצה L2 - מראה.jpg']);
    assert.deepEqual(Object.keys(big.files[1]).sort(), ['buf', 'mime', 'name']);
  });
  await test('files: no sketch at all → the invoice alone', async () => {
    const db = base({ a: waOrder, b: portal }); db._data.sketches = {};
    const f = await D.lgInvoiceFiles(db, 'k1');
    assert.deepEqual([f.ok, f.missing], [true, ['L1', 'L2']]);
    assert.equal((await PDFDocument.load(f.files[0].buf)).getPageCount(), 1);
  });
  //  צרופות (בן, 10/11): אחרי עמוד הסקיצה של כל הזמנה — עמוד לכל צרופה, עם התווית בכותרת
  const withAtt = () => {
    const db = base({ a: { ...waOrder, attachments: { 2: { kind: 'hardware', at: 2 }, 1: { kind: 'graphic', at: 1 } } }, b: portal });
    db._data.sketches.a__att1 = JPG; db._data.sketches.a__att2 = JPG;
    return db;
  };
  await test('files: attachments → a page each right after their order sketch, label in the title', async () => {
    const M = require('../api/_invoice-merge');
    const real = M.lgInvoiceMerge; const seen = [];
    M.lgInvoiceMerge = async (pdf, sks, meta) => { seen.push(sks.map(s => [s.num, s.name])); return real(pdf, sks, meta); };
    let f;
    try { f = await D.lgInvoiceFiles(withAtt(), 'k1'); } finally { M.lgInvoiceMerge = real; }
    assert.equal((await PDFDocument.load(f.files[0].buf)).getPageCount(), 5);
    assert.deepEqual(seen[0], [['L1', 'מקלחון'], ['L1', 'גרפיקה חלבי — מקלחון'], ['L1', 'שרטוט פרזול — מקלחון'], ['L2', 'מראה']]);
    assert.deepEqual(f.missing, []);
  });
  await test('files: attachment title falls back to the order number; too big → attachments as separate files', async () => {
    const db = withAtt(); db._data.invoicePdf.k1.sketchNames = ['', 'מראה'];
    const big = await D.lgInvoiceFiles(db, 'k1', { maxMergedBytes: 10 });
    assert.deepEqual(big.files.map(x => x.name),
      ['חשבונית 67346.pdf', 'סקיצה L1.jpg', 'גרפיקה חלבי L1.jpg', 'שרטוט פרזול L1.jpg', 'סקיצה L2 - מראה.jpg']);
    const M = require('../api/_invoice-merge');
    const real = M.lgInvoiceMerge; const seen = [];
    M.lgInvoiceMerge = async (pdf, sks, meta) => { seen.push(sks.map(s => s.name)); return real(pdf, sks, meta); };
    try { await D.lgInvoiceFiles(db, 'k1'); } finally { M.lgInvoiceMerge = real; }
    assert.deepEqual(seen[0], ['', 'גרפיקה חלבי — L1', 'שרטוט פרזול — L1', 'מראה']);
  });
  await test('files: a broken / missing attachment is left out and does not mark the order as missing', async () => {
    const db = withAtt();
    db._data.sketches.a__att1 = 'data:image/jpeg;base64,' + Buffer.from('broken').toString('base64');
    delete db._data.sketches.a__att2;
    const f = await D.lgInvoiceFiles(db, 'k1');
    assert.deepEqual(f.missing, []);
    assert.equal((await PDFDocument.load(f.files[0].buf)).getPageCount(), 3);
  });
  await test('files: order without a sketch still sends its attachments', async () => {
    const db = withAtt(); delete db._data.sketches.a;
    const f = await D.lgInvoiceFiles(db, 'k1');
    assert.deepEqual(f.missing, ['L1']);
    assert.equal((await PDFDocument.load(f.files[0].buf)).getPageCount(), 4);
  });
  await test('text: says which order has no sketch', () => {
    const f = { kind: 'invoice', clientName: 'אגן ברזל', orderNums: ['L1', 'L2'], sketchNames: [], docNumber: '67346' };
    assert.match(renderText(f), /2 סקיצות, והסקיצות שלהן\./);
    assert.match(renderText({ ...f, missingSketchNums: ['L2'] }), /והסקיצות שלהן \(בלי סקיצה לL2\)\./);
    assert.match(renderText({ ...f, missingSketchNums: ['L1', 'L2'] }), /עבור 2 סקיצות\.\n/);
  });
  await test('files: too big to merge → sent as separate files, as before', async () => {
    const f = await D.lgInvoiceFiles(base({ a: waOrder, b: portal }), 'k1', { maxMergedBytes: 10 });
    assert.deepEqual(f.files.map(x => x.mime), ['application/pdf', 'image/jpeg', 'image/jpeg']);
  });
  await test('whatsapp order: queued with the invoice key and sent right away to the same group', async () => {
    const db = base({ a: waOrder, b: portal });
    const calls = [];
    const r = await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: async (_db, keys, by) => {
      calls.push([keys, by]); return { results: [{ key: keys[0], status: 'sent' }] }; } });
    assert.equal(r.state, 'sent');
    const [key] = calls[0][0];
    const q = db._data.waOutbox[key];
    assert.deepEqual([q.kind, q.to, q.invoiceKey, q.docNumber, q.state], ['invoice', GROUP, 'k1', '67346', 'pending']);
    assert.equal(db._data.invoicePdf.k1.delivery.channel, 'whatsapp');
  });
  //  ── "שלח שוב" מהלוח (בן, 19/11) ──
  await test('resend: an invoice already sent goes again, under a new queue key', async () => {
    const db = base({ a: waOrder, b: portal });
    const keys = [];
    const drain = async (_db, ks) => { keys.push(ks[0]); _db._data.waOutbox[ks[0]].state = 'sent'; return { results: [{ key: ks[0], status: 'sent' }] }; };
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain });
    db._data.invoicePdf.k1.delivery.state = 'sent';   // ה-drain האמיתי מעדכן את זה
    const again = await D.lgInvoiceDeliver(db, 'k1', { now: NOW + 1000, drain });          // הדפסה חוזרת — לא שולחים
    assert.equal(keys.length, 1); assert.equal(again.state, 'sent');
    const r = await D.lgInvoiceDeliver(db, 'k1', { now: NOW + 5000, drain, resend: true });
    assert.equal(r.state, 'sent');
    assert.equal(keys.length, 2); assert.notEqual(keys[1], keys[0]);
    const q = db._data.waOutbox[keys[1]];
    assert.deepEqual([q.kind, q.to, q.invoiceKey, q.docNumber], ['invoice', GROUP, 'k1', '67346']);
  });
  await test('resend: a double click in the same minute is one message', async () => {
    const db = base({ a: waOrder, b: portal });
    const sent = [];
    const drain = async (_db, ks) => { const e = _db._data.waOutbox[ks[0]];
      if (e.state !== 'sent') { sent.push(ks[0]); e.state = 'sent'; } return { results: [{ key: ks[0], status: 'sent' }] }; };
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain, resend: true });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW + 20000, drain, resend: true });
    assert.equal(sent.length, 1);
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW + 61000, drain, resend: true });
    assert.equal(sent.length, 2);
  });
  await test('resend: a trial invoice / portal-only order is never sent', async () => {
    const sim = base({ a: waOrder, b: portal }, { simulated: true });
    assert.equal((await D.lgInvoiceDeliver(sim, 'k1', { now: NOW, drain: noDrain, resend: true })).state, 'skipped');
    const por = base({ a: portal, b: portal });
    assert.equal((await D.lgInvoiceDeliver(por, 'k1', { now: NOW, drain: noDrain, resend: true })).state, 'portal');
    assert.equal(por._data.waOutbox, undefined);
  });
  //  ── חשבוניות לפרטי (בן, 2/11: המקום לאמבט ונאור חזקיה) — waMeta/invoiceToPrivate/<מפתח> ──
  const privDb = (on, phone) => {
    const db = base({ a: waOrder, b: portal });
    db._data.hashavshevetAccounts = { 3150: { name: 'אגן ברזל', ...(phone ? { phone } : {}) } };
    if (on) db._data.waMeta.invoiceToPrivate = { 3150: { customerName: 'אגן ברזל', addedAt: 1 } };
    return db;
  };
  const R = require('../api/_wa-recipient');
  await test('private: switch on → the invoice goes to the card phone, not the group', async () => {
    const db = privDb(true, '050-111-2222');
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const q = Object.values(db._data.waOutbox)[0];
    assert.equal(q.to, '0501112222');
    const live = await R.resolveRecipientWa(db, waOrder, 'invoice');   // ה-drain פותר שוב — אותה תשובה
    assert.deepEqual([live.phone, live.accountKey, live.linked], ['0501112222', '3150', true]);
  });
  //  בן, 11/11: כתר מקלחונים שייך להמקום לאמבט — החשבונית למספר הפרטי של המקום לאמבט
  await test('private with its own phone → that phone wins over the card phone', async () => {
    const db = privDb(true, '050-111-2222');
    db._data.waMeta.invoiceToPrivate[3150].phone = '050-588-7576';
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    assert.equal(Object.values(db._data.waOutbox)[0].to, '0505887576');
    assert.equal((await R.resolveRecipientWa(db, waOrder, 'invoice')).phone, '0505887576');
    assert.equal((await R.resolveRecipientWa(db, waOrder, 'ready')).phone, GROUP);   // רק חשבונית
  });
  await test('private with its own phone and no card phone → still sent', async () => {
    const db = privDb(true, '');
    db._data.waMeta.invoiceToPrivate[3150].phone = '0505887576';
    assert.equal((await R.resolveRecipientWa(db, waOrder, 'invoice')).phone, '0505887576');
  });
  await test('private: switch off → the group, as today', async () => {
    const db = privDb(false, '0501112222');
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    assert.equal(Object.values(db._data.waOutbox)[0].to, GROUP);
  });
  await test('private: "ready" and other messages still go to the group', async () => {
    const db = privDb(true, '0501112222');
    assert.equal((await R.resolveRecipientWa(db, waOrder, 'ready')).phone, GROUP);
  });
  await test('private: switch on but no phone on the card → blocked, never the group', async () => {
    const db = privDb(true, '');
    const r = await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    assert.equal(r.state, 'blocked');
    assert.equal(db._data.waOutbox, undefined);
    assert.match(db._data.invoicePdf.k1.delivery.reason, /פרטי/);
  });
  await test('private: set from קליטות through the admin endpoint; needs a card with a phone', async () => {
    const adm = require('../api/wa-inbound-drain');
    const db = privDb(false, '0501112222');
    db._data.hashavshevetAccounts['99'] = { name: 'בלי טלפון' };
    const act = b => adm.handleAdmin({ channel: 'whatsapp', ...b }, { db, by: '0520000000', now: NOW });
    assert.equal((await act({ action: 'invoice-private-add', customerId: '3150' })).ok, true);
    assert.equal(db._data.waMeta.invoiceToPrivate['3150'].customerName, 'אגן ברזל');
    assert.equal((await R.resolveRecipientWa(db, waOrder, 'invoice')).phone, '0501112222');
    assert.equal((await act({ action: 'invoice-private-add', customerId: '99' })).code, 'no-phone');
    assert.equal((await act({ action: 'invoice-private-add', customerId: '777' })).code, 'unknown-customer');
    assert.equal((await act({ action: 'invoice-private-remove', customerId: '3150' })).ok, true);
    assert.equal((await R.resolveRecipientWa(db, waOrder, 'invoice')).phone, GROUP);
    assert.equal((await act({ action: 'invoice-private-remove', customerId: '3150' })).code, 'not-enabled');
  });
  await test('email order from a linked sender: reply queued in its thread, never WhatsApp', async () => {
    const db = base({ a: emOrder, b: portal });
    const r = await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: async () => { throw new Error('no WA'); } });
    assert.deepEqual([r.state, r.channel], ['queued', 'email']);
    assert.equal(db._data.waOutbox, undefined);
    const [k] = Object.keys(db._data.waMeta.emailOutbox);
    const e = db._data.waMeta.emailOutbox[k];
    assert.deepEqual([e.kind, e.thread, e.messageId, e.invoiceKey], ['invoice', 't1', 'm1', 'k1']);
    //  הסקריפט מושך: קובץ אחד (חשבונית + סקיצות, 2/11), רק עם ההשכרה שלו
    const items = await ob.lgEmailClaim(db, 5, NOW);
    assert.equal(items[0].files, 1); assert.match(items[0].text, /חשבונית מס 67346/);
    const f0 = await ob.lgEmailOutboxFile(db, k, items[0].leaseToken, 0, NOW);
    assert.deepEqual([f0.ok, f0.mime], [true, 'application/pdf']);
    assert.equal((await PDFDocument.load(Buffer.from(f0.b64, 'base64'))).getPageCount(), 3);   // חשבונית + 2 סקיצות
    assert.equal((await ob.lgEmailOutboxFile(db, k, 'wrong', 0, NOW)).code, 'stale');
    assert.equal((await ob.lgEmailOutboxFile(db, k, items[0].leaseToken, 1, NOW)).code, 'bad-idx');
    //  הסקריפט מאשר → החשבונית מסומנת "נשלחה"
    await ob.lgEmailComplete(db, k, items[0].leaseToken, true, NOW);
    assert.deepEqual([db._data.invoicePdf.k1.delivery.state, db._data.invoicePdf.k1.delivery.channel], ['sent', 'email']);
  });
  await test('invoice email of the card (9/11): a new mail to that address, not a reply', async () => {
    const db = base({ a: emOrder, b: portal });
    const acct = String(emOrder.customerId);
    db._data.waMeta.invoiceEmail = { [acct]: 'ILANATA@bdo.co.il' };
    const r = await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    assert.deepEqual([r.state, r.channel], ['queued', 'email']);
    //  נעילת הסביבה חלה גם על כתובת החשבוניות — לא מורשית → לא יוצא
    assert.equal((await ob.lgEmailClaim(db, 5, NOW)).length, 0);
    process.env.EMAIL_ONLY_TO = 'client@shop.co.il,ilanata@bdo.co.il';
    let items;
    try { items = await ob.lgEmailClaim(db, 5, NOW); } finally { process.env.EMAIL_ONLY_TO = 'client@shop.co.il'; }
    assert.equal(items[0].sendTo, 'ilanata@bdo.co.il');
    assert.match(items[0].subject, /חשבונית מס 67346/);
    assert.equal(items[0].files, 1);
  });
  //  ── סקירת צרופות (10/11): גודל המייל. כל קובץ חוזר מ-outbox-file כ-base64 בתוך תשובה
  //  של Vercel (תקרה 4.5MB) — חבילה מאוחדת מעל 3MB → קבצים נפרדים, ותמונה מעל 3MB מוקטנת.
  const MB3 = 3 * 1024 * 1024;
  const noisePng = (w, h) => {
    const c = createCanvas(w, h); const ctx = c.getContext('2d');
    const im = ctx.createImageData(w, h);
    for (let i = 0; i < im.data.length; i++) im.data[i] = (i % 4 === 3) ? 255 : (Math.random() * 256) | 0;
    ctx.putImageData(im, 0, 0);
    return 'data:image/png;base64,' + c.toBuffer('image/png').toString('base64');
  };
  const BIG = noisePng(1100, 1000);
  await test('email: big package → separate files, each under 3MB (a big image is shrunk to JPEG)', async () => {
    assert.ok(Buffer.from(BIG.split(',')[1], 'base64').length > MB3, 'fixture must be over 3MB');
    const db = base({ a: emOrder, b: portal });
    db._data.sketches.a = BIG;
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const [k] = Object.keys(db._data.waMeta.emailOutbox);
    const items = await ob.lgEmailClaim(db, 5, NOW);
    assert.equal(items[0].files, 3);   // חשבונית + 2 סקיצות, נפרדים
    const got = [];
    for (let i = 0; i < items[0].files; i++) {
      const f = await ob.lgEmailOutboxFile(db, k, items[0].leaseToken, i, NOW);
      assert.equal(f.ok, true, 'file ' + i + ' ' + f.code);
      got.push([f.mime, Buffer.from(f.b64, 'base64').length]);
    }
    assert.deepEqual(got.map(g => g[0]), ['application/pdf', 'image/jpeg', 'image/jpeg']);
    assert.ok(got.every(g => g[1] <= MB3), JSON.stringify(got));
    //  וואטסאפ — כמו קודם: קובץ אחד מאוחד (התקרה שם 15MB)
    const wa = await D.lgInvoiceFiles(db, 'k1');
    assert.equal(wa.files.length, 1);
  });
  await test('email: the files served are the ones counted at claim time — a change in between fails cleanly', async () => {
    const db = base({ a: emOrder, b: portal });
    db._data.sketches.a = BIG;
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const [k] = Object.keys(db._data.waMeta.emailOutbox);
    const items = await ob.lgEmailClaim(db, 5, NOW);
    assert.equal(items[0].files, 3);
    //  בין התפיסה למשיכה: צרופה נוספה להזמנה a → 4 קבצים
    db._data.orders.a.attachments = { 1: { kind: 'graphic', at: 1 } };
    db._data.sketches.a__att1 = JPG;
    const f1 = await ob.lgEmailOutboxFile(db, k, items[0].leaseToken, 1, NOW);
    assert.deepEqual([f1.ok, f1.code], [false, 'files-changed']);
    //  הריצה הבאה תופסת מחדש וסופרת מחדש
    await ob.lgEmailComplete(db, k, items[0].leaseToken, false, NOW);
    const again = await ob.lgEmailClaim(db, 5, NOW);
    assert.equal(again[0].files, 4);
    assert.equal((await ob.lgEmailOutboxFile(db, k, again[0].leaseToken, 3, NOW)).ok, true);
  });
  //  פיירבייס שומרת מפתחות של אובייקט בסדר אלפביתי ({b,m,n}) — הכפיל שומר בסדר הכתיבה ({n,m,b}).
  //  לפני התיקון כל משיכה בייצור החזירה 'files-changed' → כל חשבונית במייל נכשלה (67618, 67716 של פלג, 16/11).
  await test('email: the stored file list with its keys re-ordered (as Firebase stores it) still matches', async () => {
    const db = base({ a: emOrder, b: portal });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const [k] = Object.keys(db._data.waMeta.emailOutbox);
    const items = await ob.lgEmailClaim(db, 5, NOW);
    const row = db._data.waMeta.emailOutbox[k];
    row.fileManifest = row.fileManifest.map(f => Object.fromEntries(Object.keys(f).sort().map(x => [x, f[x]])));
    for (let i = 0; i < items[0].files; i++) {
      const f = await ob.lgEmailOutboxFile(db, k, items[0].leaseToken, i, NOW);
      assert.equal(f.ok, true, 'file ' + i + ' ' + f.code);
    }
  });
  await test('no invoice email for the card → plain reply (no sendTo)', async () => {
    const db = base({ a: emOrder, b: portal });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const items = await ob.lgEmailClaim(db, 5, NOW);
    assert.equal(items[0].sendTo, undefined);
  });
  await test('Peleg (07) is in the built-in list', async () => {
    assert.equal(D.LG_INVOICE_EMAIL['07'], 'ILANATA@bdo.co.il');
    const db = base({ a: emOrder, b: portal });
    assert.equal(await D.lgInvoiceEmailFor(db, '07'), 'ilanata@bdo.co.il');
    assert.equal(await D.lgInvoiceEmailFor(db, '../x'), '');
  });
  await test('mixed channels → WhatsApp', async () => {
    const db = base({ a: emOrder, b: waOrder });
    const r = await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    assert.equal(r.channel, 'whatsapp');
  });
  await test('portal-only orders: nothing is sent', async () => {
    const db = base({ a: portal, b: portal });
    assert.equal((await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain })).state, 'portal');
    assert.equal(db._data.waOutbox, undefined);
  });
  await test('a missing sketch no longer blocks: queued, and the entry names the order without one', async () => {
    const db = base({ a: waOrder, b: portal }); db._data.sketches = { a: JPG };
    const r = await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    assert.equal(r.state, 'queued');
    const e = Object.values(db._data.waOutbox)[0];
    assert.deepEqual(e.missingSketchNums, ['L2']);
  });
  await test('test invoice is skipped; an invoice already sent is not sent again', async () => {
    const db = base({ a: waOrder, b: portal }, { simulated: true });
    assert.equal((await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain })).state, 'skipped');
    const db2 = base({ a: waOrder, b: portal }, { delivery: { state: 'sent' } });
    let drained = false;
    await D.lgInvoiceDeliver(db2, 'k1', { now: NOW, drain: async () => { drained = true; return { results: [] }; } });
    assert.equal(drained, false); assert.equal(db2._data.waOutbox, undefined);
  });
  await test('drain sends invoice files to the live group and marks the invoice sent', async () => {
    const db = base({ a: waOrder, b: portal });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const [key] = Object.keys(db._data.waOutbox);
    const sent = [];
    const provider = { name: 'fake', configured: true, globalSlot: false, maxPerRun: 5, nextGap: () => 0,
      gate: () => ({ allowed: true }), send: async () => { throw new Error('text send used'); },
      sendFiles: async facts => { sent.push(facts); return { ok: true, messageId: 'id1', httpStatus: 200 }; } };
    const r = await core.drainKeys(db, provider, [key], 'invoice-tool', Date.now());
    assert.equal(r.results[0].status, 'sent');
    assert.equal(sent[0].to, GROUP); assert.equal(sent[0].docNumber, '67346');
    assert.deepEqual(sent[0].files.map(f => f.mime), ['application/pdf']);
    assert.equal(db._data.invoicePdf.k1.delivery.state, 'sent');
    assert.ok(db._data.orders.a.whatsappInvoice); assert.equal(db._data.orders.a.whatsapp, undefined);
  });
  //  בן, 2/11: הזמנה שנפתחה בחשבשבת באמת וסומנה "פיקטיבית" אחר כך — החשבונית
  //  עליה אמיתית ויוצאת. הודעה רגילה (מוכן לאיסוף וכו') על הזמנה כזו — עדיין חסומה.
  const fileProvider = sent => ({ name: 'fake', configured: true, globalSlot: false, maxPerRun: 5, nextGap: () => 0,
    gate: () => ({ allowed: true }), send: async () => { throw new Error('text send used'); },
    sendFiles: async facts => { sent.push(facts); return { ok: true, messageId: 'id1', httpStatus: 200 }; } });
  //  סקירת צרופות (10/11): הזמנה שאוחדה לתוך אחרת (נמחקה) בזמן שההודעה בדרך —
  //  החותמת אחרי השליחה לא מחייה אותה כשורה ריקה
  await test('drain: stamp after sending never recreates a deleted (merged-away) order', async () => {
    const db = base({ a: waOrder, b: portal });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const [key] = Object.keys(db._data.waOutbox);
    delete db._data.orders.b;
    const r = await core.drainKeys(db, fileProvider([]), [key], 'invoice-tool', Date.now());
    assert.equal(r.results[0].status, 'sent');
    assert.equal(db._data.orders.b, undefined);
    assert.ok(db._data.orders.a.whatsappInvoice && db._data.orders.a.whatsappInvoice.outboxKey === key);
    assert.equal(db._data.orders.a.orderNum, 'L1');   // שאר ההזמנה נשאר
  });
  await test('invoice: an order marked fake after a real Hashavshevet send does not block the invoice', async () => {
    const db = base({ a: { ...waOrder, isTest: true, hashavshevet: { httpOk: true, accountKey: '3150', reference: '1' } }, b: portal });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const [key] = Object.keys(db._data.waOutbox);
    const sent = [];
    const r = await core.drainKeys(db, fileProvider(sent), [key], 'invoice-tool', Date.now());
    assert.equal(r.results[0].status, 'sent');
    assert.equal(sent.length, 1);
  });
  await test('invoice: a simulated (never really sent) fake order still blocks', async () => {
    const db = base({ a: { ...waOrder, isTest: true, hashavshevet: { httpOk: true, simulated: true } }, b: portal });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const [key] = Object.keys(db._data.waOutbox);
    const sent = [];
    const r = await core.drainKeys(db, fileProvider(sent), [key], 'invoice-tool', Date.now());
    assert.equal(r.results[0].status, 'blocked');
    assert.equal(sent.length, 0);
  });
  await test('a provider that cannot send files never sends a text in place of the invoice', async () => {
    const db = base({ a: waOrder, b: portal });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const [key] = Object.keys(db._data.waOutbox);
    let texts = 0;
    const meta = { name: 'meta', configured: true, globalSlot: false, maxPerRun: 5, nextGap: () => 0,
      gate: () => ({ allowed: true }), send: async () => { texts++; return { ok: true }; } };
    const r = await core.drainKeys(db, meta, [key], 'x', Date.now());
    assert.equal(texts, 0); assert.equal(r.results[0].status, 'error');
    assert.equal(db._data.invoicePdf.k1.delivery.state, 'failed');
  });
  await test('a stuck WhatsApp send is retried by a reprint; a sent one is not', async () => {
    const db = base({ a: waOrder, b: portal });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const [key] = Object.keys(db._data.waOutbox);
    const calls = [];
    const drain = async (_db, keys) => { calls.push(keys[0]); return { results: [{ key: keys[0], status: 'sent' }] }; };
    const r = await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain });
    assert.deepEqual([calls, r.state, r.retried], [[key], 'sent', true]);
    db._data.waOutbox[key].state = 'sent';
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain });
    assert.equal(calls.length, 1);
  });
  await test('an exception while sending closes the message with a reason, never leaves it hanging', async () => {
    const db = base({ a: waOrder, b: portal });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    const [key] = Object.keys(db._data.waOutbox);
    const boom = { name: 'fake', configured: true, globalSlot: false, maxPerRun: 5, nextGap: () => 0,
      gate: () => ({ allowed: true }), sendFiles: async () => { const e = new TypeError('fetch failed https://x/waInstance1/SECRET'); throw e; } };
    const r = await core.drainKeys(db, boom, [key], 'x', Date.now());
    assert.equal(r.results[0].status, 'error');
    const dv = db._data.invoicePdf.k1.delivery;
    assert.equal(dv.state, 'failed'); assert.match(dv.reason, /TypeError/); assert.doesNotMatch(dv.reason, /SECRET/);
    assert.equal(db._data.waOutbox[key].claimedAt, null);
  });
  await test('upload: a matched print triggers delivery once, with its key', async () => {
    const TOKEN = 't'.repeat(40);
    const calls = [];
    const db = fakeDb({ invoicePdf: { k1: { state: 'awaiting', docNumber: '123456', accountKey: '99', client: 'x',
      clientPhone: '050', orderIds: ['a'], sketchNames: ['s'] } } });
    const t = 'חשבונית מס 123456 תאריך 27/10/2026 מפתח 99 ';
    const deps = { db, env: { INVOICE_UPLOAD_TOKEN: TOKEN }, now: 1000,
      pageTexts: async b => [t + (b.toString().includes('copy') ? 'העתק' : 'מקור')],
      deliver: async (_db, key) => calls.push(key) };
    const r = await handleUpload({ method: 'POST', headers: { authorization: 'Bearer ' + TOKEN },
      body: { original: Buffer.from('%PDF-1.4 o').toString('base64'), copy: Buffer.from('%PDF-1.4 copy').toString('base64') } }, deps);
    assert.equal(r.status, 200); assert.deepEqual(calls, ['k1']);
    assert.equal(r.body.sendAfter, 1000);   // מיד — בלי חלון המתנה
  });
  await test('GREEN API: each file is an upload to the media host; caption on the first only; token never leaks', async () => {
    const keep = { ...process.env };
    Object.assign(process.env, { WA_PROVIDER: 'green', GREENAPI_ID_INSTANCE: '7103', GREENAPI_TOKEN: 'SECRETTOKEN' });
    const realFetch = global.fetch;
    const seen = [];
    global.fetch = async (url, opts) => {
      seen.push({ url, fields: Object.fromEntries([...opts.body.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : v.type])) });
      if (seen.length === 3) return { status: 400, text: async () => JSON.stringify({ message: 'bad file at /SECRETTOKEN' }) };
      return { status: 200, text: async () => JSON.stringify({ idMessage: 'M' + seen.length }) };
    };
    try {
      delete require.cache[require.resolve('../api/_wa-provider')];
      const p = require('../api/_wa-provider').lgWaProvider();
      const files = [{ name: 'a.pdf', mime: 'application/pdf', buf: Buffer.from('x') },
                     { name: 'b.jpg', mime: 'image/jpeg', buf: Buffer.from('y') }];
      const ok = await p.sendFiles({ to: GROUP, kind: 'invoice', clientName: 'x', orderNums: ['L1'], docNumber: '5', files });
      assert.equal(ok.ok, true); assert.equal(ok.messageId, 'M1');
      assert.equal(seen[0].url, 'https://7103.api.greenapi.com/waInstance7103/sendFileByUpload/SECRETTOKEN');
      assert.deepEqual([seen[0].fields.chatId, seen[0].fields.file, !!seen[0].fields.caption, seen[1].fields.caption],
                       [GROUP, 'application/pdf', true, undefined]);
      const bad = await p.sendFiles({ to: GROUP, kind: 'invoice', files: files.slice(0, 1) });
      assert.equal(bad.ok, false); assert.doesNotMatch(bad.reason + bad.detail, /SECRETTOKEN/);
    } finally {
      global.fetch = realFetch;
      for (const k of ['WA_PROVIDER', 'GREENAPI_ID_INSTANCE', 'GREENAPI_TOKEN']) if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k];
    }
  });
  //  ── לקוח הובלות: "ההובלה תצא אליך בקרוב" בהודעת החשבונית (בן, 10/11) ──
  await test('delivery line: in the invoice text only when asked for', () => {
    const facts = { kind: 'invoice', clientName: 'המקום לאמבט', orderNums: ['L1'], sketchNames: ['דינה'], docNumber: '5' };
    assert.match(renderText({ ...facts, deliveryTomorrow: true }), /ההובלה תצא אליך בקרוב/);
    assert.doesNotMatch(renderText({ ...facts, deliveryTomorrow: true }), /מחר/);
    assert.doesNotMatch(renderText(facts), /ההובלה/);
    assert.doesNotMatch(renderText({ ...facts, kind: 'ready', deliveryTomorrow: true }), /ההובלה/);
  });
  const delivDb = (cid, users) => { const db = base({ a: { ...waOrder, customerId: cid }, b: { ...portal, customerId: cid } });
                                    db._data.users = users || {}; return db; };
  await test('delivery line: customer marked isDelivery (by account) → the line reaches the customer', async () => {
    for (const cid of ['14201', '9117', '3150']) {
      const db = delivDb(cid, { '0500000000': { isDelivery: true, customerId: cid, phone: '0500000000' } });
      await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
      const [key] = Object.keys(db._data.waOutbox);
      assert.equal(db._data.waOutbox[key].deliveryTomorrow, true, cid);
      const sent = [];
      await core.drainKeys(db, fileProvider(sent), [key], 'invoice-tool', Date.now());
      assert.equal(sent[0].deliveryTomorrow, true, cid);
    }
  });
  await test('delivery line: deliveryClient flag on the order is enough', async () => {
    const db = base({ a: { ...waOrder, deliveryClient: true }, b: { ...portal } });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    assert.equal(Object.values(db._data.waOutbox)[0].deliveryTomorrow, true);
  });
  await test('delivery line: pickup customer (not isDelivery) — no line', async () => {
    const db = delivDb('14201', { '0500000000': { customerId: '14201', phone: '0500000000' } });
    Object.values(db._data.waGroups).forEach(g => { g.customerId = '14201'; });   // 3150 = הובלות מ-2/12
    Object.values(db._data.waMeta.emailSenders).forEach(g => { g.customerId = '14201'; });
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    assert.equal(Object.values(db._data.waOutbox)[0].deliveryTomorrow, false);
  });
  await test('delivery line: user-less delivery card (Peleg 07) → the line too', async () => {
    const db = delivDb('07', {});
    await D.lgInvoiceDeliver(db, 'k1', { now: NOW, drain: noDrain });
    assert.equal(Object.values(db._data.waOutbox)[0].deliveryTomorrow, true);
  });
  await test('delivery list: same cards as LG_DELIVERY_ACCOUNTS in firebase-db.js', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'firebase-db.js'), 'utf8');
    const m = src.match(/const LG_DELIVERY_ACCOUNTS = (\[[^\]]*\])/);
    assert.ok(m, 'LG_DELIVERY_ACCOUNTS not found in firebase-db.js');
    assert.deepEqual(JSON.parse(m[1].replace(/'/g, '"')), D.LG_DELIVERY_ACCOUNTS);
  });
  console.log(`\n${passed} passed`);
})().catch(e => { console.error(e); process.exit(1); });
