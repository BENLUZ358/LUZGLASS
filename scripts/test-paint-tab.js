#!/usr/bin/env node
/** טאב צבע ביום העבודה (בן, 2/12): חזר מחיסום → נשלח לצבע → חזר מצבע → מוכן/הובלה.
 *  Run: node scripts/test-paint-tab.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const WD = fs.readFileSync(path.join(__dirname, '..', 'workday.html'), 'utf8');
const DB = fs.readFileSync(path.join(__dirname, '..', 'firebase-db.js'), 'utf8');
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
const log = { writes: [], stage: [], locked: [], wa: [], toasts: [] };
const ctx = vm.createContext({
  console, Date, setTimeout: f => f(),
  document: { getElementById: id => (els[id] = els[id] || { innerHTML: '', textContent: '', querySelectorAll: () => [] }) },
  lgEsc: s => String(s == null ? '' : s), lgDimsText: (w, h) => w + '×' + h, lgHasSketch: () => false,
  lgAvIsAvivi: () => false, _isDeliveryClient: () => false,
  updateOrder: async (id, p) => { log.writes.push([id, p]); },
  updateStage: async (id, st) => { log.stage.push([id, st]); },
  lgLockAndAdvance: async (id, o, g, c, st) => { log.locked.push([id, st]); return {}; },
  _lgWarnUnpriced: () => {}, _waSendReadyGrouped: (ids, opt) => log.wa.push([ids, opt || null]),
  showToast: t => log.toasts.push(t), renderAll: () => {}, showClientDeliveryPrompt: () => {},
  _wdGlobalPrices: {}, _wdClientPrices: {}, lgSkuCatalogMap: {},
});
vm.runInContext([
  pick(DB, /\/\/ ── PAINT-CNC START[\s\S]*?\/\/ ── PAINT-CNC END/), pick(DB, /const LG_STAGE_TO_STATUS = \{[\s\S]*?\n\};/),
  bodyOf(DB, 'lgStageToStatus'), bodyOf(DB, '_lgItemHasGraphic'), bodyOf(DB, '_lgItemHasChalavi'), bodyOf(DB, '_lgItemHasSurfaceWork'),
  bodyOf(DB, 'lgGlassLabelOf'), pick(DB, /const LG_DELIVERY_ACCOUNTS = .*;/), bodyOf(DB, 'lgNextStage'),
  pick(WD, /const LG_STAGE_VIEW = \{[\s\S]*?\n\};/), bodyOf(WD, '_stageTabHTML'), bodyOf(WD, '_renderStageTab'),
  bodyOf(WD, '_daysSince'), bodyOf(WD, '_paintDaysLabel'), bodyOf(WD, '_paintActHTML'), bodyOf(WD, 'markPaintSent'),
  bodyOf(WD, 'completePaint'), bodyOf(WD, '_advanceFromStage'), (WD.match(/const _wdBusy = new Set\(\);/) || [''])[0],
].join('\n') + '\nthis.T = { _renderStageTab, markPaintSent, completePaint };', ctx);

(async () => {
  const day = 86400000;
  ctx.allOrders = [
    { id: 'a', stage: 'paint', orderClient: 'כהן', orderNum: 'L1', items: [{ sku: '6CC', name: '6 צבע לבן', w: 500, h: 600, quantity: 2 }, { name: '8 שקוף', w: 1, h: 2 }] },
    { id: 'b', stage: 'paint', orderClient: 'לוי', orderNum: 'L2', paintSentAt: Date.now() - 3 * day, items: [{ sku: '6CC', w: 300, h: 400 }] },
    { id: 'c', stage: 'graphic', orderClient: 'x', items: [] },
  ];
  vm.runInContext('allOrders = this.allOrders', ctx);
  ctx.T._renderStageTab('paint');
  const h = els.paintOrders.innerHTML;
  check('paint tab shows the paint orders', /כהן/.test(h) && /לוי/.test(h), true);
  check('graphic order not in paint tab', /stv-client">x</.test(h), false);
  check('only paint glass listed (no 8 שקוף)', /8 שקוף/.test(h), false);
  check('paint cards are open — the buttons are not hidden under פירוט', /<details class="stv-det" open>/.test(h), true);
  check('not sent yet → "נשלח לצבע" button', /markPaintSent\('a'\)/.test(h), true);
  check('sent 3 days ago → "בחוץ 3 ימים" + "חזר מצבע"', /בחוץ 3 ימים/.test(h) && /completePaint\('b'\)/.test(h), true);

  await ctx.T.markPaintSent('a');
  check('נשלח לצבע writes paintSentAt', typeof (log.writes.find(w => w[0] === 'a') || [])[1].paintSentAt, 'number');

  await ctx.T.completePaint('b');
  check('חזר מצבע writes paintBackAt', typeof (log.writes.find(w => w[0] === 'b') || [])[1].paintBackAt, 'number');
  check('חזר מצבע → done with price lock', log.locked, [['b', 'done']]);
  check('חזר מצבע → ready message', log.wa, [[['b'], null]]);

  ctx.allOrders.push({ id: 'd', stage: 'paint', orderClient: 'ג', items: [{ sku: '6CC' }, { graphic: true }] });
  await ctx.T.completePaint('d');
  check('paint + graphic → graphic, no message', [log.stage.pop(), log.wa.length], [['d', 'graphic'], 1]);

  ctx.allOrders.push({ id: 'e', stage: 'paint', orderClient: 'אגן', customerId: '3150', items: [{ sku: '6CC' }] });
  await ctx.T.completePaint('e');
  check('delivery client → delivery, ready only to fixed number', [log.locked.pop(), log.wa.pop()], [['e', 'delivery'], [['e'], { onlyReadyTo: true }]]);

  log.locked = []; log.wa = [];
  ctx.allOrders.push({ id: 'f', stage: 'paint', orderClient: 'ש', items: [{ sku: '6CC' }] });
  await Promise.all([ctx.T.completePaint('f'), ctx.T.completePaint('f')]);
  check('double tap on חזר מצבע → one message', [log.locked.length, log.wa.length], [1, 1]);

  if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
  console.log('\nall passed');
})();
