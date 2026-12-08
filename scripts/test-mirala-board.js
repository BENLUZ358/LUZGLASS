#!/usr/bin/env node
//  Mirala — 🛒 בלוח ההזמנות (בן, 8/12): node scripts/test-mirala-board.js
const fs = require('fs'), vm = require('vm'), path = require('path');
let fail = 0;
const check = (name, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : `\n     expected ${JSON.stringify(exp)}, got ${JSON.stringify(got)}`)); };
const fbStub = { apps: [1], initializeApp() {}, database: () => ({ ref: () => ({}) }), auth: () => ({ onAuthStateChanged() {} }) };
fbStub.database.ServerValue = {};
const ctx = { console, window: {}, document: { addEventListener() {} }, firebase: fbStub, localStorage: { getItem: () => null, setItem() {} } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'firebase-db.js'), 'utf8').replace(/^\s*(import|export)\b.*$/gm, ''), ctx);
const raw = { id: 'mrl_x', source: 'manual', customerId: '99', orderNum: 'L1501', items: [], manualNotify: { phone: '0501234567' },
  mirala: { num: 'M-1501', total: 501, shipPrice: 150, token: 'SECRET', ship: { kind: 'delivery', city: 'רמת גן', street: 'הרצל 1', floor: '2', lift: 'כן' }, email: 'd@x.co', biz: null, paidAt: 5 } };
const n = vm.runInContext('lgNormalizeOrder', ctx)(raw);
check('B1 normalized order keeps the Mirala summary + phone (no token)', [n.mirala && n.mirala.num, n.mirala && n.mirala.ship.city, n.mirala && n.mirala.phone, n.mirala && 'token' in n.mirala], ['M-1501', 'רמת גן', '0501234567', false]);
check('B1b plain order → mirala null', vm.runInContext('lgNormalizeOrder', ctx)({ id: 'a', source: 'manual' }).mirala, null);
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const fn = /function _miralaTag\(o\)\{[^\n]*\n(?:[^\n]*\n)*?\}/.exec(html);
check('B2 _miralaTag exists', !!fn, true);
if (fn) {
  const t = vm.runInContext('(' + fn[0].replace('function _miralaTag', 'function') + ')', Object.assign(ctx, { lgEsc: s => String(s) }));
  check('B2b tag only on site orders', [/🛒 אתר/.test(t(n)), t({ mirala: null })], [true, '']);
}
check('B3 tag on the card and the table row', (html.match(/\$\{_miralaTag\(o\)\}/g) || []).length >= 2, true);
check('B4 order window has a site-order section with a WhatsApp link to the customer', /id="modMirala"/.test(html) && /wa\.me\/972/.test(html), true);
const sq = html.slice(html.indexOf('async function sqSendHashavshevet'), html.indexOf("_lgAuthPost('/api/hashavshevet-order', payload)"));
check('B5 a site order moves on to the drafter without a Hashavshevet send', /\.mirala\)\{\s*markChash\(\);/.test(sq) && sq.indexOf('.mirala){') < sq.indexOf("getElementById('sqHbSend')"), true);
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
