//  דוחות ותעודות (בן, 24/11): node scripts/test-opty-report.js
const L = require('../opty-layout.js'); Object.assign(global, L);
const R = require('../opty-report.js');
let fail = 0; const check = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fail++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + (ok ? '' : '\n   got ' + JSON.stringify(a) + '\n   exp ' + JSON.stringify(b))); };
const jobs = {
  M1: { job: 'M1', day: '2026-11-24', mat: '08S', matName: '8 mm clear', pieces: {
    1: { client: 'BathPlace', name: 'דרורית', w: 1885, h: 660, qty: 1, note: 'חיסום/ללא' },
    2: { client: 'BathPlace', name: 'דרורית', w: 1885, h: 375, qty: 1, note: 'חיסום/ללא' },   // הורד ביד
    3: { client: 'BathPlace', name: 'סון', w: 1885, h: 750, qty: 2, note: 'ללא חיסום/ללא' },
    4: { client: 'H.B.GLASS', name: 'אורלי', w: 660, h: 1885, qty: 1, note: 'חיסום/חור' },
    5: { client: 'T', name: 'ט', w: 1000, h: 500, qty: 1, note: 'טריפלקס' },
    6: { client: 'P', name: 'פ', w: 900, h: 400, qty: 1, note: 'חיסום/חור/צבע 7016' },
    7: { client: 'C', name: 'צ', w: 800, h: 300, qty: 1, note: 'CNC' } } },
  M2: { job: 'M2', day: '2026-11-24', mat: '05MIR', matName: '5 mm mirror', pieces: {
    1: { client: 'X', name: 'a', w: 500, h: 500, qty: 1, note: '' },   // בלי הערה — לא בחיסום
    2: { client: 'X', name: 'b', w: 600, h: 600, qty: 1, note: 'חיסום' } } },
  M3: { job: 'M3', day: '2026-11-23', mat: '08S', matName: '8 mm clear', pieces: { 1: { client: 'Y', name: 'z', w: 1, h: 1, qty: 1, note: 'חיסום' } } },
};
const rep = { manual: {
  k1: { client: 'ידני', name: '', glass: '8 mm clear', w: 1885, h: 660, qty: 3, at: 5 },
  k2: { client: 'ידני', name: '', glass: '10 mm', w: 700, h: 700, qty: 1, at: 6, kind: 'triplex' },
  k3: { client: 'ידני', name: '', glass: '8', w: 650, h: 650, qty: 1, at: 7, kind: 'paint', color: '040NWC' } }, hide: { M1_2: true } };
const rows = R.lgOptyReportRows(jobs, '2026-11-24', {}, rep);
const keys = k => R.lgOptyReportFor(rows, k).map(r => r.key);

check('P1 note → process', ['חיסום/חור/צבע 7016', 'טריפלקס מט', 'CNC', 'חיסום/חור'].map(R.lgOptyReportProc),
  [{ triplex: '', paint: '7016', cnc: false }, { triplex: 'טריפלקס מט', paint: '', cnc: false }, { triplex: '', paint: '', cnc: true }, { triplex: '', paint: '', cnc: false }]);
check('A1 chisum = only what says "חיסום" (no note / CNC / triplex / "ללא חיסום" out); other day out',
  keys('chisum'), ['M1_1', 'M1_4', 'M1_6', 'M2_2', 'm_k1', 'm_k3']);
check('A2 paint (also in chisum)', keys('paint'), ['M1_6', 'm_k3']);
check('A3 CNC (in chisum only if it also says חיסום)', keys('cnc'), ['M1_7']);
check('A4 triplex only', keys('triplex'), ['M1_5', 'm_k2']);
check('A5 hidden row kept in the page list', rows.find(r => r.key === 'M1_2').hidden, true);
check('A6 glass-type setting does not matter — only the note', R.lgOptyReportFor(R.lgOptyReportRows(jobs, '2026-11-24', { '08S': { chisum: true }, '05MIR': { chisum: true } }, {}), 'chisum').map(r => r.key), ['M1_1', 'M1_2', 'M1_4', 'M1_6', 'M2_2']);
check('A7 manual CNC is not in chisum, manual paint is', R.lgOptyReportFor(R.lgOptyReportRows({}, 'd', {}, { manual: { a: { kind: 'cnc', w: 1, h: 1, at: 1 }, b: { kind: 'paint', w: 1, h: 1, at: 2 } } }), 'chisum').map(r => r.key), ['m_b']);

const byC = R.lgOptyReportByClient(R.lgOptyReportFor(rows, 'report'));
check('B1 report = chisum rows by client, then order name', byC.map(c => [c.client, c.orders.map(o => o.name + ':' + o.rows.length)]),
  [['BathPlace', ['דרורית:1']], ['H.B.GLASS', ['אורלי:1']], ['P', ['פ:1']], ['X', ['b:1']], ['ידני', [':2']]]);

check('C0 thickness', ['08S', '10C', '03+3S', ''].map((m, i) => R.lgOptyReportThick(m, i === 3 ? '6 mm clear' : '')), ['8', '10', '3+3', '6']);
check('C1 chisum note: a row per glass, by thickness then width small→big, area m²', R.lgOptyNoteRows(rows, 'chisum').map(r => [r.item, r.h, r.w, r.qty, r.m2]),
  [['חיסום בלבד 5 מ"מ', 598, 598, 1, 0.36], ['חיסום בלבד 8 מ"מ', 898, 398, 1, 0.36], ['חיסום בלבד 8 מ"מ', 650, 650, 1, 0.42],
   ['חיסום בלבד 8 מ"מ', 1883, 658, 1, 1.24], ['חיסום בלבד 8 מ"מ', 658, 1883, 1, 1.24], ['חיסום בלבד 8 מ"מ', 660, 1885, 3, 3.73]]);
