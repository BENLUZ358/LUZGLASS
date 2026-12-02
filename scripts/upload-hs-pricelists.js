#!/usr/bin/env node
/**
 * upload-hs-pricelists.js — מעלה את כל המחירונים מקובץ חשבשבת ל-prices/hsLists,
 * כדי שהחלון "ללקוח הזה אין מחירון" (pricelist-ask.js, בן 2/12) יוכל לחבר מחירון מהממשק.
 *
 * כותב רק prices/hsLists ו-prices/hsListsMeta. לא נוגע במחירונים של הלקוחות
 * (prices/clients) — בן משנה אותם בממשק מאז 10/11, ו-import-pricelists.js --apply
 * היה דורס אותם. קובץ חדש מחשבשבת → מריצים שוב את הסקריפט הזה בלבד.
 *
 *   node scripts/upload-hs-pricelists.js                 יבש
 *   node scripts/upload-hs-pricelists.js --apply         כותב
 *   node scripts/upload-hs-pricelists.js --file x.pdf    קובץ אחר
 */
const fs = require('fs');
const path = require('path');
const { initializeApp, cert } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');

const ROOT  = path.join(__dirname, '..');
const APPLY = process.argv.includes('--apply');
const FILE  = (() => { const i = process.argv.indexOf('--file'); return i > -1 ? process.argv[i + 1] : 'מחירונים.pdf'; })();
const fileDate = new Date(fs.statSync(path.resolve(FILE)).mtimeMs).toISOString().slice(0, 10);

process.argv = [process.argv[0], process.argv[1], FILE];
const { lists } = require('./parse-pricelist-pdf.js');

const out = {};
for (const [no, L] of Object.entries(lists)) {
  const n = Object.keys(L.prices || {}).length;
  if (!n) continue;
  out[no] = { name: L.name, prices: L.prices, n };
}
console.log(`\n${Object.keys(out).length} מחירונים עם מחירים · קובץ ${FILE} מ-${fileDate}`);

if (!APPLY) { console.log('יבש. להרצה:  node scripts/upload-hs-pricelists.js --apply\n'); process.exit(0); }

initializeApp({
  credential: cert(require(path.join(ROOT, 'scripts', 'serviceAccountKey.json'))),
  databaseURL: 'https://lussglass-default-rtdb.europe-west1.firebasedatabase.app',
});
getDatabase().ref('prices').update({ hsLists: out, hsListsMeta: { file: path.basename(FILE), fileDate, at: Date.now() } })
  .then(() => { console.log('נכתב prices/hsLists\n'); process.exit(0); })
  .catch(e => { console.error('נכשל:', e.message); process.exit(1); });
