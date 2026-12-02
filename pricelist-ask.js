//  "ללקוח הזה אין מחירון" (בן, 2/12): אחרי קישור מספר / מייל / קבוצה ללקוח בקליטות —
//  אם לכרטיס אין מחירון, מציעים לחבר את המחירון שלו מחשבשבת, כדי שההזמנות לא
//  ייכנסו בשקט במחיר הכללי (טום גלאס, 2/12: 6 הזמנות נשלחו במחיר הכללי).
//  המחירונים: prices/hsLists/<מספר> = { name, prices{sku:price}, n } — מהקובץ של חשבשבת
//  (scripts/upload-hs-pricelists.js). "בלי מחירון" נזכר ב-prices/noListOk/<כרטיס>.
//  פונקציות טהורות כאן; admin.html מצייר את החלון וכותב.

//  צריך לשאול? רק כרטיס בלי מחירון שלו, ושלא אמרו עליו "בלי מחירון"
function lgPriceListNeedsAsk(cid, prices) {
  const k = String(cid || '').trim(), P = prices || {};
  if (!k) return false;
  const has = o => !!(o && Object.prototype.hasOwnProperty.call(o, k) && o[k]);
  return !has(P.clients) && !has(P.clientKeys) && !has(P.clientPriceList) && !has(P.noListOk);
}

//  מילים של שם: בלי מספרים, בלי בע"מ וכו', בלי אותיות בודדות
//  מילים כלליות (גלאס, מקלחונים, מראות...) לא מספיקות לבד — "אן גלאס" הוא לא "טום גלאס"
const _plStop = new Set(['בעמ', 'בע', 'מ', 'ltd', 'חברה', 'חפ', 'יצור', 'ייצור', 'טכנולוגיות', 'עבודות', 'בניה',
  'גלאס', 'glass', 'מקלחונים', 'מקלחון', 'מראות', 'מראה', 'זכוכית', 'הזכוכית', 'זכוכיות', 'מטבחים', 'אחזקות']);
function _plWords(s) {
  return String(s || '').toLowerCase().replace(/["'״׳`]/g, '').replace(/[.\-_/\\,()]+/g, ' ')
    .split(/\s+/).filter(w => w && !/^\d+$/.test(w) && w.length > 1 && !_plStop.has(w));
}

//  מחירונים שהשם שלהם דומה לשם הכרטיס — הכי דומה ראשון. [{ no, name, n, score }]
function lgPriceListSuggest(accName, hsLists) {
  const a = _plWords(accName);
  const full = s => String(s || '').toLowerCase().replace(/[^a-z֐-׿]+/g, '');
  const out = [];
  Object.entries(hsLists || {}).forEach(([no, L]) => {
    if (!L || !L.n) return;
    //  אותו שם בדיוק ("S GLASS") — גם כשכל המילים כלליות
    if (full(L.name) && full(L.name) === full(String(accName || '').replace(/\d+/g, ''))) { out.push({ no: String(no), name: L.name, n: L.n, score: 100 }); return; }
    const w = _plWords(L.name);
    const score = w.filter(x => a.some(y => y === x || (x.length > 2 && y.length > 2 && (y.startsWith(x) || x.startsWith(y))))).length;
    if (score) out.push({ no: String(no), name: L.name, n: L.n, score: score / Math.max(w.length, 1) + score });
  });
  return out.sort((x, y) => y.score - x.score || y.n - x.n).slice(0, 3);
}

//  מה נכתב כשמחברים: change ל-_priceSave (מקפיא מחיר בהזמנות פתוחות, כמו כל שינוי מחיר)
//  ורשומת השיוך
function lgPriceListAttach(cid, accName, no, L, now) {
  const k = String(cid);
  return {
    change: { clientKeys: { [k]: accName }, clients: { [k]: Object.assign({}, L.prices || {}) },
              note: 'מחירון מחשבשבת · ' + accName + ' · מחירון ' + no + ' ' + (L.name || '') },
    map: { list: String(no), listName: L.name || '', client: accName, at: now, by: 'קליטות' },
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { lgPriceListNeedsAsk, lgPriceListSuggest, lgPriceListAttach };
}
