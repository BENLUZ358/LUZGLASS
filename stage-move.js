//  העברת שלבים בחלון ההזמנה בלוח (בן, 2/12): "מרגיש לי לא נוח" — רשימה נפתחת אחת של 9 סטטוסים,
//  ו"ירד לביצוע" לא הכניס לתחנת הבדיקה. כאן: שורת שלבים, כפתור "לתחנת הבדיקה", ואזהרה
//  כשזכוכית "בלי חיסום" יצאה בדוח חיסום באופטי-ווי (L1503 עוז, L1487-1 יניב — 2/12).
//  פונקציות טהורות בלבד; admin.html מחבר אותן ל-Firebase.

//  שורת השלבים. 'chash'/'drafter' = שרטט, 'pending'/'' = ממתין
const LG_STAGE_STRIP = [
  { st: 'pending',   he: 'ממתין',     of: ['', 'pending'] },
  { st: 'drafter',   he: 'שרטט',      of: ['chash', 'drafter'] },
  { st: 'opty',      he: 'אופטי-ווי', of: ['opty'] },
  { st: 'workday',   he: 'יום עבודה', of: ['workday'] },
  { st: 'chisum',    he: 'חיסום',     of: ['chisum'] },
  { st: 'paint',     he: 'צבע',       of: ['paint'] },
  { st: 'graphic',   he: 'גרפיקה',    of: ['graphic'] },
  { st: 'delivery',  he: 'הובלה',     of: ['delivery'] },
  { st: 'done',      he: 'מוכן',      of: ['done'] },
  { st: 'collected', he: 'נאסף',      of: ['collected'] },
];
function lgStageStripIndex(stage) {
  const s = String(stage || '');
  return LG_STAGE_STRIP.findIndex(x => x.of.includes(s));
}

const _smItems = o => (Array.isArray(o && o.items) ? o.items : Object.values((o && o.items) || {}));

//  מלוטש → מחוסם: אותו מק"ט עם H (8CM→8CMH, 6PM→6PMH) — רק אם קיים בקטלוג.
//  → [{ idx, from, to, name }] ; זכוכית בלי מק"ט מחוסם בקטלוג — to = '' (רק מסמנים חיסום)
function lgToChisumPlan(o, catalog) {
  const cat = catalog || {};
  const out = [];
  _smItems(o).forEach((it, idx) => {
    if (!it || it.chisum || it.triplex) return;
    const from = String(it.sku || ''), cand = from && !/H/.test(from) ? from.replace(/M$/, 'MH') : '';
    const to = cand && cand !== from && cat[cand] ? cand : '';
    const name = String(it.name || '').replace('מלוטש', 'מחוסם');
    out.push({ idx, from, to, name: name !== it.name ? name : (to && cat[to] && cat[to].name) || it.name || '' });
  });
  return out;
}

//  זכוכית "בלי חיסום" שיצאה בדוח חיסום באופטי-ווי → [{ idx, no }]
//  התאמה: מפתח השורה בדוח = "<עבודה>_<מיקום>" (M00522_1); בלי מיקום — אותה עבודה ואותן מידות (±2)
function lgChisumMismatch(o, batches) {
  const its = _smItems(o), out = [];
  const list = Object.values(batches || {}).filter(b => b && b.no);
  its.forEach((it, idx) => {
    if (!it || it.chisum || it.triplex || !it.optyJob) return;
    const key = it.optyPos != null && it.optyPos !== '' ? String(it.optyJob) + '_' + it.optyPos : '';
    const w = Number(it.w) || 0, h = Number(it.h) || 0;
    for (const b of list) {
      const rows = (Array.isArray(b.rows) ? b.rows : Object.values(b.rows || {})).filter(Boolean);
      const hit = rows.find(r => r.chisum && (key ? r.key === key
        : r.job === it.optyJob && ((Math.abs(r.w - w) <= 2 && Math.abs(r.h - h) <= 2) || (Math.abs(r.w - h) <= 2 && Math.abs(r.h - w) <= 2))));
      if (hit) { out.push({ idx, no: String(b.no) }); break; }
    }
  });
  return out;
}

//  ההודעה לפני הובלה / מוכן / נאסף, או '' כשאין סיבה לעצור
function lgChisumWarnText(o, mism) {
  if (!mism || !mism.length) return '';
  const its = _smItems(o);
  const lines = mism.map(m => { const it = its[m.idx] || {}; return '• ' + Math.round(it.w) + '×' + Math.round(it.h) + ' ' + (it.name || '') + ' — בדוח חיסום ' + m.no; });
  return '⚠ הזכוכית הזאת יצאה לחיסום באופטי-ווי, אבל בהזמנה היא "בלי חיסום":\n\n' + lines.join('\n')
    + '\n\nהיא עוד לא חזרה מהחיסום. להמשיך בכל זאת?\n(כדי שתחכה לחיסום — "🔍 לתחנת הבדיקה")';
}

//  מה נכתב להזמנה במעבר לתחנת הבדיקה. plan = lgToChisumPlan אחרי אישור (או [] כשכבר יש חיסום)
//  keepLock = יש כבר חשבונית — לא נוגעים במחיר הנעול
function lgToStationPatch(o, plan, now, keepLock) {
  //  stationManualAt — הועבר ביד: אופטי-ווי בודק שהזכוכית באמת בדוח (lgOptyMissingFromReports)
  const p = { stage: 'workday', status: 'ירד לביצוע', inspectionStatus: 'pending', temperingStatus: 'waiting', scanCollect: null, stationManualAt: now, updatedAt: now };
  let skuChanged = false;
  (plan || []).forEach(x => {
    p['items/' + x.idx + '/chisum'] = true;
    p['items/' + x.idx + '/litush'] = false;
    if (x.to) { p['items/' + x.idx + '/sku'] = x.to; skuChanged = true; }
    if (x.name) p['items/' + x.idx + '/name'] = x.name;
  });
  //  חזרה משלב סופי — המחיר הנעול ויום ההובלה כבר לא נכונים; ננעלים שוב ביציאה מהתחנה
  if (!keepLock && o && (o.pricesLockedAt || o.lockedItems) && (skuChanged || ['delivery', 'done', 'collected'].includes(String(o.stage || '')))) {
    Object.assign(p, { lockedItems: null, pricesLockedAt: null, totalFinal: null });
  }
  if (o && o.deliveryAt) p.deliveryAt = null;
  if (o && o.readyAt) p.readyAt = null;
  return { patch: p, skuChanged };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { LG_STAGE_STRIP, lgStageStripIndex, lgToChisumPlan, lgChisumMismatch, lgChisumWarnText, lgToStationPatch };
}
