#!/usr/bin/env node
//  "💥 הוצא שברים מדוח N" בדפדפן מדומה (בן, 3/12): node scripts/test-opty-rep-break.js  (צריך jsdom)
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
    { key: 'M9_1', src: 'opty', job: 'M9', client: 'אלף', name: 'מקלחון', w: 500, h: 600, glass: '8 mm clear', chisum: true },
    { key: 'M9_2', src: 'opty', job: 'M9', client: 'בית', name: 'y', w: 700, h: 800, glass: '8 mm clear', chisum: true },
    { key: 'm_z', src: 'manual', client: 'גימל', name: 'z', w: 452, h: 2000, glass: '8 mm', qty: 1, chisum: true }];
  const db = fakeDb({ orders: {
      o1: { id: 'o1', orderNum: 'L100', stage: 'chisum', chisumArrivedIdxs: { 0: true }, items: [{ name: '8 מקלחון', w: 600, h: 500, optyJob: 'M9', optyShape: '4711' }] },
      o2: { id: 'o2', orderNum: 'L101', stage: 'chash', items: [{ w: 1, h: 1 }] } },
    meta: { optyReportSeq: 5909, optyMats: {}, optyJobs: { M9: { job: 'M9', day: '2026-12-02', mat: '08S', matName: '8 mm clear', pieces: {
        1: { client: 'אלף', name: 'מקלחון', w: 600, h: 500, qty: 1, note: 'חיסום', shape: '4711' }, 2: { client: 'בית', name: 'y', w: 800, h: 700, qty: 1, note: 'חיסום' } } } },
      optyRepBatches: { 5909: { no: 5909, at: Date.parse('2026-12-02T08:00:00Z'), date: '2026-12-02', rows, keys: { M9_1: true, M9_2: true, m_z: true } } } } });
  let html = fs.readFileSync(path.join(ROOT, 'opty.html'), 'utf8')
    .replace(/<script src="https:[^"]*"><\/script>/g, '').replace(/<script src="(firebase-db|lg-icons)\.js[^"]*"><\/script>/g, '');
  for (const f of ['opty-paradox.js', 'opty-match.js', 'opty-shape.js', 'opty-layout.js', 'opty-hub.js', 'opty-report.js', 'board-broken.js', 'print-labels.js', 'order-labels.js'])
    html = html.replace(new RegExp(`<script src="${f.replace('.', '\.')}[^"]*"></script>`), () => `<script>${fs.readFileSync(path.join(ROOT, f), 'utf8')}</script>`);
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://luzglass-test.vercel.app/opty.html',
    beforeParse(w) {
      w._lgDb = db; w.lgRequireAuthAsync = async () => ({});
      w.lgEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
      w.TextDecoder = TextDecoder; w.CSS = { escape: s => String(s).replace(/"/g, '\\"') };
      w.Date.now = () => Date.parse('2026-12-03T10:00:00Z');
    } });
  const w = dom.window, doc = w.document;
  await tick();
  const sent = []; w.optyLabelsSend = async (labels, name, ids) => { sent.push({ labels, name, ids }); };
  await w.eval('repLoad()');
  for (let i = 0; i < 40 && !doc.querySelector('[data-rbo]'); i++) await tick();
  check('report card has "💥 הוצא שברים מדוח 5909"', (doc.querySelector('[data-rbo="5909"]') || {}).textContent, '💥 הוצא שברים מדוח 5909');
  doc.querySelector('[data-rbo="5909"]').click();
  const dlg = () => doc.querySelector('.rask');
  for (let i = 0; i < 40 && !dlg().querySelector('[data-brk]'); i++) await tick();
  const btns = () => [...dlg().querySelectorAll('.bkrow [data-brk]')];
  check('3 glasses by client; linked+cut and not-linked can break, order not cut yet cannot', [btns().length, btns().map(b => !b.disabled)], [3, [true, true, true]]);
  check('row shows order # and shape #', /הזמנה L100 · צורה 4711/.test(dlg().textContent), true);
  const q = dlg().querySelector('[data-q]'); q.value = 'L100'; q.dispatchEvent(new w.Event('input'));
  check('search by order number → one row', [...dlg().querySelectorAll('.bkrow')].filter(x => x.style.display !== 'none' && x.closest('[data-grp]').style.display !== 'none').length, 1);
  q.value = '4711'; q.dispatchEvent(new w.Event('input'));
  check('search by shape number → one row', [...dlg().querySelectorAll('.bkrow')].filter(x => x.style.display !== 'none' && x.closest('[data-grp]').style.display !== 'none').length, 1);
  dlg().querySelector('[data-geo="0"]').click();
  check('shape view opens (no break question)', [/הצורה/.test(dlg().querySelector('.rask-q').textContent), !!dlg().querySelector('[data-yes]')], [true, false]);
  dlg().querySelector('[data-a="list"]').click();
  dlg().querySelector('[data-brk="0"]').click();
  check('break asks first and says what happens', [/להגדיר כשבר/.test(dlg().textContent), /תחנת הבדיקה/.test(dlg().textContent)], [true, true]);
  dlg().querySelector('[data-yes]').click();
  for (let i = 0; i < 40 && !(db._data.orders.o1.brokenChisum); i++) await tick();
  for (let i = 0; i < 10; i++) await tick();
  const o1 = db._data.orders.o1;
  check('a broken label was sent for it', sent.map(x => [x.labels.length, x.labels[0].broken, x.labels[0].dims, x.labels[0].shape, x.ids]), [[1, true, '500 × 600', '4711', ['o1']]]);
  check('written like board 💥: brokenChisum with redoAt, arrived mark removed', [!!o1.brokenChisum[0].redoAt, o1.brokenChisum[0].track, (o1.chisumArrivedIdxs || {})[0], (o1.chisumClosedIdxs || {})[0]], [true, 'chisum', undefined, true]);
  check('row now says already broken', [/כבר רשום כשבר/.test(dlg().textContent), btns()[0] && btns()[0].disabled], [true, true]);
  //  לא מחובר להזמנה → גם הוא לתחנת הבדיקה (workday/csLoose), ומדבקה
  dlg().querySelector('[data-brk="1"]').click();
  check('unlinked: says it goes to the check station + label', [/תחנת הבדיקה/.test(dlg().textContent), /מדבקת שבר/.test(dlg().textContent)], [true, true]);
  dlg().querySelector('[data-yes]').click();
  for (let i = 0; i < 40 && !((db._data.workday || {}).csLoose); i++) await tick();
  for (let i = 0; i < 10; i++) await tick();
  const lo = db._data.workday.csLoose, lk = Object.keys(lo)[0];
  check('loose break in station from report 5909', Object.values(lo).map(m => [m.fromRep, m.fromKey, m.client, m.w, m.h]), [['5909', 'M9_2', 'בית', 700, 800]]);
  check('second label sent (no order)', [sent.length, sent[1] && sent[1].ids, sent[1] && sent[1].labels[0].broken], [2, [], true]);
  check('same glass now says already broken', btns()[1].disabled, true);
  check('nothing went straight to pending', (db._data.meta.optyRepPending || {}).manual, undefined);
  //  ✓ נבדק בתחנה → "ייבא שברים שנבדקו" → ממתין; הסימון יורד מהתחנה
  lo[lk].checkedAt = Date.parse('2026-12-03T11:00:00Z');
  dlg().querySelector('[data-a="no"]').click();
  await w.eval('repBrokenLoad()');
  check('import list has the checked loose break', w.eval('REPBRK.map(x => [x.loose ? 1 : 0, x.client, x.w])'), [[1, 'בית', 700]]);
  doc.querySelector('[data-rbrk]').click();
  const sel = dlg().querySelector('[data-g="0"]'); if (!sel.value) { sel.value = [...sel.options].map(o => o.value).find(Boolean) || ''; }
  dlg().querySelector('[data-to]').value = '5909';
  w.confirm = () => true;
  dlg().querySelector('[data-a="go"]').click();
  for (let i = 0; i < 40 && !lo[lk].optyRepNo; i++) await tick();
  for (let i = 0; i < 10; i++) await tick();
  const rws = db._data.meta.optyRepBatches['5909'].rows, rr = (Array.isArray(rws) ? rws : Object.values(rws)).find(r => r.key === 'bl_' + lk);
  check('imported into report 5909 as שבר, loose marked with the report', [rr && rr.src, rr && rr.client, rr && rr.w, lo[lk].optyRepNo], ['broken', 'בית', 700, '5909']);
  if (failed) { console.error(`\n${failed} failed`); process.exit(1); } else console.log('\nall passed');
})().catch(e => { console.error(e); process.exit(1); });
