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
  //  בן, 8/12: הסרה = יורדת לגמרי (לא חוזרת לממתין) ונשמרת ב"🗑 הוסרו מדוחות"
  dlg().querySelector('[data-k="M9_1"]').click();
  check('asks with one remove button (no "back to pending")', [!!dlg().querySelector('[data-m="back"]'), !!dlg().querySelector('[data-m="del"]')], [false, true]);
  const B = () => db._data.meta.optyRepBatches['5909'];
  const keysOf = b => (Array.isArray(b.rows) ? b.rows : Object.values(b.rows || {})).map(r => r.key);
  const RM = () => Object.values(db._data.meta.optyRepRemoved || {}).map(x => x.row.key + '@' + x.from).sort();
  for (const k of ['M9_1', 'm_z', 'b_o1_0']) {
    if (k !== 'M9_1') dlg().querySelector(`[data-k="${k}"]`).click();
    const n = dlg().querySelectorAll('[data-k]').length;
    dlg().querySelector('[data-m="del"]').click();
    for (let i = 0; i < 40 && dlg().querySelectorAll('[data-k]').length !== n - 1; i++) await tick();
  }
  check('all 3 out of the report, nothing came back to pending', [keysOf(B()), w.eval('repPending().length')], [[], 0]);
  check('all 3 kept in "removed from reports"', RM(), ['M9_1@5909', 'b_o1_0@5909', 'm_z@5909'].sort());
  check('broken order mark = skip while removed', db._data.orders.o1.brokenChisum[0].optyRepNo, 'skip');
  check('every removal is logged on the report', Object.values(B().removed).map(x => x.row.key + ':' + x.mode), ['M9_1:del', 'm_z:del', 'b_o1_0:del']);
  doc.querySelector('.rask [data-a="no"]').click();
  for (let i = 0; i < 40 && !doc.querySelector('[data-rrmv]'); i++) await tick();
  check('button "🗑 הוסרו מדוחות (3)"', (doc.querySelector('[data-rrmv]') || {}).textContent, '🗑 הוסרו מדוחות (3)');
  //  M9_1 → בחזרה לדוח 5909
  const openRm = async () => { doc.querySelector('[data-rrmv]').click(); await tick(); return dlg(); };
  const pick = (d, key) => { const list = w.eval('lgOptyRemovedList(REPRM)'); const i = list.findIndex(x => x.row.key === key); d.querySelector(`[data-i="${i}"]`).checked = true; };
  let d = await openRm(); pick(d, 'M9_1'); d.querySelector('[data-to]').value = '5909'; d.querySelector('[data-a="go"]').click();
  for (let i = 0; i < 60 && RM().length !== 2; i++) await tick(); await tick(); await tick();
  check('M9_1 back in report 5909 (same report), off the list', [keysOf(B()), RM()], [['M9_1'], ['b_o1_0@5909', 'm_z@5909']]);
  //  ידני + שבר → ממתין
  for (let i = 0; i < 40 && !doc.querySelector('[data-rrmv]'); i++) await tick();
  d = await openRm(); pick(d, 'm_z'); pick(d, 'b_o1_0'); d.querySelector('[data-to]').value = 'pend'; d.querySelector('[data-a="go"]').click();
  for (let i = 0; i < 60 && RM().length; i++) await tick();
  await tick(); await tick();
  check('manual + broken → pending, order mark "pending", list empty', [w.eval('repPending().map(r => r.src + ":" + r.client).sort()'), db._data.orders.o1.brokenChisum[0].optyRepNo, RM()],
    [['broken:בית', 'manual:טום גלאס'], 'pending', []]);
  if (failed) { console.error(`\n${failed} failed`); process.exit(1); } else console.log('\nall passed');
})().catch(e => { console.error(e); process.exit(1); });
