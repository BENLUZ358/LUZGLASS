#!/usr/bin/env node
//  Mirala — לשונית 🛒 Mirala במחירונים (בן, 8/12): node scripts/test-mirala-admin.js
global.MIRALA_SHAPES = require('../mirala-core.js').MIRALA_SHAPES;
const C = require('../mirala-core.js'), A = require('../mirala-admin.js');
let fail = 0;
const check = (name, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : `\n     expected ${JSON.stringify(exp)}, got ${JSON.stringify(got)}`)); };

const CAT = [{ code: '08S', name: 'זכוכית 8 שקוף', kind: 'glass' }, { code: '06GAL', name: 'גלינה 6', kind: 'glass' },
  { code: '5MIRM', name: 'מראה 5', kind: 'glass' }, { code: 'H12', name: 'ציר', kind: 'hardware' }, { code: '10LAC', name: 'לקובל 10', kind: 'glass', active: false }];
const d = A.miralaAdminDefaults();
check('A0 defaults: site off, design numbers', [d.settings.on, d.prices.mir[5].rect, d.prices.mir[5].shape, d.settings.floatM2, d.settings.install], [false, 450, 650, 120, 250]);
d.prices.tbl = { '08S': { plain: 380, temp: 520, shapeAdd: 15 } };
d.settings.ship.zones = [{ name: 'מרכז', price: 150, cities: ['רמת גן'] }];
const cart = [{ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'float' }, { type: 'tbl', sku: '08S', shape: 'rect', w: 120, h: 70, temp: true, under: 'legs' }];
check('A1 defaults pass a sample cart', C.miralaCartCheck(cart, { kind: 'delivery', city: 'רמת גן' }, d.prices, d.settings).ok, true);
check('A2 table rows: glass only, no Galina, no hardware, no inactive', A.miralaAdminTblRows(CAT).map(r => r.code), ['08S', '5MIRM']);
check('A3 non-number price refused with Hebrew message', /מחיר/.test(A.miralaAdminValidate({ mir: { 5: { rect: 'abc', shape: 650 } }, tbl: {} }, d.settings).join(' ')), true);
check('A4 valid data → no errors', A.miralaAdminValidate(d.prices, d.settings), []);
check('A5 cities text → list', A.miralaAdminCities(' רמת גן, תל אביב ,,גבעתיים '), ['רמת גן', 'תל אביב', 'גבעתיים']);
check('A6 mirror sku per thickness required', /מק"ט/.test(A.miralaAdminValidate(d.prices, Object.assign({}, d.settings, { mirSku: { 4: '', 5: '5MIRM', 6: '6MIRM' } })).join(' ')), true);

check('A7 tempered twin (10SMH) hidden when the polished code exists; tempered-only code stays',
  A.miralaAdminTblRows([{ code: '10SM', name: 'a' }, { code: '10SMH', name: 'b' }, { code: '1010SMH', name: 'c' }]).map(r => r.code), ['1010SMH', '10SM']);
{ const st = o => Object.assign({}, d.settings, { ship: Object.assign({ pickup: true, zones: [{ name: 'מרכז', price: 150, cities: ['רמת גן'] }] }, o) }), v = o => A.miralaAdminValidate(d.prices, st(o)).join(' ');
  check('A8 delivery switch (Ben 9/12): off + pickup ok; on with no areas refused; no delivery and no pickup refused',
    [v({ delivery: false }), /אזור/.test(v({ delivery: true, zones: [] })), /איסוף/.test(v({ delivery: false, pickup: false }))], ['', true, true]); }
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
