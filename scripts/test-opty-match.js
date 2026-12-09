#!/usr/bin/env node
/**
 * opty-match.js — חיבור מספר צורה מאופטי-ווי לפריט אצלנו (בן, 16/11).
 * Run: node scripts/test-opty-match.js
 */
const M = require('../opty-match.js');
const SH = require('../opty-shape.js');
let failed = 0;
const check = (name, a, e) => JSON.stringify(a) === JSON.stringify(e) ? console.log('ok    ' + name)
  : (failed++, console.error(`FAIL  ${name}\n        expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`));
const P = (shape, client, name, w, h, qty = 1) => ({ shape, client, name, w, h, qty, job: 'M00291' });
const auto = r => r.auto.map(a => [a.shape, a.orderId, a.idx]);

const bath = { id: 'o1', orderClient: 'המקום לאמבט', sketchName: 'איציק', items: [{ w: 502, h: 1902 }, { w: 499, h: 1887 }, { w: 499, h: 1887 }] };
check('sure match → automatic (pair BathPlace ↔ המקום לאמבט)', auto(M.lgOptyMatch([P('274328', 'BathPlace', 'איציק', 502, 1902)], [bath])), [['274328', 'o1', 0]]);
check('rotated size and 222.1 vs 222', auto(M.lgOptyMatch([P('9', 'BathPlace', 'איציק', 1902, 502.1)], [bath])), [['9', 'o1', 0]]);
check('quantity 2 → both identical rows', auto(M.lgOptyMatch([P('274329', 'BathPlace', 'איציק', 499, 1887, 2)], [bath])), [['274329', 'o1', 1], ['274329', 'o1', 2]]);
check('two shapes, two identical rows → one each, never the same row twice',
  auto(M.lgOptyMatch([P('A', 'BathPlace', 'איציק', 499, 1887), P('B', 'BathPlace', 'איציק', 499, 1887)], [bath])), [['A', 'o1', 1], ['B', 'o1', 2]]);
{
  const r = M.lgOptyMatch([P('A', 'BathPlace', 'איציק', 499, 1887)], [bath]);
  check('one shape, two identical rows → for review with both rows', [r.auto.length, r.review.length, r.review[0].cands.length], [0, 1, 2]);
}
{
  const r = M.lgOptyMatch([P('A', 'BathPlace', '', 502, 1902)], [bath]);
  check('empty sketch name in OptyWay → always review', [r.auto.length, r.review.length], [0, 1]);
}
{
  const done = { ...bath, items: [{ w: 502, h: 1902, optyShape: '274328' }] };
  const r = M.lgOptyMatch([P('274328', 'BathPlace', 'איציק', 502, 1902)], [done]);
  check('shape already on an item → "already", nothing written', [r.auto.length, r.already.length], [0, 1]);
  const r2 = M.lgOptyMatch([P('999', 'BathPlace', 'איציק', 502, 1902)], [done]);
  check('item that already has another shape is never overwritten', [r2.auto.length, r2.notFound.length], [0, 1]);
}
check('client cut at 12 letters matches a pair whose OptyWay name starts with it',
  auto(M.lgOptyMatch([P('5', 'אומנות הזכוכ', '513', 500, 600)], [{ id: 'o2', orderClient: 'אומנות הזכוכית', sketchName: '513', items: [{ w: 500, h: 600 }] }],
    [{ ours: 'אומנות הזכוכית', opty: 'אומנות הזכוכית' }])), [['5', 'o2', 0]]);
{
  const r = M.lgOptyMatch([P('5', 'ד"ר', '56891', 500, 600)], [{ id: 'o5', orderClient: 'ד"ר', sketchName: '56891', items: [{ w: 500, h: 600 }] }]);
  check('same name, not in the pairs, sketch name + size match → linked (Ben 9/12: AV, ערן נאור)', [r.auto.length, r.notFound.length], [1, 0]);
}
check('AV ↔ A.V גלאס מקלחונים (not in pairs), ירנה ↔ ירנה 1, +2mm',
  auto(M.lgOptyMatch([P('276888', 'AV', 'ירנה', 627, 1837)], [{ id: 'av', orderClient: 'A.V גלאס מקלחונים', sketchName: 'ירנה 1', items: [{ w: 800, h: 1850 }, { w: 625, h: 1835 }] }])), [['276888', 'av', 1]]);
