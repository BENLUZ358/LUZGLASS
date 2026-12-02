#!/usr/bin/env node
/** צבע ו-CNC: זיהוי, מסלול למפעל, שלב צבע, סיום בדיקה לא שובר CNC (בן, 2/12).
 *  Run: node scripts/test-paint-cnc-routing.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'firebase-db.js'), 'utf8');
const pick = re => { const m = SRC.match(re); if (!m) { console.error('FAIL  missing ' + re); process.exit(1); } return m[0]; };
const code = [
  pick(/function _lgItemHasGraphic[\s\S]*?\n}/), pick(/function _lgItemHasChalavi[\s\S]*?\n}/),
  pick(/function _lgItemIsTriplex[\s\S]*?\n}/), pick(/function _lgItemIsLaminatedTriplex[\s\S]*?\n}/),
  pick(/function _lgItemHasSurfaceWork[\s\S]*?\n}/), pick(/\/\/ ── PAINT-CNC START[\s\S]*?\/\/ ── PAINT-CNC END/),
  pick(/function _lgItemIsMirror[\s\S]*?\n}/), pick(/function lgSplitFactoryItems[\s\S]*?\n}/),
  pick(/function lgArrivedIdxs[\s\S]*?\n}/), pick(/function lgWorkdayLeft[\s\S]*?\n}/),
  pick(/const LG_DELIVERY_ACCOUNTS = .*;/), pick(/function lgBrokenHolds[\s\S]*?\n}/),
  pick(/function lgFinishPlan[\s\S]*?\n}/), pick(/function lgNextStage[\s\S]*?\n}/),
].join('\n') + '\nthis.X = { lgItemIsPaint, lgItemIsCnc, lgItemGoesToFactory, lgSplitFactoryItems, lgWorkdayLeft, lgFinishPlan, lgNextStage, LG_DELIVERY_ACCOUNTS, lgQtyByGlass };';
const ctx = { console }; vm.createContext(ctx); vm.runInContext(code, ctx);
const X = ctx.X;
let failed = 0;
const check = (n, a, e) => JSON.stringify(a) === JSON.stringify(e) ? console.log('ok    ' + n)
  : (failed++, console.error(`FAIL  ${n}\n        expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`));

check('paint by sku 6CC', X.lgItemIsPaint({ sku: '6CC' }), true);
check('paint by sku 8CMHC', X.lgItemIsPaint({ sku: '8cmhc' }), true);
check('paint by name', X.lgItemIsPaint({ name: '8 מ"מ צבע לבן' }), true);
check('plain is not paint', X.lgItemIsPaint({ sku: '8CMH', name: '8 שקוף מחוסם' }), false);
check('cnc by sku 8SCNC', X.lgItemIsCnc({ sku: '8SCNC' }), true);
check('cnc by sku 8CCNC', X.lgItemIsCnc({ sku: '8CCNC' }), true);
check('cnc by name CNC', X.lgItemIsCnc({ name: '8 שקוף CNC' }), true);
check('cnc by name סי אן סי', X.lgItemIsCnc({ name: '8 שקוף סי אן סי' }), true);
check('גלגל סי אן סי is NOT cnc', X.lgItemIsCnc({ name: '8 שקוף גלגל סי אן סי' }), false);
check('cnc goes to factory without chisum flag', X.lgItemGoesToFactory({ sku: '8SCNC' }), true);

const sp = X.lgSplitFactoryItems([{ sku: '8SCNC' }, { chisum: true, name: '8 שקוף' }, { name: 'מראה', chisum: true }]);
check('split chisum keeps cnc (station prints it)', sp.chisum.map(e => e.idx), [0, 1]);
check('split cnc subset', sp.cnc.map(e => e.idx), [0]);
check('split triplex empty', sp.triplex.length, 0);

check('workday-left: 8SCNC is factory', X.lgWorkdayLeft({ items: [{ sku: '8SCNC' }, { name: 'x' }] }).factory, [0]);

const nx = (stage, items, extra) => X.lgNextStage(Object.assign({ stage, items }, extra || {}));
check('paint w/o chisum: workday → paint', nx('workday', [{ sku: '6CC' }]), 'paint');
check('paint with chisum: workday → chisum', nx('workday', [{ sku: '6CC', chisum: true }]), 'chisum');
check('chisum + paint + graphic → paint', nx('chisum', [{ chisum: true, sku: '6CC' }, { graphic: true }]), 'paint');
check('paint + graphic → graphic', nx('paint', [{ sku: '6CC' }, { graphic: true }]), 'graphic');
check('paint → done', nx('paint', [{ sku: '6CC' }]), 'done');
check('Agan (3150) paint → delivery', nx('paint', [{ sku: '6CC' }], { customerId: '3150' }), 'delivery');
check('Agan in delivery accounts', X.LG_DELIVERY_ACCOUNTS.includes('3150'), true);
check('cnc only: workday → chisum', nx('workday', [{ sku: '8SCNC' }]), 'chisum');
check('chisum w/o paint → done', nx('chisum', [{ chisum: true }]), 'done');

const fp = X.lgFinishPlan({ chisumMissing: [], cncMissing: 1, triplexMissing: 0 });
check('finish: open cnc → action cnc', fp.action, 'cnc');
check('finish: open cnc → no break', fp.newBroken, []);
check('finish: no cnc → advance', X.lgFinishPlan({ chisumMissing: [], cncMissing: 0 }).action, 'advance');

const q = X.lgQtyByGlass([{ glass: 'מראה', mm: 5, quantity: 2 }, { glass: 'מראה', mm: 5, quantity: '' }, { glass: 'שקוף', mm: 8, quantity: 4 }, { name: 'משהו' }]);
check('qty by glass', q, [{ label: '8 שקוף', qty: 4 }, { label: '5 מראה', qty: 3 }, { label: 'משהו', qty: 1 }]);

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log('\nall passed');
