#!/usr/bin/env node
/** צבע / CNC שרק באופטי-ווי (בן, 2/12). Run: node scripts/test-paint-cnc-opty.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DB = fs.readFileSync(path.join(__dirname, '..', 'firebase-db.js'), 'utf8');
const PC = fs.readFileSync(path.join(__dirname, '..', 'paint-cnc-opty.js'), 'utf8');
const WD = fs.readFileSync(path.join(__dirname, '..', 'workday.html'), 'utf8');
const ctx = { console, module: { exports: {} } }; vm.createContext(ctx);
vm.runInContext(DB.match(/\/\/ ── PAINT-CNC START[\s\S]*?\/\/ ── PAINT-CNC END/)[0] + '\n' + PC
  + '\nthis.X = { lgOptyPaintCncRows, lgPcItemKey };', ctx);
const X = ctx.X;
let failed = 0;
const check = (n, a, e) => JSON.stringify(a) === JSON.stringify(e) ? console.log('ok    ' + n)
  : (failed++, console.error(`FAIL  ${n}\n        expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`));

const now = Date.UTC(2026, 11, 2), day = 86400000;
const batches = {
  5910: { no: 5910, at: now - day, rows: [
    { key: 'M1_1', paint: 'לבן', client: 'כהן', w: 500, h: 600, qty: 1 },          // לא מחובר → רק באופטי-ווי
    { key: 'M1_2', paint: 'שחור', client: 'לוי' },                                 // מחובר לפריט 6CC → במערכת
    { key: 'M1_3', paint: 'אפור', client: 'דוד' },                                 // מחובר לפריט רגיל → תג אדום
    { key: 'M1_4', cnc: true, client: 'גל' },                                      // CNC לא מחובר
    { key: 'M1_5', chisum: true, client: 'x' },                                    // לא צבע ולא CNC
    { key: 'M1_6', paint: 'לבן', client: 'חזר' },                                  // כבר חזר
  ] },
  5800: { no: 5800, at: now - 20 * day, rows: [{ key: 'M0_1', paint: 'ישן' }] },  // ישן מ-14 יום
};
const jobs = { M1: { pieces: { 2: { shape: 's2' }, 3: { shape: 's3' } } } };
const orders = [{ id: 'o1', items: [{ sku: '6CC', optyJob: 'M1', optyShape: 's2' }, { sku: '8CMH', name: '8 שקוף', optyJob: 'M1', optyShape: 's3' }] }];
const track = { M1_6: { sentAt: now - 3 * day, backAt: now - day }, M1_1: { sentAt: now - 2 * day } };

check('item key via shape', X.lgPcItemKey(orders[0].items[0], jobs), 'M1_2');
check('item key via pos', X.lgPcItemKey({ optyJob: 'M9', optyPos: 4 }, {}), 'M9_4');

const p = X.lgOptyPaintCncRows({ batches, orders, jobs, kind: 'paint', now, track });
check('paint: only unlinked + mismatch, not in-system, not back, not old', p.map(r => [r.key, r.mismatch]), [['M1_1', false], ['M1_3', true]]);
check('mismatch knows its order', p[1].orderId, 'o1');
check('sent time carried', p[0].sentAt, now - 2 * day);
check('report number carried', p[0].no, '5910');

const c = X.lgOptyPaintCncRows({ batches, orders, jobs, kind: 'cnc', now });
check('cnc kind only cnc rows', c.map(r => r.key), ['M1_4']);

const manual = { 5911: { no: 5911, at: now, rows: [{ id: 'm1', src: 'manual', cnc: true, orderId: 'o2', idx: 0 }] } };
check('manual row linked by orderId to a CNC item → in system', X.lgOptyPaintCncRows({ batches: manual, orders: [{ id: 'o2', items: [{ sku: '8SCNC' }] }], kind: 'cnc', now }).length, 0);

//  חיבור ליום העבודה
check('workday loads paint-cnc-opty.js', /<script src="paint-cnc-opty\.js[^"]*"><\/script>/.test(WD), true);
check('switch has two choices', /רק במערכת/.test(WD) && /הכל \(\+ אופטי־ווי\)/.test(WD), true);
check('opty section dashed + titled', /2px dashed #94a3b8/.test(WD) && /רק באופטי־ווי/.test(WD), true);
check('mismatch tag text paint + cnc', /במערכת, המק"ט לא צבע/.test(WD) && /במערכת, המק"ט לא CNC/.test(WD), true);
check('tracking under meta/optyPaintCnc', /meta\/optyPaintCnc\//.test(WD), true);

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log('\nall passed');