check('C1e like note 5900: OptyWay X 402 / Y 1452 → רוחב 1450, גובה 400; decimals rounded; OptyWay polish (grind 2) → as is', R.lgOptyReportRows({ M: { job: 'M', day: 'd', mat: '08S', pieces: {
  1: { w: 402, h: 1452, qty: 1, note: 'חיסום' }, 2: { w: 622.1, h: 345.8, qty: 1, note: 'חיסום' }, 3: { w: 534, h: 535, grind: 2, qty: 1, note: 'חיסום' } } } }, 'd', {}, {}).map(r => [r.w, r.h]), [[1450, 400], [344, 620], [535, 534]]);
check('C1f date on the page = next work day (Thu 26/11 → Sun 29/11)', [R.lgOptyReportOutDay('2026-11-23'), R.lgOptyReportOutDay('2026-11-26')], ['2026-11-24', '2026-11-29']);
check('C1b area like the old note: 1850×712×2 = 2.63', R.lgOptyNoteRows([{ w: 1850, h: 712, qty: 2, mat: '08S', chisum: true }], 'chisum')[0].m2, 2.63);
check('C1c paint item names carry the colour (by client: P, then ידני)', R.lgOptyNoteRows(rows, 'paint').map(r => r.item), ['צבע 7016 8 מ"מ', 'צבע 040NWC 8 מ"מ']);
check('C1d triplex item names', R.lgOptyNoteRows(rows, 'triplex').map(r => r.item), ['טריפלקס 8 מ"מ', 'טריפלקס 10 מ"מ']);
const html = R.lgOptyReportHtml('chisum', rows, '2026-11-24', 5901);
check('C2 note has no client names', /BathPlace|דרורית|ידני/.test(html), false);
check('C3 chisum note: number, to Uzi, original, total', /הזמנה מס׳ 5901/.test(html) && /לכבוד: עוזי/.test(html) && /מקור/.test(html) && /סה"כ/.test(html), true);
const ht = R.lgOptyReportHtml('triplex', rows, 'x', 5902);
check('C5 other notes: empty line to fill "לכבוד" by hand', /לכבוד: <span class="blank">/.test(ht), true);
check('C4 triplex note says טריפלקס and has no chisum rows', /תעודת טריפלקס/.test(ht) && !/חיסום בלבד/.test(ht), true);
const h2 = R.lgOptyReportHtml('report', rows, '2026-11-24', 5901);
check('D1 report shows clients and orders, not triplex', /BathPlace/.test(h2) && /דרורית/.test(h2) && /ידני/.test(h2) && !/>T</.test(h2), true);
const h3 = R.lgOptyReportHtml('report-triplex', rows, '2026-11-24', 5902);
check('D5 triplex report (Ben 25/11): own page by client, only triplex, not in chisum report', /דוח טריפלקס/.test(h3) && />T</.test(h3) && !/BathPlace/.test(h3) && !/דוח חיסום/.test(h3) && !/>T</.test(h2), true);
check('D6 triplex report rows = triplex note rows', R.lgOptyReportFor(rows, 'report-triplex').map(r => r.key), ['M1_5', 'm_k2']);
check('D2 date line', R.lgOptyReportDate('2026-08-18'), 'יום שלישי 18 אוגוסט 2026');
check('D3 empty day', /אין זכוכית/.test(R.lgOptyReportHtml('report', [], '2026-11-24', 0)), true);
check('D4 escapes', /<b>x/.test(R.lgOptyReportHtml('report', [{ client: '<b>x', name: '', glass: '', w: 1, h: 1, qty: 1, chisum: true }], 'x', 0)), false);
const hz = R.lgOptyReportHtml('report', rows, '2026-11-26', 5901);
check('E1 date chosen by hand (Ben 26/11) wins; bad value → regular next work day', [/יום שלישי 1 דצמבר 2026/.test(R.lgOptyReportHtml('chisum', rows, '2026-11-26', 5901, '2026-12-01')), /יום ראשון 29 נובמבר 2026/.test(R.lgOptyReportHtml('chisum', rows, '2026-11-26', 5901, 'x')), /יום ראשון 29 נובמבר 2026/.test(hz)], [true, true, true]);
check('E2 stripes: every other glass row grey, also when printing (Ben 26/11)', [(h2.match(/<tr class="z">/g) || []).length, /print-color-adjust:exact/.test(h2), (R.lgOptyReportHtml('chisum', rows, 'd', 1).match(/<tr class="z">/g) || []).length], [3, true, 3]);
//  ישר ל-Brother (בן, 26/11): מודל עמודים
const pm = R.lgOptyReportPrintModel('report', rows, '2026-11-26', 5901, '2026-12-01');
check('F1 head: number, report name, chosen date', [pm.head.title, pm.head.sub, pm.head.date, pm.head.orig], ['הזמנה מס׳ 5901', 'דוח חיסום', 'יום שלישי 1 דצמבר 2026', false]);
check('F2 report lines = clients, orders, rows; stripes every other row', pm.pages[0].map(l => l.t + (l.z ? 'z' : '')).join(''), 'corcorzcorcorzccrrz');   // 29/11: לפני השורות הידניות — כותרת "תוספות" (c)
check('F2b hand-added rows come last, after a red "additions" title', pm.pages[0].filter(l => l.t === 'c').map(l => l.text + (l.red ? '!' : '')).slice(-2), [R.LG_REPORT_EXTRA_TITLE + '!', 'ידני']);
const pn = R.lgOptyReportPrintModel('chisum', rows, '2026-11-26', 5901);
check('F3 note: rows + total, date = next work day, to Uzi', [pn.pages[0].length, pn.pages[0][6].t, pn.pages[0][6].cells[3], pn.head.date, pn.head.to], [7, 't', '8', 'יום ראשון 29 נובמבר 2026', 'לכבוד: עוזי']);
const big = {}; for (let i = 1; i <= 90; i++) big[i] = { client: 'C' + Math.floor(i / 10), name: 'n' + (i % 3), w: 500 + i, h: 600, qty: 1, note: 'חיסום' };
const pb = R.lgOptyReportPrintModel('report', R.lgOptyReportRows({ M: { job: 'M', day: 'd', mat: '08S', pieces: big } }, 'd', {}, {}), 'd', 1, '', 40);
const units = { c: 1.8, o: 1.3, r: 1, t: 1.5 };
check('F4 long report splits into pages, none over the limit, no client/order title left last on a page, all 90 rows kept',
  [pb.pages.length > 2, pb.pages.every(pg => pg.reduce((n, l) => n + units[l.t], 0) <= 40), pb.pages.every(pg => pg[pg.length - 1].t === 'r'), pb.pages.flat().filter(l => l.t === 'r').length], [true, true, true, 90]);
check('F5 empty day', R.lgOptyReportPrintModel('cnc', [], 'd', 1).empty, true);
check('G1 clients A-Z, English first then Hebrew, no name last (Ben 26/11)', ['מאור', 'בלי שם לקוח', 'zeta glass', 'א.א.פנדה', 'BathPlace', 'דודו עקיבא', 'H.B.GLASS', '3D זכוכית', 'S GLASS'].sort(R.lgOptyClientCmp),
  ['3D זכוכית', 'BathPlace', 'H.B.GLASS', 'S GLASS', 'zeta glass', 'א.א.פנדה', 'דודו עקיבא', 'מאור', 'בלי שם לקוח']);
check('G2 report groups follow that order', R.lgOptyReportByClient([{ client: 'מאור', name: 'a' }, { client: 'BathPlace', name: 'b' }, { client: 'א.א.פנדה', name: 'c' }]).map(c => c.client), ['BathPlace', 'א.א.פנדה', 'מאור']);
//  מדבקות לפי לקוח (בן, 29/11)
check('L1 clients in the report (chisum only), in report order, with units', R.lgOptyRepLabelClients(rows), [{ client: 'BathPlace', units: 1 }, { client: 'H.B.GLASS', units: 1 }, { client: 'P', units: 1 }, { client: 'X', units: 1 }, { client: 'ידני', units: 4 }]);
const lb = R.lgOptyRepLabels(rows, ['ידני', 'H.B.GLASS']);
//  בן, 7/12: + סוג הזכוכית בעברית, כמו במדבקה מהחיסום
check('L2 only chosen clients, one label per unit, small × big (net, as on the report), client + sketch name + glass', lb, [
  { title: 'H.B.GLASS', dims: '658 × 1883', sketchName: 'אורלי', glass: '8 שקוף' },
  { title: 'ידני', dims: '660 × 1885', sketchName: '', glass: '8 שקוף' }, { title: 'ידני', dims: '660 × 1885', sketchName: '', glass: '8 שקוף' }, { title: 'ידני', dims: '660 × 1885', sketchName: '', glass: '8 שקוף' },
  { title: 'ידני', dims: '650 × 650', sketchName: '', glass: '8' }]);
check('L5 glass name saved in settings wins (8AC → 8 חלבי, no "mm")', [R.lgOptyGlassHe('08AC', '8 mm acid', { '08AC': { he: '8 חלבי' } }), R.lgOptyGlassHe('10AC', '10mm acid', { '10AC': { he: '10mm חלבי' } })], ['8 חלבי', '10 חלבי']);
check('L6 broken label from a report: glass in Hebrew', R.lgOptyRepBreakLabel({ client: 'X', w: 500, h: 900, glass: '8 mm acid', mat: '08AC' }, { '08AC': { he: '8 חלבי' } }).glass, '8 חלבי');
check('L3 triplex / hidden / no-chisum rows never get a label', R.lgOptyRepLabels(rows, ['T', 'C']).length + R.lgOptyRepLabels(rows, ['BathPlace']).length, 1);
check('L4 nothing chosen → nothing', R.lgOptyRepLabels(rows, []), []);
//  ידני / שבר בדוח (בן, 29/11): "י" / "ש" קטן, סוג זכוכית מהשבר, רק שברים שנבדקו
const mats = { '08S': '8 mm clear', '08C': '8 mm extra clear', '08AC': '8 mm acid', '10C': '10 mm extra clear' };
check('M1 mark: manual י, broken ש, OptyWay none', [{ src: 'manual' }, { src: 'broken' }, { src: 'opty' }].map(R.lgOptyRepMark), ['ידני', 'שבר', '']);
check('M2 broken glass from sku / Hebrew name', [{ sku: '8SMH' }, { sku: '8CMH' }, { sku: '8ACMH' }, { sku: '10CMH' }, { mm: 8, glass: 'שקוף' }, { mm: 8, glass: 'קליר' }, { sku: '5MIRM' }, {}].map(i => R.lgOptyBrokenGlass(i, mats)),
  ['8 mm clear', '8 mm extra clear', '8 mm acid', '10 mm extra clear', '8 mm clear', '8 mm extra clear', '', '']);
const bo = [
  { id: 'a', orderNum: 'L1', orderClient: 'כהן', sketchName: 'דני', items: [{ w: 700, h: 1900, sku: '8SMH', name: 'x' }, { w: 500, h: 1800, sku: '8CMH' }],
    brokenChisum: { 0: { redoAt: 1, redoCheckedAt: Date.parse('2026-11-29T09:00:00') }, 1: { redoAt: 1 } } },
  { id: 'b', orderNum: 'L2', orderClient: 'לוי', items: [{ w: 400, h: 1000, sku: '8SMH' }], brokenChisum: [{ redoAt: 1, redoCheckedAt: Date.parse('2026-11-20T09:00:00') }] },
  { id: 'c', orderNum: 'L3', items: [{ w: 1, h: 1 }], brokenChisum: { 0: { redoCheckedAt: 5, optyRepNo: '5906' } } },
  { id: 'd', orderNum: 'L4', items: [{ w: 1, h: 1 }], brokenChisum: { 0: { redoCheckedAt: 5, returnedAt: 6 } } }];
const bi = R.lgOptyBrokenToImport(bo, mats, '2026-11-25');
check('M3 only checked, not imported, not returned; newest first; pre-ticked from the start day',
  bi.map(x => [x.orderNum, x.idx, x.w, x.h, x.glass, x.client, x.name, x.pre]), [['L1', 0, 700, 1900, '8 mm clear', 'כהן', 'דני', true], ['L2', 0, 400, 1000, '8 mm clear', 'לוי', '', false]]);
const mr = R.lgOptyReportRows({}, '', {}, { manual: { k1: { w: 1, h: 2, glass: 'g', client: 'c', kind: 'chisum' }, k2: { src: 'broken', orderId: 'a', idx: 0, w: 1, h: 2, glass: 'g', client: 'c', kind: 'chisum', at: 1 } } });
check('M4 pending manual row keeps broken source + order link', mr.map(r => [r.src, r.orderId, r.idx]), [['manual', '', ''], ['broken', 'a', 0]]);
const mh = R.lgOptyReportHtml('report', [{ src: 'manual', client: 'c', glass: '8 mm clear', w: 1, h: 2, qty: 1, chisum: true }, { src: 'opty', client: 'c', glass: '8 mm gray', w: 1, h: 2, qty: 1, chisum: true }], 'd', 1, '2026-11-29');
check('M5 printed report shows small י only on the manual row', (mh.match(/class="mk"/g) || []).length, 1);
const mp = R.lgOptyReportPrintModel('report', [{ src: 'broken', client: 'c', glass: 'g', w: 1, h: 2, qty: 1, chisum: true }], 'd', 1, '2026-11-29');
check('M6 Brother print line carries ש', mp.pages[0].filter(l => l.t === 'r').map(l => l.mk), ['שבר']);
check('M7 notes (delivery) never carry the mark', R.lgOptyReportHtml('chisum', [{ src: 'manual', client: 'c', glass: '8 mm clear', w: 1, h: 2, qty: 1, chisum: true }], 'd', 1).includes('class="mk"'), false);
//  צבע (בן, 1/12): שמות לקוחות בתעודת צבע + מדבקות צבע (צבע, מידה, לקוח)
check('PC1 paint note rows carry the client, sorted by client', R.lgOptyNoteRows(rows, 'paint').map(r => [r.client, r.item]), [['P', 'צבע 7016 8 מ"מ'], ['ידני', 'צבע 040NWC 8 מ"מ']]);
const ph = R.lgOptyReportHtml('paint', rows, '2026-11-24', 7);
check('PC2 printed paint note has a client heading per client', [(ph.match(/<tr class="c">/g) || []).length, ph.includes('>P<'), ph.includes('>ידני<')], [2, true, true]);
check('PC3 chisum note stays without client headings', (R.lgOptyReportHtml('chisum', rows, '2026-11-24', 7).match(/<tr class="c">/g) || []).length, 0);
const ppm = R.lgOptyReportPrintModel('paint', rows, '2026-11-24', 7);
check('PC4 Brother paint note: client line before its rows', ppm.pages[0].map(l => l.t === 'c' ? 'c:' + l.text : l.t), ['c:P', 'r', 'c:ידני', 'r', 't']);
check('PC5 paint label clients = only paint glass', R.lgOptyRepLabelClients(rows, 'paint'), [{ client: 'P', units: 1 }, { client: 'ידני', units: 1 }]);
check('PC6 paint label: client, size, colour + thickness', R.lgOptyRepLabels(rows, ['P', 'ידני'], 'paint'), [
  { title: 'P', dims: '398 × 898', sketchName: 'פ', glass: 'צבע 7016 · 8 מ"מ' }, { title: 'ידני', dims: '650 × 650', sketchName: '', glass: 'צבע 040NWC · 8 מ"מ' }]);
check('PC7 regular labels: plain glass line, not the paint one', R.lgOptyRepLabels(rows, ['P']).map(l => /צבע/.test(l.glass || '')), [false]);
//  מקור + העתק, דו-צדדי (בן, 1/12)
check('DC1 1-page note: original+blank, copy+blank (copy on its own sheet)', R.lgOptyNoteCopies(['o1'], ['c1'], '_'), [['o1', '_'], ['c1', '_']]);
check('DC2 2-page note: no padding', R.lgOptyNoteCopies(['o1', 'o2'], ['c1', 'c2'], '_'), [['o1', 'o2'], ['c1', 'c2']]);
check('DC3 3-page note: padded to 4 each', R.lgOptyNoteCopies(['o1', 'o2', 'o3'], ['c1', 'c2', 'c3'], '_').map(a => a.length), [4, 4]);
const nh = R.lgOptyNoteHtmlWithCopy(R.lgOptyReportHtml('paint', rows, '2026-11-24', 7));
check('DC4 browser note: original then copy on a new page', [(nh.match(/<b>מקור<\/b>/g) || []).length, (nh.match(/<b>העתק<\/b>/g) || []).length, nh.indexOf('<b>מקור</b>') < nh.indexOf('break-before:page'), nh.indexOf('break-before:page') < nh.indexOf('<b>העתק</b>')], [1, 1, true, true]);
check('DC5 body appears twice, html wrapper once', [(nh.match(/<body>/g) || []).length, (nh.match(/<table>/g) || []).length], [1, 2]);
//  כבר רשומה (בן, 1/12 — דוח 5906)
const NOW = Date.parse('2026-12-01T10:00:00');
const BB = { 5906: { no: 5906, at: NOW - 3 * 864e5, date: '2026-11-28', rows: [
    { key: 'M1_1', src: 'opty', client: 'ויקטורי גלאס', name: '250888', w: 600, h: 540, glass: '6 mm' },
    { key: 'M1_2', src: 'opty', client: 'אלעד טנצר', name: 'קרית נטפים', w: 1378, h: 1535, glass: '8 mm' },
    { key: 'M1_3', src: 'opty', client: 'BathPlace', name: 'דוד', w: 1900, h: 470, glass: '8 mm' },
    { key: 'm_a', src: 'manual', client: 'המקום שי', name: '', w: 750, h: 2475, glass: '8 mm' }] },
  5800: { no: 5800, at: NOW - 30 * 864e5, rows: [{ key: 'X', src: 'opty', client: 'סלע', name: '', w: 630, h: 1970 }] } };
check('DU1 manual "ויקטורי" 540×600 → found in 5906', R.lgOptyRepDupes({ w: 540, h: 600, client: 'ויקטורי', name: '' }, [], BB, NOW).map(d => d.no), ['5906']);
check('DU2 size within 5 mm, either way round', R.lgOptyRepDupes({ w: 1533, h: 1380, client: 'אלעד', name: '' }, [], BB, NOW).length, 1);
check('DU3 same size, other client → no warning', R.lgOptyRepDupes({ w: 540, h: 600, client: 'רפאל', name: '' }, [], BB, NOW).length, 0);
check('DU4 same client, other order name → no warning', R.lgOptyRepDupes({ w: 1900, h: 470, client: 'BathPlace', name: 'משה' }, [], BB, NOW).length, 0);
check('DU5 "המקום לאמבט / שי" = "המקום שי"', R.lgOptyRepDupes({ w: 2472, h: 750, client: 'המקום לאמבט', name: 'שי' }, [], BB, NOW).length, 1);
check('DU6 older than 14 days ignored', R.lgOptyRepDupes({ w: 630, h: 1970, client: 'סלע', name: '' }, [], BB, NOW).length, 0);
check('DU7 "רפאלי" = "זכוכיות רפאל"', R.lgOptyDupSameClient({ client: 'רפאלי' }, { client: 'זכוכיות רפאל', name: 'דור' }), true);
check('DU8 generic words do not match ("גלאס")', R.lgOptyDupSameClient({ client: 'S GLASS' }, { client: 'ויקטורי גלאס' }), false);
check('DU11 "נועם" ≠ "אבינועם" (בן, 7/12)', R.lgOptyDupSameClient({ client: 'BathPlace', name: 'נועם' }, { client: 'BathPlace', name: 'אבינועם' }), false);
check('DU12 "רועי 1" = "רועי"', R.lgOptyDupSameClient({ client: 'BathPlace', name: 'רועי 1' }, { client: 'BathPlace', name: 'רועי' }), true);
check('DU13 "רועי 1" ≠ "רועי 2"', R.lgOptyDupSameClient({ client: 'BathPlace', name: 'רועי 1' }, { client: 'BathPlace', name: 'רועי 2' }), false);
check('DU14 "המקום לאמבט / שי" with name "שי כהן" = "שי"', R.lgOptyDupSameClient({ client: 'המקום', name: 'שי כהן' }, { client: 'המקום', name: 'שי' }), true);
const PEND = [{ key: 'b1', src: 'broken', client: 'המקום לאמבט', name: 'שי', w: 750, h: 2475 }, { key: 'm2', src: 'manual', client: 'המקום שי', name: '', w: 750, h: 2475 },
  { key: 'o1', src: 'opty', client: 'א.ש.מקלחונים', name: '0771', w: 782, h: 1887 }, { key: 'o2', src: 'opty', client: 'א.ש.מקלחונים', name: '0771', w: 782, h: 1887 },
  { key: 'o3', src: 'opty', client: 'אלעד טנצר', name: 'קרית נטפים', w: 1378, h: 1535 }];
const PD = R.lgOptyRepPendingDupes(PEND, BB, NOW);
check('DU9 before issuing: broken+manual Shai, Elad already in 5906; two real 0771 glasses not flagged', PD.map(d => d.row.key + ':' + d.reps.join(',') + ':' + d.inPend), ['b1:5906:1', 'm2:5906:1', 'o3:5906:0']);
check('DU10 line text', R.lgOptyDupLine({ no: '5907', client: 'ויקטורי', name: '', w: 600, h: 540, src: 'manual' }), 'דוח 5907 · ויקטורי · 600×540 (ידני)');
//  הסרה מדוח שיצא (בן, 2/12)
const RB = { no: 5909, rows: [
  { key: 'M9_1', src: 'opty', client: 'א', name: 'x', w: 500, h: 600, glass: '8 mm clear', chisum: true },
  { key: 'm_z', src: 'manual', client: 'טום גלאס', name: 'משה לוי', w: 452, h: 2000, glass: '8 mm extra clear', qty: 2, chisum: true },
  { key: 'b_o1_0', src: 'broken', orderId: 'o1', idx: 0, client: 'ב', name: 'L1', w: 300, h: 300, glass: '8 mm clear', chisum: true },
  { key: 'm_p', src: 'manual', client: 'צ', name: '', w: 400, h: 400, glass: '8 mm clear', chisum: true, paint: '7016' }],
  keys: { M9_1: true, m_z: true, b_o1_0: true, m_p: true }, notes: { chisum: { at: 1 } } };
const meta = { at: 99, by: 'ben', id: 'x1' };
const r1 = R.lgOptyBatchRemove(RB, 'M9_1', 'back', meta);
check('RM1 opty back: row out, key out → returns to pending; original untouched', [r1.batch.rows.length, r1.batch.keys.M9_1, r1.pend, RB.rows.length, r1.batch.removed.x1.mode], [3, undefined, null, 4, 'back']);
check('RM1b pending really shows it again', R.lgOptyPendingRows({ M9: { job: 'M9', day: '2026-12-02', mat: '08S', matName: '8 mm clear', pieces: { 1: { client: 'א', name: 'x', w: 600, h: 500, qty: 1, note: 'חיסום' } } } }, {}, {}, { 5909: r1.batch }, {}).map(r => r.key), ['M9_1']);
const r2 = R.lgOptyBatchRemove(RB, 'M9_1', 'del', meta);
check('RM2 opty del: row out, key stays → not back in pending', [r2.batch.rows.length, r2.batch.keys.M9_1, R.lgOptyPendingRows({ M9: { job: 'M9', day: '2026-12-02', mat: '08S', matName: '8 mm clear', pieces: { 1: { client: 'א', w: 600, h: 500, qty: 1, note: 'חיסום' } } } }, {}, {}, { 5909: r2.batch }, {}).length], [3, true, 0]);
const r3 = R.lgOptyBatchRemove(RB, 'm_z', 'back', meta);
check('RM3 manual back → pending manual row with same data', [r3.batch.keys.m_z, r3.pend], [undefined, { w: 452, h: 2000, qty: 2, glass: '8 mm extra clear', client: 'טום גלאס', name: 'משה לוי', kind: 'chisum', color: '', at: 99, by: 'ben' }]);
const r4 = R.lgOptyBatchRemove(RB, 'b_o1_0', 'back', meta);
check('RM4 broken back keeps order link', [r4.pend.src, r4.pend.orderId, r4.pend.idx], ['broken', 'o1', 0]);
check('RM5 paint keeps colour', R.lgOptyBatchRemove(RB, 'm_p', 'back', meta).pend.color, '7016');
check('RM6 manual del → nothing to pending', R.lgOptyBatchRemove(RB, 'm_z', 'del', meta).pend, null);
check('RM7 unknown key → unchanged', [R.lgOptyBatchRemove(RB, 'nope', 'del', meta).row, R.lgOptyBatchRemove(RB, 'nope', 'del', meta).batch === RB], [null, true]);
check('RM8 rows stored as object (Firebase) also work', R.lgOptyBatchRemove({ rows: { 0: RB.rows[0], 1: RB.rows[1] }, keys: {} }, 'm_z', 'del', meta).batch.rows.map(r => r.key), ['M9_1']);
//  טריפלקס בזוגות (בן, 2/12)
const TR = [{ src: 'opty', client: 'a', glass: '8 mm clear', mat: '08S', w: 1480, h: 1350, qty: 2, triplex: 'טריפלקס' }, { src: 'opty', client: 'a', glass: '8 mm clear', mat: '08S', w: 1180, h: 1380, qty: 8, triplex: 'טריפלקס' }, { src: 'manual', client: 'b', glass: '10 mm', w: 700, h: 700, qty: 3, triplex: 'טריפלקס' }];
const tpm = R.lgOptyReportPrintModel('triplex', TR, '2026-12-01', 5908);
const tcells = tpm.pages.flat().filter(l => l.cells).map(l => l.cells[3]);
check('TP1 triplex note print: header זוגות, 2→1, 8→4, 3→1½, total 13→6½', [tpm.cols[3], tcells.sort()], ['זוגות', ['1', '1½', '4', '6½'].sort()]);
const tht = R.lgOptyReportHtml('triplex', TR, '2026-12-01', 5908);
check('TP2 triplex note html says זוגות and total 6½', /<th>זוגות<\/th>/.test(tht) && /<td>6½<\/td>/.test(tht), true);
check('TP3 chisum note still כמות', /<th>כמות<\/th>/.test(R.lgOptyReportHtml('chisum', rows, '2026-11-24', 5901)), true);
//  ⚠ בחיסום ולא בשום דוח (בן, 2/12)
global.LG_REP_START_DAY = R.LG_REP_START_DAY;
const MJ = { M00518: { pieces: { 90: { client: 'פלג', name: 'מורד', w: 232.1, h: 2002, shape: '276354', note: 'חיסום/חור' } } }, M00522: { pieces: { 1: { w: 159, h: 1002 } } } };
const T0 = Date.parse('2026-12-02T12:00:00');
const MO = [
  { id: 'a', orderNum: 'L1487-2', orderClient: 'פלג מקלחונים', sketchName: 'מורד', createdAt: T0 - 86400000, stage: 'workday', items: [{ chisum: true, w: 210, h: 2000, optyJob: 'M00518', optyShape: '276354', name: '8 שקוף מחוסם' }] },
  { id: 'b', orderNum: 'L1487-1', orderClient: 'פלג', sketchName: 'יניב', createdAt: T0 - 86400000, stage: 'workday', items: [{ chisum: true, w: 157, h: 1000, optyJob: 'M00522', optyPos: 1 }] },
  { id: 'c', orderNum: 'L9', orderClient: 'X', sketchName: 'q', createdAt: T0 - 86400000, stage: 'workday', items: [{ chisum: true, w: 500, h: 500 }] },
  { id: 'd', orderNum: 'L10', orderClient: 'שמשון ימיני', sketchName: '3234', createdAt: T0 - 86400000, stage: 'workday', stationManualAt: T0, items: [{ chisum: true, w: 600, h: 600 }, { chisum: false, w: 1, h: 1 }] },
  { id: 'e', orderNum: 'L11', orderClient: 'Y', sketchName: 'z', createdAt: T0 - 86400000, stage: 'workday', items: [{ chisum: true, w: 700, h: 700, optyJob: 'M00999', optyPos: 3 }] } ];
const MB = { 5909: { no: 5909, at: T0, rows: [{ key: 'M00518_90', client: 'פלג', w: 2002, h: 232 }, { key: 'M00522_1', client: 'פלג', w: 1000, h: 157 }] } };
const ms = (b, o) => R.lgOptyMissingFromReports(MO, Object.assign({ inStation: ['a', 'b', 'c', 'd', 'e'], pending: [], batches: b, jobs: MJ, now: T0 }, o || {})).map(x => x.orderNum);
check('NR1 linked pieces in report 5909 (shape and position, sizes differ) → nothing missing; manual move without report → L10', ms(MB), ['L10']);
check('NR2 report gone → both linked pieces missing', ms({}), ['L1487-2', 'L1487-1', 'L10']);
check('NR3 not in station → not checked', ms({}, { inStation: [] }), []);
check('NR4 manual move but same client + size in a report → not missing', ms({ 1: { no: 1, at: T0, rows: [{ key: 'm_1', client: 'שמשון ימיני', name: '3234', w: 600, h: 600 }] } }), ['L1487-2', 'L1487-1']);
check('NR5 in pending (by key) → not missing', ms({}, { pending: [{ key: 'M00518_90' }, { key: 'M00522_1' }] }), ['L10']);
check('NR6 marked optyRepNo / skip → not listed', R.lgOptyMissingFromReports([Object.assign({}, MO[3], { items: [{ chisum: true, w: 600, h: 600, optyRepNo: 'skip' }] })], { inStation: ['d'], now: T0 }).length, 0);
//  💥 הוצא שברים מדוח (בן, 3/12)
{
  const J = { M1: { job: 'M1', pieces: { 3: { shape: '501' }, 4: { shape: '' } } } };
  const O = [
    { id: 'a', orderNum: 'L1', stage: 'chisum', items: [{ name: 'x', optyJob: 'M1', optyShape: '501' }, { optyJob: 'M1', optyPos: 4 }] },
    { id: 'b', orderNum: 'L2', stage: 'chash', items: [{ optyJob: 'M9', optyShape: '7' }] },
    { id: 'c', orderNum: 'L3', stage: 'wd', items: [{}, { optyShape: '900' }], brokenChisum: { 0: { at: 1, redoAt: 1 } } },
  ];
  const BR = [{ key: 'M1_3', src: 'opty', job: 'M1', client: 'דני', w: 500, h: 700 }, { key: 'M1_4', src: 'opty', job: 'M1', client: 'דני', w: 1, h: 2 },
    { key: 'M1_9', src: 'opty', job: 'M1', client: 'רון', w: 3, h: 4 }, { key: 'm_1', src: 'broken', orderId: 'c', idx: 1, client: 'גל', w: 5, h: 6 },
    { key: 'm_2', src: 'broken', orderId: 'c', idx: 0, client: 'גל', w: 5, h: 6 }, { key: 'M1_5', src: 'opty', job: 'M1', hidden: true }];
  const L = R.lgOptyRepBreakList(BR, J, O);
  check('BK1 opty row → order by shape', [L[0].orderId, L[0].idx, L[0].shape, L[0].orderNum, L[0].canBreak], ['a', 0, '501', 'L1', true]);
  check('BK2 opty row without shape → by position', [L[1].orderId, L[1].idx], ['a', 1]);
  check('BK3 not linked → direct to next report', [L[2].orderId, L[2].canBreak, L[2].direct, L[2].kind], ['', true, true, 'chisum']);
  check('BK3b not linked + already in station as broken → not again; after it is in a report → can again',
    [R.lgOptyRepBreakList(BR, J, O, { x: { fromKey: 'M1_9' } })[2].why, R.lgOptyRepBreakList(BR, J, O, { x: { fromKey: 'M1_9', optyRepNo: '5911' } })[2].canBreak], ['כבר רשום כשבר', true]);
  {
    const Q = [{ key: 'M1_9', src: 'opty', job: 'M1', client: 'רון', w: 3, h: 4, qty: 2 }];
    const one = R.lgOptyRepBreakList(Q, J, O, { a: { fromKey: 'M1_9' } })[0], two = R.lgOptyRepBreakList(Q, J, O, { a: { fromKey: 'M1_9' }, b: { fromKey: 'M1_9' } })[0];
    check('BK10 qty 2: one broken → can break the second; two → blocked', [one.canBreak, one.nBroken, two.canBreak, two.why], [true, 1, false, 'כבר רשום כשבר']);
  }
  check('BK8 loose checked → import list; not checked / already in report → not',
    R.lgOptyBrokenToImport([], {}, '', { a: { client: 'רון', w: 3, h: 4, glass: '8 mm', shape: '77', checkedAt: 5 }, b: { w: 1, h: 1 }, c: { w: 1, h: 1, checkedAt: 6, optyRepNo: '9' } })
      .map(x => [x.loose, x.client, x.w, x.h, x.glass, x.item]), [['a', 'רון', 3, 4, '8 mm', 'צורה 77']]);
  check('BK9 break label: black שבר, size, shape drawing', R.lgOptyRepBreakLabel(L[0]), { title: 'דני', broken: true, dims: '500 × 700', sketchName: 'x', glass: '', orderNum: 'L1', shape: '501', withShape: true, job: 'M1' });
  check('BK4 broken row → its order item + shape', [L[3].orderId, L[3].idx, L[3].shape, L[3].canBreak], ['c', 1, '900', true]);
  check('BK5 already broken (open) → not again', [L[4].open, L[4].canBreak], [true, false]);
  check('BK6 hidden rows skipped; search text has order#, shape, size both ways', [L.length, /l1/.test(L[0].txt) && /501/.test(L[0].txt) && /700x500/.test(L[0].txt)], [5, true]);
  check('BK7 order not cut yet → cannot break', R.lgOptyRepBreakList([{ key: 'M9_1', src: 'opty', job: 'M9' }], { M9: { pieces: { 1: { shape: '7' } } } }, O)[0].why, 'ההזמנה עוד לא נחתכה');
}
//  🗑 הוסרו מדוחות (בן, 8/12)
{
  const rmB = R.lgOptyBatchRemove(RB, 'M9_1', 'del', meta).batch;
  const back = R.lgOptyRemovedToBatch(rmB, RB.rows[0], { at: 5, by: 'ben' });
  check('RV1 re-add to the same report it was removed from', [back.added, back.batch.rows.length, back.batch.keys.M9_1, back.batch.rows[3].addedBy], [true, 4, true, 'ben']);
  check('RV2 already in report → not twice', [R.lgOptyRemovedToBatch(RB, RB.rows[0], {}).added, R.lgOptyRemovedToBatch(RB, RB.rows[0], {}).batch.rows.length], [false, 4]);
  check('RV3 into another report', R.lgOptyRemovedToBatch({ no: 5914, rows: {}, keys: {} }, RB.rows[1], {}).batch.rows.map(r => r.key), ['m_z']);
  check('RV4 list newest first, skips empty', R.lgOptyRemovedList({ a: { row: { key: 1 }, at: 1 }, b: { row: { key: 2 }, at: 9 }, c: null }).map(x => x.id), ['b', 'a']);
  check('RV5 x_ row to pending keeps order link', [R.lgOptyRowToPend({ key: 'x_o5_2', src: 'manual', orderId: 'o5', idx: 2, w: 1, h: 2, chisum: true }, {}).miss, R.lgOptyRowToPend({ src: 'manual', w: 1, h: 2, ow: 9, oh: 8 }, {}).ow], [true, 9]);
  const ord = [{ id: 'o5', stage: 'chisum', createdAt: Date.now(), stationManualAt: 1, items: [{ chisum: true, w: 300, h: 400 }, null, { chisum: true, w: 777, h: 888 }] }];
  check('RV6 removed on purpose → not "missing from reports"', [R.lgOptyMissingFromReports(ord, { inStation: ['o5'] }).length, R.lgOptyMissingFromReports(ord, { inStation: ['o5'], removed: [{ key: 'x_o5_2', orderId: 'o5', idx: 2 }] }).map(x => x.idx)], [2, [0]]);
}
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
