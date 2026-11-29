#!/usr/bin/env node
// pickAccountKey: הזמנה מקבוצת וואטסאפ מקושרת הולכת לכרטיס של הקבוצה (בן, 29/11).
// נתונים מומצאים. Run: node scripts/test-hs-order-card.js
const path = require('path');
const Module = require('module');
const origLoad = Module._load;
Module._load = function (req, parent, isMain) {
  if (req.startsWith('firebase-admin/') && !/(app|database)$/.test(req)) return { getAuth() {} };
  if (req === 'firebase-admin/app') return { initializeApp() {}, cert() {}, getApps: () => [] };
  if (req === 'firebase-admin/database') return { getDatabase() {} };
  return origLoad.apply(this, arguments);
};
process.env.FIREBASE_SERVICE_ACCOUNT = process.env.FIREBASE_SERVICE_ACCOUNT || JSON.stringify({ project_id: 'x' });
const { pickAccountKey } = require(path.join(__dirname, '..', 'api', 'hashavshevet-order.js'));

const data = {
  'users/0500000001': { customerId: '500' },
  'hashavshevetAccounts/500': { name: 'אמא' },
  'hashavshevetAccounts/600': { name: 'בת' },
};
const db = { ref: p => ({ once: async () => ({ val: () => data[p] || null }) }) };

let failed = 0;
const check = (n, a, e) => a === e ? console.log('ok    ' + n) : (failed++, console.error('FAIL  ' + n + ' got ' + a + ' want ' + e));
(async () => {
  const wa = { source: 'whatsapp', waGroup: 'g1', waMessageId: 'm1', clientPhone: '0500000001' };
  check('group order → group card', await pickAccountKey(db, { ...wa, customerId: '600' }), '600');
  check('group order, card not in HS → phone user', await pickAccountKey(db, { ...wa, customerId: '777' }), '500');
  check('group order, no card → phone user', await pickAccountKey(db, { ...wa, customerId: '' }), '500');
  check('portal order with forged card → phone user', await pickAccountKey(db, { clientPhone: '0500000001', customerId: '600' }), '500');
  check('whatsapp without waGroup → phone user', await pickAccountKey(db, { source: 'whatsapp', waMessageId: 'm', clientPhone: '0500000001', customerId: '600' }), '500');
  check('same card as phone → same', await pickAccountKey(db, { ...wa, customerId: '500' }), '500');
  if (failed) { console.error(failed + ' failed'); process.exit(1); }
})();
