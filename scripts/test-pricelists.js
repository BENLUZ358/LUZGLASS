//  דף המחירונים (בן, 2/12): node scripts/test-pricelists.js
const fs = require('fs'), path = require('path');
process.env.FIREBASE_SERVICE_ACCOUNT = process.env.FIREBASE_SERVICE_ACCOUNT || JSON.stringify({ project_id: 'x' });
const L = require('../pricelists-logic.js');
const HS = require('../api/hashavshevet-order.js');
const PAGE = fs.existsSync(path.join(__dirname, '..', 'pricelists.html')) ? fs.readFileSync(path.join(__dirname, '..', 'pricelists.html'), 'utf8') : '';
const ADMIN = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const SRV = fs.readFileSync(path.join(__dirname, '..', 'api', 'hashavshevet-order.js'), 'utf8');
let fail = 0; const check = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fail++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + (ok ? '' : '\n   got ' + JSON.stringify(a) + '\n   exp ' + JSON.stringify(b))); };

const prices = { global: { '8CMH': 250, '6PM': 180, 'X1': 0 }, clients: { 7: { '8CMH': 230 } }, clientKeys: { 7: 'טום גלאס', 9: 'ריק' } };
const cat = [{ code: '8CMH', name: '8 שקוף מחוסם' }, { code: '6PM', name: '6 פפיטה' }, { code: 'OLD', active: false }, { code: 'H1', name: 'ציר', kind: 'hardware' }];

//  טבלה
const r = L.lgPlRows(prices, cat, '7');
check('R1 client special on top, then by code, hardware last', r.map(x => x.sku), ['8CMH', '6PM', 'X1', 'H1']);
check('R2 out = client price, source client', [r[0].out, r[0].source, r[0].global], [230, 'client', 250]);
check('R3 no special → global', [r[1].out, r[1].source, r[1].client], [180, 'global', null]);
check('R4 zero/none → no price', [r[2].out, r[2].source], [null, '']);
check('R5 global view has no client column values', L.lgPlRows(prices, cat, '').every(x => x.client == null), true);
check('R6 inactive catalog code hidden', L.lgPlRows(prices, cat, '').some(x => x.sku === 'OLD'), false);
check('C1 clients list with counts', L.lgPlClients(prices), [{ key: '7', name: 'טום גלאס', count: 1 }, { key: '9', name: 'ריק', count: 0 }]);

//  שינוי
const ch = L.lgPlChange(prices, '7', { '8CMH': '240', '6PM': '', '9X': '' }, 'טום גלאס');
check('E1 only real changes', ch.list, [{ sku: '8CMH', from: 230, to: 240 }]);
check('E2 client change shape', ch.change, { clients: { 7: { '8CMH': 240 } }, note: 'טום גלאס · 8CMH' });
check('E3 empty at client = back to global (delete)', L.lgPlChange(prices, '7', { '8CMH': '' }).change.clients['7'], { '8CMH': null });
check('E4 global change', L.lgPlChange(prices, '', { '6PM': '190', '8CMH': '250' }).change, { global: { '6PM': 190 }, note: 'כללי · 6PM' });
let threw = false; try { L.lgPlChange(prices, '', { '6PM': 'abc' }); } catch (e) { threw = /6PM/.test(e.message); }
check('E5 bad number refused', threw, true);

//  באיזו הזמנה בודקים
const orders = [
  { id: 'a', orderNum: 'L1', orderClient: 'טום גלאס', customerId: '7', createdAt: 1 },
  { id: 'b', orderNum: 'L2', orderClient: 'טום גלאס', customerId: '7', createdAt: 5 },
  { id: 'c', orderNum: 'L3', orderClient: 'Tom Glass', customerId: '7', createdAt: 9 },
  { id: 'd', orderNum: 'L4', orderClient: 'פלג', customerId: '07', createdAt: 8 },
  { id: 't', orderNum: 'L5', orderClient: 'טום גלאס', isTest: true, createdAt: 99 },
];
check('P1 client probe = newest order with the list name (not test)', L.lgPlProbeOrder(orders, prices, '7', '8CMH').order.id, 'b');
check('P2 global probe skips clients with own price', L.lgPlProbeOrder(orders, prices, '', '8CMH').order.id, 'c');
check('P3 global probe for sku nobody overrides = newest', L.lgPlProbeOrder(orders, prices, '', '6PM').order.id, 'c');
check('P4 no order on the name → reason', /אין במערכת הזמנה/.test(L.lgPlProbeOrder(orders, prices, '9', '8CMH').reason), true);
check('M1 orders of the card under another name are flagged', L.lgPlNameMismatch(orders, prices, '7'), [{ name: 'Tom Glass', count: 1 }]);
check('M2 list without specials → no warning', L.lgPlNameMismatch(orders, prices, '9'), []);
check('V1 verdict ok', L.lgPlProbeVerdict(230, 230).ok, true);
check('V2 verdict mismatch says both', L.lgPlProbeVerdict(240, 230).text, 'ייצא ב-₪230 ולא ב-₪240!');

//  השרת: הבדיקה רצה על המסלול האמיתי, בלי frozenPrices ובלי לשלוח
const po = HS.lgPriceTestOrder({ orderNum: 'L2', orderClient: 'טום גלאס', frozenPrices: { '8CMH': 200 }, items: [{ sku: '6PM', w: 5, h: 5 }], hashavshevet: { sentAt: 1 } }, '8CMH');
check('S1 probe order = one 1m² line of the sku, no frozen prices', [po.items, po.frozenPrices, po.orderClient], [[{ sku: '8CMH', name: '8CMH', w: 1000, h: 1000, quantity: 1 }], null, 'טום גלאס']);
const bl = HS.buildLines(po, '7', '2', '1', '1', prices.global, HS.clientPricesByName(prices));
check('S2 buildLines prices the probe with the client list', bl.preview[0].ppm2, 230);
check('S3 server: probe only in dry run, skips the "already sent" stop', /priceTest[\s\S]{0,200}dryRun/.test(SRV) && /!priceTest/.test(SRV), true);

//  הדף
check('G1 page exists and loads its logic + firebase-db', /pricelists-logic\.js/.test(PAGE) && /firebase-db\.js/.test(PAGE), true);
check('G2 admin only', /lgRequireAuthAsync\('admin'\)/.test(PAGE), true);
check('G3 saves through lgSavePriceChange (open orders keep old price)', /lgSavePriceChange\(/.test(PAGE), true);
check('G4 check calls the server in dry run with priceTest', /hashavshevet-order/.test(PAGE) && /priceTest/.test(PAGE) && /dryRun: *true/.test(PAGE), true);
check('G5 admin menu opens the page', /href="pricelists\.html"/.test(ADMIN), true);
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