check('ערן נאור (not in pairs) מירי ↔ מירי כהן',
  auto(M.lgOptyMatch([P('276897', 'ערן נאור', 'מירי', 462, 1902)], [{ id: 'en', orderClient: 'ערן נאור', sketchName: 'מירי כהן', items: [{ w: 460, h: 1900 }] }])), [['276897', 'en', 0]]);
{
  const r = M.lgOptyMatch([P('11', 'ערן נאור', 'אחר', 462, 1902)], [{ id: 'en', orderClient: 'ערן נאור', sketchName: 'מירי כהן', items: [{ w: 460, h: 1900 }] }]);
  check('same name not in pairs, sketch name differs → not found (no size-only guess)', [r.auto.length, r.review.length, r.notFound.length], [0, 0, 1]);
}
{
  const r = M.lgOptyMatch([P('12', 'דר', 'x', 300, 300)], [{ id: 'd', orderClient: 'דרור כהן', sketchName: 'y', items: [{ w: 300, h: 300 }] }]);
  check('OptyWay name is only the start of another client, sketch differs → not found', [r.auto.length, r.review.length], [0, 0]);
}
check('our full card name starts with the pair (פלג מקלחונים בע"מ, טום גלאס 25701384)',
  auto(M.lgOptyMatch([P('10', 'טום גלס', 'נדב', 92, 1502)], [{ id: 'o7', orderClient: 'טום גלאס  25701384', sketchName: 'נדב', items: [{ w: 92, h: 1502 }] }])), [['10', 'o7', 0]]);
check('פלג ↔ פלג מקלחונים',
  auto(M.lgOptyMatch([P('9', 'פלג', 'אילן', 600, 1900)], [{ id: 'o6', orderClient: 'פלג מקלחונים בע"מ', sketchName: 'אילן', items: [{ w: 600, h: 1900 }] }])), [['9', 'o6', 0]]);
check('Avivi: OptyWay keeps the last digits of the PO number',
  auto(M.lgOptyMatch([P('6', 'אביבי', '16095', 400, 800)], [{ id: 'o3', orderClient: 'יצחק אביבי', sketchName: 'PO4372716095', items: [{ w: 400, h: 800 }] }], [{ ours: 'יצחק אביבי', opty: 'אביבי' }])), [['6', 'o3', 0]]);
check('dots and spaces ignored (א.מ מראות = א.מ.מראות)',
  auto(M.lgOptyMatch([P('7', 'מאור', 'דני', 300, 300)], [{ id: 'o4', orderClient: 'א.מ מראות', sketchName: 'דני ', items: [{ w: 300, h: 300 }] }])), [['7', 'o4', 0]]);
{
  const r = M.lgOptyMatch([P('8', 'לקוח זר', 'x', 300, 300)], [bath]);
  check('unknown client → not found', [r.auto.length, r.review.length, r.notFound.length], [0, 0, 1]);
}
{
  const two = [{ id: 'a', orderClient: 'המקום לאמבט', sketchName: 'איציק', items: [{ w: 502, h: 1902 }] },
               { id: 'b', orderClient: 'המקום לאמבט', sketchName: 'איציק', items: [{ w: 502, h: 1902 }] }];
  const r = M.lgOptyMatch([P('1', 'BathPlace', 'איציק', 502, 1902)], two);
  check('same name in two different orders → review', [r.auto.length, r.review.length], [0, 1]);
}
check('pieces: only rows with a shape, from the date on',
  M.lgOptyPieces([{ SAGOMA: '1', DATACONS: '2026-11-15', QTAPZ: 2 }, { SAGOMA: '', DATACONS: '2026-11-15' }, { SAGOMA: '3', DATACONS: '2026-11-10' }], '2026-11-13').map(p => [p.shape, p.qty]), [['1', 2]]);
check('real data 16/11: OptyWay adds 2 mm and our sketch name is longer (מאיה ↔ מאיה פיין)',
  auto(M.lgOptyMatch([P('274253', 'א.א.פנדה', 'מאיה', 332, 1887), P('274251', 'א.א.פנדה', 'מאיה', 302, 1902)],
    [{ id: 'L1234', orderClient: 'נאור חזקיה', sketchName: 'מאיה פיין', items: [{ w: 300, h: 1900 }, { w: 330, h: 1885 }] }])), [['274253', 'L1234', 1], ['274251', 'L1234', 0]]);
