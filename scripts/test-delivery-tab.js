#!/usr/bin/env node
/** טאב הובלות קריא (בן, 2/12): כמות אמיתית, פירוט לפי סוג זכוכית, שם הזמנה גדול, סקיצה בלחיצה.
 *  Run: node scripts/test-delivery-tab.js */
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
const ctx = vm.createContext({
  console,
  document: { getElementById: id => (els[id] = els[id] || { innerHTML: '', querySelectorAll: () => [] }) },
  lgEsc: s => String(s == null ? '' : s), lgJsStr: s => String(s), lgDimsText: (w, h) => w + '×' + h,
  lgHasSketch: o => !!o.hasSk, lgAvIsAvivi: o => o.customerId === '450', skuCatalogMap: {},
  showClientDeliveryPrompt: () => {},
});
vm.runInContext([
  pick(DB, /\/\/ ── PAINT-CNC START[\s\S]*?\/\/ ── PAINT-CNC END/), bodyOf(DB, 'lgGlassLabelOf'),
  pick(WD, /const LG_STAGE_VIEW = \{[\s\S]*?\n\};/), bodyOf(WD, '_stageTabHTML'), bodyOf(WD, '_renderStageTab'),
  bodyOf(WD, '_dlvQty'), bodyOf(WD, '_dlvChips'), bodyOf(WD, '_deliveryCardHTML'),
].join('\n') + '\nthis.T = { _renderStageTab };', ctx);

ctx.allOrders = [
  { id: 'a', stage: 'delivery', orderClient: 'אגן ברזל', orderNum: 'L1527', sketchName: 'BTR#26129', hasSk: true,
    items: [{ glass: 'מראה', mm: 5, w: 980, h: 1000, quantity: 1 }, { glass: 'מראה', mm: 5, w: 900, h: 1650, quantity: 3 }] },
  { id: 'b', stage: 'delivery', orderClient: 'אגן ברזל', orderNum: 'L1530',
    items: [{ glass: 'שקוף', mm: 8, w: 500, h: 600, quantity: '' }] },
  { id: 'c', stage: 'delivery', orderClient: 'אביבי', customerId: '450', items: [{ glass: 'שקוף', mm: 8, quantity: 50 }] },
];
vm.runInContext('allOrders = this.allOrders', ctx);
ctx.T._renderStageTab('delivery');
const h = els.deliveryOrders.innerHTML;
check('grand total counts real quantity (1+3+1), Avivi excluded', /stv-grand-n"[^>]*>5</.test(h), true);
check('grand per-glass chips', /5 מראה <b>×4<\/b>/.test(h) && /8 שקוף <b>×1<\/b>/.test(h), true);
check('client line: 5 units, 2 orders', /<b>5 יחידות<\/b> · 2 הזמנות/.test(h), true);
check('order name big (sketchName)', /dlv-name">BTR#26129</.test(h), true);
check('order number under it', /dlv-sub">L1527</.test(h), true);
check('order without sketchName shows orderNum', /dlv-name">L1530</.test(h), true);
check('order units', /dlv-qty">4 יחידות</.test(h), true);
check('sizes with quantity', /900×1650 ×3/.test(h), true);
check('sketch button only when there is a sketch', /showSketchPopup\('a'\)/.test(h) && !/showSketchPopup\('b'\)/.test(h), true);
check('no sketch images loaded up front', /<img/.test(h), false);
check('finish-delivery button kept', /data-ids="a,b"/.test(h), true);

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log('\nall passed');
