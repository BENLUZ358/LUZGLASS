#!/usr/bin/env node
/** הנרמול של הזמנה (lgNormalizeOrder) הוא רשימה סגורה — שדות שלא ברשימה נמחקים בכל טעינה.
 *  צבע ו-CNC (בן, 2/12): השדות החדשים נשמרים, ופריט CNC תמיד מסומן חיסום (כל המסכים בודקים it.chisum).
 *  Run: node scripts/test-paint-cnc-normalize.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failed = 0;
const check = (n, a, e) => JSON.stringify(a) === JSON.stringify(e) ? console.log('ok    ' + n)
  : (failed++, console.error(`FAIL  ${n}\n        expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`));
const fake = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : fake()), apply: () => fake() });
const ctx = { console, firebase: fake(), window: {}, location: { host: 'x' }, document: fake(), sessionStorage: fake(), localStorage: fake() };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'firebase-db.js'), 'utf8') + '\nthis.N = lgNormalizeOrder; this.S = lgShiftIdxFields;', ctx);
const n = ctx.N({ id: 'x', stage: 'chisum', paintSentAt: 11, paintBackAt: 12, cncSentAt: 13,
  cncArrivedIdxs: { 0: true }, cncClosedIdxs: { 1: true },
  items: [{ sku: '8SCNC', w: 1, h: 1 }, { name: '8 שקוף', w: 2, h: 2 }, { name: 'גלגל סי אן סי', w: 3, h: 3 }] });
check('keeps paintSentAt', n.paintSentAt, 11);
check('keeps paintBackAt', n.paintBackAt, 12);
check('keeps cncSentAt', n.cncSentAt, 13);
check('keeps cncArrivedIdxs', n.cncArrivedIdxs, { 0: true });
check('keeps cncClosedIdxs', n.cncClosedIdxs, { 1: true });
check('CNC item is marked chisum', n.items.map(it => !!it.chisum), [true, false, false]);
check('row delete shifts CNC marks too', ctx.S({ cncArrivedIdxs: { 2: true } }, [0]).cncArrivedIdxs, { 1: true });
if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log('\nall passed');
