//  דף המחירונים (בן, 2/12): "דף מלא של מחירונים עם בחירה לפי לקוח, מחירון כללי … שינוי כל מחיר
//  של מק"ט, ובדיקה לוודא שזה באמת שולח עם המחיר ששינינו". פונקציות טהורות; pricelists.html
//  מחבר אותן ל-Firebase ולבדיקה בשרת (api/hashavshevet-order.js, priceProbe).
//
//  המחיר שיוצא בהזמנה: מחירון הלקוח, ואם אין בו — הכללי. מחירון הלקוח נמצא **לפי השם
//  שעל ההזמנה** (lgPriceClientName ↔ prices/clientKeys) — לא לפי מספר הכרטיס.

const _plNum = v => (v == null || v === '' || !(Number(v) > 0)) ? null : Number(v);
const _plOrdItems = o => (Array.isArray(o && o.items) ? o.items : Object.values((o && o.items) || {}));
const _plName = o => String((o && (o.priceClient || o.orderClient)) || '');

//  שורות הטבלה. key = '' (כללי) או מפתח לקוח. catalog = [{code,name,kind,active}]
//  → [{sku, name, kind, global, client, out, source}] ; source: 'client' | 'global' | ''
function lgPlRows(prices, catalog, key) {
  const P = prices || {};
  const gp = P.global || {};
  const cp = key ? ((P.clients || {})[key] || {}) : {};
  const meta = {};
  (catalog || []).forEach(c => { if (c && c.code) meta[c.code] = c; });
  const codes = {};
  Object.keys(meta).forEach(c => { if (meta[c].active !== false) codes[c] = 1; });
  Object.keys(gp).forEach(c => { codes[c] = 1; });
  Object.keys(cp).forEach(c => { codes[c] = 1; });
  return Object.keys(codes).map(sku => {
    const g = _plNum(gp[sku]), c = key ? _plNum(cp[sku]) : null;
    const out = c != null ? c : g;
    return { sku, name: (meta[sku] && meta[sku].name) || '', kind: (meta[sku] && meta[sku].kind) || '',
      global: g, client: c, out, source: c != null ? 'client' : g != null ? 'global' : '' };
  }).sort((a, b) => ((a.kind === 'hardware') - (b.kind === 'hardware'))
    || ((b.client != null) - (a.client != null)) || a.sku.localeCompare(b.sku));
}

//  הלקוחות שיש להם מחירון: [{key, name, count}] לפי שם
function lgPlClients(prices) {
  const P = prices || {};
  const keys = {};
  Object.keys(P.clients || {}).forEach(k => { keys[k] = 1; });
  Object.keys(P.clientKeys || {}).forEach(k => { keys[k] = 1; });
  return Object.keys(keys).map(k => ({ key: k, name: String((P.clientKeys || {})[k] || k),
    count: Object.keys((P.clients || {})[k] || {}).length }))
    .sort((a, b) => a.name.localeCompare(b.name, 'he'));
}

//  השינויים שבן הקליד (טיוטה) → change ל-lgSavePriceChange. edits = {sku: '230' | ''}
//  ריק אצל לקוח = חזרה לכללי (מחיקה). ריק בכללי = מחיקת המחיר הכללי.
function lgPlChange(prices, key, edits, name) {
  const P = prices || {};
  const cur = key ? ((P.clients || {})[key] || {}) : (P.global || {});
  const out = {}, list = [];
  Object.entries(edits || {}).forEach(([sku, raw]) => {
    const s = String(raw == null ? '' : raw).trim();
    if (s !== '' && !(Number(s) > 0)) throw new Error('מחיר לא תקין ב-' + sku + ': "' + s + '"');
    const to = s === '' ? null : Math.round(Number(s) * 100) / 100;
    const from = _plNum(cur[sku]);
    if (to === from) return;
    out[sku] = to; list.push({ sku, from, to });
  });
  const who = key ? (name || key) : 'כללי';
  const note = who + ' · ' + (list.length === 1 ? list[0].sku : list.length + ' מחירים');
  return { change: key ? { clients: { [key]: out }, note } : { global: out, note }, list };
}

//  בבדיקה: באיזו הזמנה אמיתית מריצים. ללקוח — ההזמנה האחרונה שנושאת את שם המחירון
//  (כך חשבשבת ימצא את המחירון); לכללי — ההזמנה האחרונה של לקוח שאין לו מחיר משלו למק"ט.
//  → { order } או { order: null, reason }
function lgPlProbeOrder(orders, prices, key, sku) {
  const P = prices || {};
  const ck = P.clientKeys || {};
  const t = o => Number((o && (o.createdAt || o.updatedAt)) || 0);
  const all = (orders || []).filter(o => o && o.id && o.orderNum && !o.isTest).sort((a, b) => t(b) - t(a));
  if (key) {
    const name = String(ck[key] || '');
    if (!name) return { order: null, reason: 'למחירון אין שם לקוח — אי אפשר לדעת אילו הזמנות שלו' };
    const o = all.find(x => _plName(x) === name);
    return o ? { order: o } : { order: null, reason: 'אין במערכת הזמנה על השם "' + name + '" — המחירון לא ייתפס בהזמנות' };
  }
  const nameToKey = {};
  Object.entries(ck).forEach(([k, n]) => { nameToKey[String(n)] = k; });
  const o = all.find(x => { const k = nameToKey[_plName(x)]; return !k || _plNum(((P.clients || {})[k] || {})[sku]) == null; });
  return o ? { order: o } : { order: null, reason: 'אין הזמנה של לקוח שמשלם לפי הכללי' };
}

//  הזמנות של הכרטיס שנכנסו בשם אחר משם המחירון → הן יוצאות במחיר הכללי בלי שאף אחד ירגיש.
//  → [{name, count}] (רק כשיש למחירון מחירים מיוחדים)
function lgPlNameMismatch(orders, prices, key) {
  const P = prices || {};
  const name = String((P.clientKeys || {})[key] || '');
  if (!key || !Object.keys((P.clients || {})[key] || {}).length) return [];
  const by = {};
  (orders || []).forEach(o => {
    if (!o || String(o.customerId || '') !== String(key)) return;
    const n = _plName(o);
    if (n === name) return;
    by[n || '(בלי שם)'] = (by[n || '(בלי שם)'] || 0) + 1;
  });
  return Object.entries(by).map(([n, c]) => ({ name: n, count: c })).sort((a, b) => b.count - a.count);
}

//  תוצאת הבדיקה מהשרת מול המחיר שבן קבע
function lgPlProbeVerdict(expected, got) {
  const e = _plNum(expected), g = Number(got) || 0;
  if (e == null) return { ok: !g, text: g ? 'ייצא ב-₪' + g + ' — אבל אין מחיר במסך' : 'אין מחיר — ייצא ב-0 עם אזהרה' };
  return Math.abs(e - g) < 0.01
    ? { ok: true, text: 'ייצא ב-₪' + g + ' ✓' }
    : { ok: false, text: 'ייצא ב-₪' + g + ' ולא ב-₪' + e + '!' };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { lgPlRows, lgPlClients, lgPlChange, lgPlProbeOrder, lgPlNameMismatch, lgPlProbeVerdict };
}
