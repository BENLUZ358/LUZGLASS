//  "💥 שבר" מחלון ההזמנה בלוח (בן, 2/12): node scripts/test-board-broken.js
const fs = require('fs'), path = require('path');
const B = require('../board-broken.js');
const ADMIN = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
let fail = 0; const check = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fail++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + (ok ? '' : '\n   got ' + JSON.stringify(a) + '\n   exp ' + JSON.stringify(b))); };

const coll = { id: 'wa_1', orderNum: 'L1421', orderClient: 'א.מ.מראות', sketchName: '3565', stage: 'collected',
  items: [{ name: '8 שקוף מחוסם', w: 848, h: 2000, chisum: true, optyShape: '275179' }, { name: '8 שקוף', w: 500, h: 600 }] };
const inCh = { id: 'wa_2', stage: 'chisum', chisumReportId: 'r1', chisumArrivedIdxs: { 0: true, 1: true },
  items: [{ name: 'א', w: 1, h: 1, chisum: true }, { name: 'ב', w: 2, h: 2, chisum: true }] };

//  מתי מופיע הכפתור
check('B1 shown after cutting started', ['opty', 'workday', 'chisum', 'paint', 'graphic', 'delivery', 'done', 'collected'].map(s => B.lgBoardCanBreak({ stage: s })), [true, true, true, true, true, true, true, true]);
check('B2 not before cutting', ['', 'pending', 'chash', 'drafter'].map(s => B.lgBoardCanBreak({ stage: s })), [false, false, false, false]);
check('B3 open break → "כבר בשבר"', B.lgBoardBrokenOpen({ brokenChisum: { 1: { at: 1 } } }, 1), true);
check('B4 break that came back → can break again', B.lgBoardBrokenOpen({ brokenChisum: { 1: { at: 1, returnedAt: 2 } } }, 1), false);
check('B5 array-shaped brokenChisum', B.lgBoardBrokenOpen({ brokenChisum: [null, { at: 1 }] }, 1), true);

//  מה נכתב — בדיוק כמו "💥 שבר" ביום העבודה
check('P1 collected: only the break record, stage untouched',
  B.lgBoardBrokenPatch(coll, 0, 99), { 'brokenChisum/0': { at: 99, track: 'chisum', manual: true, redoAt: 99 } });
check('P2 in chisum: arrived mark removed + closed from the report',
  B.lgBoardBrokenPatch(inCh, 1, 99), { 'brokenChisum/1': { at: 99, track: 'chisum', manual: true, redoAt: 99 }, 'chisumArrivedIdxs/1': null, 'chisumClosedIdxs/1': true });

//  החלון
const h = B.lgBoardBrokenDialogHtml(coll, 0);
check('D1 names client, sketch, order, item no., size, glass, shape',
  ['א.מ.מראות', '3565', 'L1421', 'פריט 1', '848×2000', '8 שקוף מחוסם', '275179'].every(s => h.includes(s)), true);
check('D2 says what will happen', ['תירשם כשבורה', 'תחנת הבדיקה', '✓ נבדק', 'ידנית באופטי־ווי', 'שלב ההזמנה לא משתנה', 'ללקוח לא יוצאת', '✓ חזר'].every(s => h.includes(s)), true);
check('D3 buttons', ['ביטול', '💥 כן, שבר'].every(s => h.includes(s)), true);
check('D4 chisum order gets the waiting line', B.lgBoardBrokenDialogHtml(inCh, 0).includes('ההזמנה תחכה לזכוכית'), true);
check('D5 escapes html', B.lgBoardBrokenDialogHtml({ orderClient: '<b>', items: [{ w: 1, h: 1 }] }, 0).includes('<b>'), false);

//  חיבור ללוח
check('A1 admin loads board-broken.js', /<script src="board-broken\.js[^"]*"><\/script>/.test(ADMIN), true);
check('A2 item row has the 💥 button', /modBrokenAsk\(\$\{idx\}\)/.test(ADMIN) && /💥 כבר בשבר/.test(ADMIN), true);
check('A3 save goes through updateOrder with the patch', /updateOrder\(String\(o\.id\), lgBoardBrokenPatch\(/.test(ADMIN), true);
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
