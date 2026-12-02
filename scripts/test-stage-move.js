//  העברת שלבים בלוח (בן, 2/12): node scripts/test-stage-move.js
const S = require('../stage-move.js');
let fail = 0; const check = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fail++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + (ok ? '' : '\n   got ' + JSON.stringify(a) + '\n   exp ' + JSON.stringify(b))); };

//  המקרה האמיתי של 2/12: L1487-1 יניב — פפיטה מלוטש, באופטי-ווי חיסום בדוח 5909, קפץ להובלות
const yaniv = { id: 'em_1', orderNum: 'L1487-1', stage: 'delivery', deliveryAt: 5, pricesLockedAt: 5, lockedItems: [{ sku: '6PM' }], totalFinal: 25,
  items: [{ sku: '6PM', name: "6 מ''מ פפיטה מלוטש", chisum: false, litush: true, w: 157, h: 1000, optyJob: 'M00522', optyPos: 1 }] };
const oz = { id: 'wa_1', stage: 'workday', items: [{ sku: '8CM', name: "8 מ''מ קליר מלוטש", chisum: false, w: 435, h: 1430, optyJob: 'M00519', optyPos: 18 }] };
const batches = { 5909: { no: 5909, rows: [
  { key: 'M00522_1', job: 'M00522', w: 1000, h: 157, chisum: true },
  { key: 'M00519_18', job: 'M00519', w: 435, h: 1430, chisum: true },
  { key: 'M00519_5', job: 'M00519', w: 600, h: 600, chisum: false } ] } };
const cat = { '6PMH': { code: '6PMH', name: "6 מ''מ פפיטה מחוסם" }, '8CMH': { code: '8CMH' } };

check('M1 yaniv: pepitte polished but in chisum report 5909', S.lgChisumMismatch(yaniv, batches), [{ idx: 0, no: '5909' }]);
check('M2 oz too', S.lgChisumMismatch(oz, batches), [{ idx: 0, no: '5909' }]);
check('M3 item already chisum → nothing', S.lgChisumMismatch({ items: [Object.assign({}, oz.items[0], { chisum: true })] }, batches), []);
check('M4 no position → same job + same size (turned) matches', S.lgChisumMismatch({ items: [{ chisum: false, w: 1000, h: 157, optyJob: 'M00522' }] }, batches), [{ idx: 0, no: '5909' }]);
check('M5 row in report without chisum → no warning', S.lgChisumMismatch({ items: [{ chisum: false, w: 600, h: 600, optyJob: 'M00519', optyPos: 5 }] }, batches), []);
check('M6 not in OptyWay → nothing', S.lgChisumMismatch({ items: [{ chisum: false, w: 1, h: 1 }] }, batches), []);
const wt = S.lgChisumWarnText(yaniv, S.lgChisumMismatch(yaniv, batches));
check('W1 warning names size and report', /157×1000/.test(wt) && /5909/.test(wt) && /לתחנת הבדיקה/.test(wt), true);
check('W2 no mismatch → no text', S.lgChisumWarnText(oz, []), '');

check('P1 polished → sku with H when in catalog', S.lgToChisumPlan(yaniv, cat), [{ idx: 0, from: '6PM', to: '6PMH', name: "6 מ''מ פפיטה מחוסם" }]);
check('P2 sku not in catalog → only chisum flag, name still says מחוסם', S.lgToChisumPlan(oz, {}), [{ idx: 0, from: '8CM', to: '', name: "8 מ''מ קליר מחוסם" }]);
check('P3 triplex / already chisum skipped', S.lgToChisumPlan({ items: [{ sku: 'X', triplex: true }, { sku: '8CMH', chisum: true }] }, cat), []);

const r = S.lgToStationPatch(yaniv, S.lgToChisumPlan(yaniv, cat), 99);
check('T1 back to workday, waiting for chisum', [r.patch.stage, r.patch.status, r.patch.inspectionStatus, r.patch.temperingStatus], ['workday', 'ירד לביצוע', 'pending', 'waiting']);
check('T2 item becomes מחוסם', [r.patch['items/0/sku'], r.patch['items/0/chisum'], r.patch['items/0/litush'], r.patch['items/0/name']], ['6PMH', true, false, "6 מ''מ פפיטה מחוסם"]);
check('T3 price lock + delivery day cleared', [r.patch.lockedItems, r.patch.pricesLockedAt, r.patch.totalFinal, r.patch.deliveryAt, r.skuChanged], [null, null, null, null, true]);
const r2 = S.lgToStationPatch(yaniv, S.lgToChisumPlan(yaniv, cat), 99, true);
check('T4 invoiced → lock kept', 'lockedItems' in r2.patch, false);
const r3 = S.lgToStationPatch(oz, [], 99);
check('T5 already chisum, workday → no lock fields, no sku', ['lockedItems' in r3.patch, r3.skuChanged], [false, false]);

check('S1 strip: chash = שרטט, delivery = הובלה', [S.lgStageStripIndex('chash'), S.LG_STAGE_STRIP[S.lgStageStripIndex('delivery')].he], [1, 'הובלה']);
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