check('זבולון 2 ↔ זבולון 1/2/3 (size picks the item)',
  auto(M.lgOptyMatch([P('274264', 'א.א.פנדה', 'זבולון 2', 412, 1887)],
    [{ id: 'L1232', orderClient: 'נאור חזקיה', sketchName: 'זבולון 1/2/3', items: [{ w: 680, h: 1885 }, { w: 410, h: 1885 }] }])), [['274264', 'L1232', 1]]);
{
  const r = M.lgOptyMatch([P('274282', 'פלג', 'ערן', 739.1, 2122)], [{ id: 'L1245', orderClient: 'פלג מקלחונים בע"מ', sketchName: 'ערן טבריה', items: [{ w: 717, h: 2120 }, { w: 1025, h: 2120 }] }]);
  check('name matches but size far off (drafter changed it) → review with all items of that order', [r.auto.length, r.review.length, r.review[0] && r.review[0].cands.length], [0, 1, 2]);
}
check('a short number is not a name prefix (2741 never matches 27410)',
  M.lgOptyMatch([P('1', 'מאור', '274', 500, 2000)], [{ id: 'x', orderClient: 'א.מ.מראות', sketchName: '2741', items: [{ w: 500, h: 2000 }] }]).auto.length, 0);
check('אריאל 2 never goes to אריאל 1 automatically',
  M.lgOptyMatch([P('274133', 'BathPlace', 'אריאל 2', 402, 1902)], [{ id: 'L1250', orderClient: 'המקום לאמבט', sketchName: 'אריאל 1', items: [{ w: 400, h: 1900 }] }]).auto.length, 0);
check('חווה 2 ↔ חווה סוגרים1/2',
  auto(M.lgOptyMatch([P('274417', 'א.א.פנדה', 'חווה 2', 492, 1902)], [{ id: 'L1273', orderClient: 'נאור חזקיה', sketchName: 'חווה סוגרים1/2', items: [{ w: 490, h: 1900 }] }])), [['274417', 'L1273', 0]]);
//  צורות שלא חוברו אבל ידוע לאיזו הזמנה הן שייכות → נשמרות על ההזמנה, לחיבור בחיסום (בן, 16/11)
{
  const two = [{ id: 'L1232', orderClient: 'נאור חזקיה', sketchName: 'זבולון 1/2/3', items: [{ w: 680, h: 1885 }, { w: 680, h: 1885 }, { w: 675, h: 1885 }] }];
  const r = M.lgOptyMatch([P('274256', 'א.א.פנדה', 'זבולון 1', 682, 1887)], two);
  const pend = M.lgOptyPendingByOrder(r.review);
  check('one OptyWay piece, two same-size items in one order → kept on that order',
    [Object.keys(pend), pend.L1232 && pend.L1232['274256'] && [pend.L1232['274256'].w, pend.L1232['274256'].h, pend.L1232['274256'].job]], [['L1232'], [682, 1887, 'M00291']]);
  const r2 = M.lgOptyMatch([P('274300', 'א.א.פנדה', '', 500, 2000)], [{ id: 'A', orderClient: 'נאור חזקיה', sketchName: 'x', items: [{ w: 500, h: 2000 }] }, { id: 'B', orderClient: 'נאור חזקיה', sketchName: 'y', items: [{ w: 500, h: 2000 }] }]);
  check('candidates in two different orders → not kept (unknown order)', M.lgOptyPendingByOrder(r2.review), {});
  check('nothing to review → empty', M.lgOptyPendingByOrder([]), {});
  const r3 = M.lgOptyMatch([P('274147', 'אור המראות', '1126', 690, 2014)], [{ id: 'L1255', orderClient: 'אור המראות', sketchName: '1106', items: [{ w: 688, h: 2012 }, { w: 688, h: 2012 }] }]);
  check('only size matches (1126 ≠ 1106) → stays for review, not kept on that order', [r3.review.length, M.lgOptyPendingByOrder(r3.review)], [1, {}]);
}
check('our order number written in OptyWay (L1281) = name match',
  auto(M.lgOptyMatch([P('274390', 'מאור', 'L1281', 1154, 744)], [{ id: 'o81', orderNum: 'L1281', orderClient: 'א.מ.מראות', sketchName: 'מראה1', items: [{ w: 1152, h: 742 }] }])), [['274390', 'o81', 0]]);
{
}

