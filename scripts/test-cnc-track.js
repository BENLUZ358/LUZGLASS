#!/usr/bin/env node
/** CNC ביום העבודה (בן, 2/12): נוסע בדוח החיסום, אבל מסלול משלו בתוך טאב הטריפלקס —
 *  בחוץ N ימים, "✓ חזר", ולעולם לא שבר אוטומטי ב"סיום בדיקה".
 *  Run: node scripts/test-cnc-track.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const WD = fs.readFileSync(path.join(__dirname, '..', 'workday.html'), 'utf8');
const DB = fs.readFileSync(path.join(__dirname, '..', 'firebase-db.js'), 'utf8');
const CS = fs.readFileSync(path.join(__dirname, '..', 'check-station.html'), 'utf8');
let failed = 0;
const check = (n, a, e) => JSON.stringify(a) === JSON.stringify(e) ? console.log('ok    ' + n)
  : (failed++, console.error(`FAIL  ${n}\n        expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`));
const bodyOf = (src, name) => {
  const i = src.search(new RegExp('(async )?function ' + name + '[(]'));
  if (i < 0) { console.error('FAIL  missing ' + name); process.exit(1); }
  let d = 0, j = src.indexOf('{', src.indexOf(')', i));
  for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && !--d) break; }
  return src.slice(i, j + 1);
};
const pick = (src, re) => { const m = src.match(re); if (!m) { console.error('FAIL  missing ' + re); process.exit(1); } return m[0]; };

const els = {};
const log = { writes: [], locked: [], wa: [], toasts: [] };
const ctx = vm.createContext({
  console, Date,
  document: { getElementById: id => (els[id] = els[id] || { innerHTML: '', textContent: '' }) },
  lgEsc: s => String(s == null ? '' : s), lgJsStr: s => String(s), lgDimsText: (w, h) => w + '×' + h,
  _isDeliveryClient: () => false, lgPartialInvoiceOrder: () => false, lgBrokenOpen: () => [],
  _waitsForPolish: () => false,
  updateOrder: async (id, p) => { log.writes.push([id, p]); },
  lgLockAndAdvance: async (id, o, g, c, st) => { log.locked.push([id, st]); return {}; },
  _lgWarnUnpriced: () => {}, _waSendReadyGrouped: (ids, opt) => log.wa.push([ids, opt || null]),
  showToast: t => log.toasts.push(t), renderAll: () => {}, renderChisumTab: () => {},
  _wdGlobalPrices: {}, _wdClientPrices: {}, workDay: { inChisum: ['m'] },
});
vm.runInContext([
  pick(DB, /\/\/ ── PAINT-CNC START[\s\S]*?\/\/ ── PAINT-CNC END/), pick(DB, /const LG_STAGE_TO_STATUS = \{[\s\S]*?\n\};/),
  bodyOf(DB, 'lgStageToStatus'), bodyOf(DB, '_lgItemHasGraphic'), bodyOf(DB, '_lgItemHasChalavi'), bodyOf(DB, '_lgItemHasSurfaceWork'),
  bodyOf(DB, '_lgItemIsTriplex'), bodyOf(DB, '_lgItemIsLaminatedTriplex'), bodyOf(DB, '_lgItemIsMirror'), bodyOf(DB, 'lgSplitFactoryItems'),
  bodyOf(DB, 'lgArrivedIdxs'), bodyOf(DB, 'lgBrokenHolds'), bodyOf(DB, 'lgFinishPlan'),
  pick(DB, /const LG_DELIVERY_ACCOUNTS = .*;/), bodyOf(DB, 'lgNextStage'),
  pick(WD, /const LG_TRACK = \{[\s\S]*?\n\};/), 'const _tr = t => LG_TRACK[t] || LG_TRACK.chisum;',
  bodyOf(WD, '_chisumIdxsOf'), bodyOf(WD, '_markedIdxSet'), bodyOf(WD, '_closedIdxSet'), bodyOf(WD, '_pendingIdxsOf'),
  bodyOf(WD, '_factoryDoneState'), bodyOf(WD, '_finishPlanOf'), bodyOf(WD, '_brokenHoldsOf'), bodyOf(WD, 'wdInChisumTab'),
  bodyOf(WD, '_daysSince'), bodyOf(WD, '_paintDaysLabel'), bodyOf(WD, '_cncOpenOrders'), bodyOf(WD, '_cncSectionHTML'),
  bodyOf(WD, 'cncMarkBack'), (WD.includes('async function _cncMarkBack(') ? bodyOf(WD, '_cncMarkBack') : ''), bodyOf(WD, '_cncAdvance'),
  (WD.match(/const _wdBusy = new Set\(\);/) || [''])[0], 'var setTimeout = f => 0;',
].join('\n') + '\nthis.T = { LG_TRACK, _factoryDoneState, _finishPlanOf, wdInChisumTab, _cncSectionHTML, cncMarkBack };', ctx);
const T = ctx.T;
const day = 86400000;

(async () => {
  const mixed = { id: 'm', stage: 'chisum', chisumReportId: 'r1', chisumArrived: true, orderClient: 'כהן', sketchName: 'מקלחת',
    cncSentAt: Date.now() - 4 * day,
    items: [{ sku: '8SCNC', name: '8 שקוף CNC', w: 700, h: 2000 }, { chisum: true, name: '8 שקוף מחוסם', w: 500, h: 600 }] };
  const only = { id: 'o', stage: 'chisum', chisumReportId: 'r1', orderClient: 'לוי', orderNum: 'L9', cncSentAt: Date.now(),
    items: [{ sku: '8CCNC', w: 300, h: 300, quantity: 2 }] };
  ctx.allOrders = [mixed, only];
  vm.runInContext('allOrders = this.allOrders', ctx);

  check('chisum track skips the CNC glass', T.LG_TRACK.chisum.idxsOf(mixed), [1]);
  check('cnc track has the CNC glass', T.LG_TRACK.cnc.idxsOf(mixed), [0]);
  check('CNC-only order is NOT in the chisum tab', T.wdInChisumTab(only), false);
  check('mixed order is in the chisum tab', T.wdInChisumTab(mixed), true);

  const h = T._cncSectionHTML();
  check('CNC section lists both CNC glasses', (h.match(/class="cnc-row"/g) || []).length, 2);
  check('CNC section shows client + sketch name + size', /כהן · מקלחת/.test(h) && /700×2000/.test(h), true);
  check('CNC section shows days out', /בחוץ 4 ימים/.test(h), true);
  check('quantity shown', /300×300 ×2/.test(h), true);

  // "סיום בדיקה" בחיסום: הזכוכית הרגילה סומנה, ה-CNC עוד בחוץ
  mixed.chisumArrivedIdxs = { 1: true };
  const st = T._factoryDoneState(mixed);
  check('not done while CNC is out', st.done, false);
  const plan = T._finishPlanOf(mixed, st);
  check('finish plan waits for CNC', plan.action, 'cnc');
  check('finish plan does NOT break the CNC glass', plan.newBroken, []);
  // אחרי הסיום: החיסום הרגיל נסגר
  mixed.chisumClosedIdxs = { 1: true };

  await T.cncMarkBack('m', 0);
  check('✓ חזר writes cncArrivedIdxs', log.writes[0], ['m', { cncArrivedIdxs: { 0: true } }]);
  check('last CNC back → order advances to done', log.locked, [['m', 'done']]);
  check('ready message sent', log.wa, [[['m'], null]]);
  check('removed from inChisum', ctx.workDay.inChisum, []);

  // CNC חזר לפני שדוח החיסום של אותה הזמנה התקבל — לא מתקדמת עדיין
  log.locked = []; log.wa = [];
  const early = { id: 'e', stage: 'chisum', chisumReportId: 'r2', chisumArrived: false, items: [{ sku: '8SCNC' }, { chisum: true }] };
  ctx.allOrders.push(early);
  await T.cncMarkBack('e', 0);
  check('chisum part not back yet → no advance', log.locked, []);

  // לחיצה כפולה מהירה — מקדם ושולח "מוכן" פעם אחת בלבד
  log.locked = []; log.wa = [];
  const dbl = { id: 'd', stage: 'chisum', chisumReportId: 'r3', items: [{ sku: '8SCNC' }] };
  ctx.allOrders.push(dbl);
  await Promise.all([T.cncMarkBack('d', 0), T.cncMarkBack('d', 0)]);
  check('double tap → one advance, one message', [log.locked.length, log.wa.length], [1, 1]);
  check('finish dialog lists orders waiting for CNC', /plan\.action === 'cnc'\)\s*waitingCnc\.push\(o\)/.test(WD) && /ממתינות ל-CNC/.test(WD), true);
  check('check station stamps cncSentAt', /if\(split\.cnc && split\.cnc\.length\) patch\.cncSentAt = Date\.now\(\);/.test(CS), true);

  if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
  console.log('\nall passed');
})();
