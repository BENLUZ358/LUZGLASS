#!/usr/bin/env node
//  "− הסר זכוכית מדוח N" בדפדפן מדומה (בן, 2/12): node scripts/test-opty-rep-remove.js  (צריך jsdom)
const fs = require('fs'), path = require('path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { console.error('jsdom missing — npm i --no-save jsdom'); process.exit(1); }
const { fakeDb } = require('./_fake-db.js');
const ROOT = path.join(__dirname, '..');
let failed = 0;
const check = (name, a, e) => JSON.stringify(a) === JSON.stringify(e) ? console.log('ok    ' + name)
  : (failed++, console.error(`FAIL  ${name}\n        expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`));
const tick = () => new Promise(r => setTimeout(r, 30));
(async () => {
  const rows = [
    { key: 'M9_1', src: 'opty', job: 'M9', client: 'אלף', name: 'x', w: 500, h: 600, glass: '8 mm clear', chisum: true },
    { key: 'm_z', src: 'manual', client: 'טום גלאס', name: 'משה לוי', w: 452, h: 2000, glass: '8 mm extra clear', qty: 1, chisum: true },
    { key: 'b_o1_0', src: 'broken', orderId: 'o1', idx: 0, client: 'בית', name: 'L1', w: 300, h: 300, glass: '8 mm clear', chisum: true }];
  const db = fakeDb({ orders: { o1: { id: 'o1', brokenChisum: { 0: { w: 300, h: 300, optyRepNo: '5909' } } } },
    meta: { optyReportSeq: 5909, optyMats: {}, optyJobs: { M9: { job: 'M9', day: '2026-12-02', mat: '08S', matName: '8 mm clear', pieces: { 1: { client: 'אלף', name: 'x', w: 600, h: 500, qty: 1, note: 'חיסום' } } } },
      optyRepBatches: { 5909: { no: 5909, at: Date.parse('2026-12-02T08:00:00Z'), date: '2026-12-02', rows, keys: { M9_1: true, m_z: true, b_o1_0: true }, notes: { chisum: { at: 1, date: '2026-12-02' } } } } } });
  let html = fs.readFileSync(path.join(ROOT, 'opty.html'), 'utf8')
    .replace(/<script src="https:[^"]*"><\/script>/g, '').replace(/<script src="(firebase-db|lg-icons)\.js[^"]*"><\/script>/g, '');
  for (const f of ['opty-paradox.js', 'opty-match.js', 'opty-shape.js', 'opty-layout.js', 'opty-hub.js', 'opty-report.js', 'print-labels.js', 'order-labels.js'])
    html = html.replace(new RegExp(`<script src="${f.replace('.', '\.')}[^"]*"></script>`), () => `<script>${fs.readFileSync(path.join(ROOT, f), 'utf8')}</script>`);
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://luzglass-test.vercel.app/opty.html',
    beforeParse(w) {
      w._lgDb = db; w.lgRequireAuthAsync = async () => ({});
      w.lgEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
      w.TextDecoder = TextDecoder; w.CSS = { escape: s => String(s).replace(/"/g, '\\"') };
      w.Date.now = () => Date.parse('2026-12-02T10:00:00Z');
    } });
  const w = dom.window, doc = w.document;
  await tick();
  await w.eval('repLoad()');
  for (let i = 0; i < 40 && !doc.querySelector('[data-rrm]'); i++) await tick();
  check('report card has "− הסר זכוכית מדוח 5909"', (doc.querySelector('[data-rrm="5909"]') || {}).textContent, '− הסר זכוכית מדוח 5909');
  check('pending is empty before', w.eval('repPending().length'), 0);
  doc.querySelector('[data-rrm="5909"]').click();
  const dlg = () => doc.querySelector('.rask');
  check('dialog lists the 3 glasses + warns the note was printed', [dlg().querySelectorAll('[data-k]').length, /כבר הודפסה/.test(dlg().textContent)], [3, true]);
  const q = dlg().querySelector('[data-q]'); q.value = '2000x452'; q.dispatchEvent(new w.Event('input'));
  check('search by size (either way round) leaves only משה לוי', [...dlg().querySelectorAll('[data-txt]')].filter(x => x.style.display !== 'none').length, 1);
  //  אופטי-ווי → חוזר לממתין
  dlg().querySelector('[data-k="M9_1"]').click();
  check('asks: back to pending / remove for good', [!!dlg().querySelector('[data-m="back"]'), !!dlg().querySelector('[data-m="del"]')], [true, true]);
  dlg().querySelector('[data-m="back"]').click();
  for (let i = 0; i < 40 && dlg().querySelectorAll('[data-k]').length !== 2; i++) await tick();
  const B = () => db._data.meta.optyRepBatches['5909'];
  const keysOf = b => (Array.isArray(b.rows) ? b.rows : Object.values(b.rows || {})).map(r => r.key);
  check('opty glass out of report, back in pending', [keysOf(B()), (B().keys || {}).M9_1, w.eval('repPending().map(r => r.key)')], [['m_z', 'b_o1_0'], undefined, ['M9_1']]);
  //  ידני → הורד לגמרי
  dlg().querySelector('[data-k="m_z"]').click(); dlg().querySelector('[data-m="del"]').click();
  for (let i = 0; i < 40 && dlg().querySelectorAll('[data-k]').length !== 1; i++) await tick();
  check('manual glass removed for good, not in pending', [keysOf(B()), w.eval('repPending().map(r => r.key)')], [['b_o1_0'], ['M9_1']]);
  //  שבר → ממתין, הסימון על ההזמנה מתעדכן
  dlg().querySelector('[data-k="b_o1_0"]').click(); dlg().querySelector('[data-m="back"]').click();
  for (let i = 0; i < 40 && !/אין זכוכיות בדוח הזה/.test(dlg().textContent); i++) await tick();
  check('broken back → pending manual row + order mark "pending"', [keysOf(B()).length, Object.values(db._data.meta.optyRepPending.manual).map(m => m.src + ':' + m.orderId), db._data.orders.o1.brokenChisum[0].optyRepNo], [0, ['broken:o1'], 'pending']);
  check('every removal is logged on the report', Object.values(B().removed).map(x => x.row.key + ':' + x.mode), ['M9_1:back', 'm_z:del', 'b_o1_0:back']);
  if (failed) { console.error(`\n${failed} failed`); process.exit(1); } else console.log('\nall passed');
})().catch(e => { console.error(e); process.exit(1); });