//  שיפוע (בן, 16/11) — שרטוטים אמיתיים מ-16/11
{
  const g579 = { w: 624, h: 2002, c: [[[0, 604, 0, 601, 2002]], [[0, 602.72, 191, 576.72, 190.96], [1, 576.7, 200.96, 10, 4.7139, 1.5723], [0, 576.69, 210.96, 602.68, 211]]] };
  const g582 = { w: 402, h: 1912.01, c: [[[1, 61, 968.01, 6, -4.783, 1.5002]], [[0, 0, 24.02, 402, 20]], [[1, 374, 1731.01, 9, -4.9332, 1.35]]] };
  const g584 = { w: 376, h: 1872, c: [[[1, 27, 181, 9, -4.9098, 1.3734]], [[1, 315, 936, 6, -5.0428, 1.2404]]] };
  const g415 = { w: 440, h: 1902, c: [[[0, 412, 0, 420, 1902]]] };
  check('slope cut down the full height → width after the cut (624 → 604)', SH.lgOptyCutSize(g579), { w: 604, h: 2002 });
  check('slope cut across the full width at the top → height after the cut (1912 → 1892)', SH.lgOptyCutSize(g582), { w: 402, h: 1892 });
  check('wider side of a slanted line wins (412→420 ⇒ 420)', SH.lgOptyCutSize(g415), { w: 420, h: 1902 });
  check('holes only → no cut', SH.lgOptyCutSize(g584), null);
  check('no drawing → no cut', [SH.lgOptyCutSize(null), SH.lgOptyCutSize({ w: 1, h: 1 })], [null, null]);
  const o = { id: 'L1290', orderNum: 'L1290', orderClient: 'א.מ.מראות', sketchName: '3543', items: [{ w: 602, h: 2000 }, { w: 688, h: 2250 }] };
  const p = P('274579', 'מאור', '3543', 624.1, 2002);
  check('without the cut size → not automatic (624 vs 602)', M.lgOptyMatch([p], [o]).auto.length, 0);
  check('with the cut size → automatic to the 602 glass', auto(M.lgOptyMatch([{ ...p, cw: 604, ch: 2002 }], [o])), [['274579', 'L1290', 0]]);
  const two = { ...o, items: [{ w: 602, h: 2000 }, { w: 602, h: 2000 }] };
  const pend = M.lgOptyPendingByOrder(M.lgOptyMatch([{ ...p, cw: 604, ch: 2002 }], [two]).review);
  check('waiting for chisum keeps the size after the cut (✓ there matches our glass)', [pend.L1290['274579'].w, pend.L1290['274579'].h], [604, 2002]);
}

//  ─── זכוכית בלי מספר צורה (בן, 18/11: אביבי — 17846 באופטי-ווי, 882×248, אין שייפ) ───
{
  const rows = [{ SAGOMA: '', POSPZ: 3, CODCOM: 'M00341', CLIENTE: 'אביבי', ORDINE: '17846', DIMXPZ: 248, DIMYPZ: 882, QTAPZ: 1, DATACONS: '2026-11-18' },
                { SAGOMA: '', POSPZ: 0, CODCOM: 'M00341', DATACONS: '2026-11-18' }, { SAGOMA: '', POSPZ: 4, CODCOM: '', DATACONS: '2026-11-18' }];
  const ps = M.lgOptyPieces(rows, '2026-11-16');
  check('pieces: no shape but has job+position → kept with pos', ps.map(p => [p.shape, p.pos, p.job]), [['', 3, 'M00341']]);
  const av = { id: 'L1309', orderNum: 'L1309', orderClient: "יצחק אביבי מטבחים יצור בע''מ", sketchName: 'PO26H017846', items: [{ w: 882, h: 248 }] };
  const r = M.lgOptyMatch(ps, [av]);
  check('no shape, Avivi PO end + size → automatic with pos', r.auto.map(a => [a.shape, a.pos, a.job, a.orderId, a.idx]), [['', 3, 'M00341', 'L1309', 0]]);
  check('no shape, not sure → not in review / not found (lists stay as before)', [M.lgOptyMatch(ps, [{ ...av, sketchName: 'PO26H099999' }]).review.length,
    M.lgOptyMatch(ps, [{ ...av, sketchName: 'PO26H099999' }]).notFound.length], [0, 0]);
  check('no shape, already linked (same job+pos) → already', M.lgOptyMatch(ps, [{ ...av, items: [{ w: 882, h: 248, optyJob: 'M00341', optyPos: 3 }] }]).already.length, 1);
  check('a glass linked by position is not offered again to a shape',
    M.lgOptyMatch([P('77', 'אביבי', '17846', 248, 882)], [{ ...av, items: [{ w: 882, h: 248, optyJob: 'M00341', optyPos: 3 }] }]).auto.length, 0);
  const two = { ...av, items: [{ w: 882, h: 248 }, { w: 882, h: 248 }] };
  const r2 = M.lgOptyMatch([ps[0], { ...ps[0], pos: 5 }], [two]);
  check('two shapeless pieces, two same glasses → one each', r2.auto.map(a => [a.pos, a.idx]), [[3, 0], [5, 1]]);
}
if (failed) { console.error(`\n${failed} failed`); process.exit(1); } else console.log('\nall passed');
