//  ─── צבע ו-CNC שרק באופטי-ווי (בן, 2/12) ───
//  ביום העבודה, בטאב הצבע ובקטע ה-CNC: ברירת מחדל = רק מה שבמערכת (לפי המק"ט).
//  "הכל" מוסיף קטע נפרד בגבול מקווקו: זכוכיות שבדוחות האופטי-ווי (meta/optyRepBatches) סומנו
//  צבע / CNC לפי ההערה בחיתוך, ואין להן זכוכית צבע / CNC מקבילה במערכת.
//  זכוכית שכן מחוברת להזמנה אבל המק"ט שלה לא צבע / CNC → באותו קטע, עם תג אדום (mismatch).
//  מעקב "נשלח" / "חזר" לשורות האלה: meta/optyPaintCnc/<key> = { sentAt, backAt } — לא נוגע בהזמנות.
//  פונקציות טהורות; workday.html מחבר אותן ל-Firebase. נדרש: lgItemIsPaint / lgItemIsCnc (firebase-db.js).

const LG_PC_DAYS = 14;

//  מפתח שורה בדוח = <עבודה>_<מספר החתיכה>. זכוכית מחוברת בצורה (optyShape) → מוצאים את החתיכה בעבודה
//  (אותו כלל כמו _lgMissKey ב-opty-report.js; כאן כדי שיום העבודה לא יטען את כל קובץ הדוחות).
function lgPcItemKey(it, jobs) {
  if (!it || !it.optyJob) return '';
  const j = (jobs || {})[it.optyJob], ps = (j && j.pieces) || {};
  if (it.optyShape) {
    const k = Object.keys(ps).find(x => ps[x] && String(ps[x].shape || '') === String(it.optyShape));
    if (k != null) return it.optyJob + '_' + k;
  }
  if (it.optyPos == null || it.optyPos === '') return '';
  return it.optyJob + '_' + it.optyPos;
}

//  opts: { batches: {no: batch}, orders: [order], jobs: {job: {pieces}}, kind: 'paint'|'cnc', now, days, track: {key:{sentAt,backAt}} }
//  → [{ key, no, row, mismatch, orderId, sentAt }] — רק מה שעוד לא חזר, מהחדש לישן
function lgOptyPaintCncRows(opts) {
  const o = opts || {}, kind = o.kind === 'cnc' ? 'cnc' : 'paint';
  const now = Number(o.now) || Date.now(), from = now - (o.days || LG_PC_DAYS) * 86400000;
  const isKind = it => kind === 'cnc' ? lgItemIsCnc(it) : lgItemIsPaint(it);
  const byKey = {}, byId = {};
  (o.orders || []).forEach(ord => {
    if (!ord) return;
    const items = Array.isArray(ord.items) ? ord.items : Object.values(ord.items || {});
    byId[String(ord.id)] = { ord, items };
    items.forEach((it, idx) => { const k = lgPcItemKey(it, o.jobs); if (k) byKey[k] = { ord, it, idx }; });
  });
  const track = o.track || {}, out = [];
  Object.keys(o.batches || {}).forEach(no => {
    const b = o.batches[no];
    if (!b || (Number(b.at) || 0) < from) return;
    const rows = Array.isArray(b.rows) ? b.rows : Object.values(b.rows || {});
    rows.forEach(r => {
      if (!r || r.hidden) return;
      if (kind === 'paint' ? !r.paint : !r.cnc) return;
      const key = String(r.key || r.id || (no + '_' + out.length));
      const t = track[key] || {};
      if (t.backAt) return;
      let link = r.key ? byKey[String(r.key)] : null;
      if (!link && r.orderId != null && byId[String(r.orderId)]) {
        const e = byId[String(r.orderId)], it = e.items[Number(r.idx)];
        if (it) link = { ord: e.ord, it, idx: Number(r.idx) };
      }
      if (link && isKind(link.it)) return;        // במערכת, ובמק"ט הנכון — מוצג בקטע המערכת
      out.push({ key, no: String(b.no || no), row: r, mismatch: !!link, orderId: link ? String(link.ord.id) : '', sentAt: t.sentAt || 0 });
    });
  });
  return out.sort((a, b) => Number(b.no) - Number(a.no));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { lgPcItemKey, lgOptyPaintCncRows, LG_PC_DAYS };
}
