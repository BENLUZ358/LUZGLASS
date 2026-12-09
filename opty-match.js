// ═══════════════════════════════════════════════════════════════════
//  opty-match.js — מחבר חלק מאופטי-ווי (מספר צורה) לפריט אצלנו (בן, 16/11).
//  לקוח + שם סקיצה + מידה. ודאי → נרשם לבד; ספק → "לבדיקה"; אין → "לא נמצא".
//  טהור: דפדפן וגם Node (scripts/test-opty-match.js).
//  אפיון: docs/superpowers/specs/2026-11-16-optyway-shape-link-design.md
// ═══════════════════════════════════════════════════════════════════

//  זוגות שבן נתן (16/11) — שם אצלנו ↔ שם באופטי-ווי. meta/optyClients מוסיף עליהם.
const LG_OPTY_CLIENTS_DEFAULT = [
  { ours: 'א.מ.מראות', opty: 'מאור' },
  { ours: 'נאור חזקיה', opty: 'א.א.פנדה' },
  { ours: 'טום גלאס', opty: 'טום גלס' },
  { ours: 'טום גלאס', opty: 'טום גלאס' },
  { ours: 'אביעד נחום', opty: 'אביעד נחום' },
  { ours: 'מורדי', opty: 'אור המראות' },
  { ours: 'אור המראות', opty: 'אור המראות' },   // כך הלקוח רשום אצלנו בפועל (16/11)
  { ours: 'המקום לאמבט', opty: 'BathPlace' },
  { ours: 'יצחק אביבי', opty: 'אביבי' },
  { ours: 'פלג מקלחונים', opty: 'פלג' },
];
const LG_OPTY_DIM_TOL = 3;          // מ"מ — השרטט מוסיף בדרך כלל 2 (405→407, 1885→1887) ולפעמים 222.1
const LG_OPTY_CLIENT_MAX = 12;      // אופטי-ווי חותך את שם הלקוח אחרי 12 תווים

//  בלי רווחים, גרשיים, נקודות ומקפים; אותיות לטיניות קטנות
const lgOptyNorm = s => String(s || '').toLowerCase().replace(/[\s"'`׳״.\-_/\\,]+/g, '');

//  שורות הטבלה → חלקים עם מספר צורה, מתאריך sinceISO ('YYYY-MM-DD') והלאה
//  זכוכית בלי מספר צורה (מלבן פשוט — אביבי, בן 18/11) נכנסת אם יש לה אופטימיזציה + מיקום (POSPZ);
//  היא מתחברת רק כשזה ודאי (ר' lgOptyMatch), ונשמרת על הפריט כ-optyPos במקום optyShape.
function lgOptyPieces(rows, sinceISO) {
  return (rows || []).filter(r => r && (String(r.SAGOMA || '').trim() || (Number(r.POSPZ) > 0 && String(r.CODCOM || '').trim()))
      && (!sinceISO || String(r.DATACONS || '') >= sinceISO))
    .map(r => ({
      shape: String(r.SAGOMA || '').trim(), pos: Number(r.POSPZ) || 0, client: String(r.CLIENTE || '').trim(), name: String(r.ORDINE || '').trim(),
      w: Number(r.DIMXPZ) || 0, h: Number(r.DIMYPZ) || 0, qty: Math.max(1, Number(r.QTAPZ) || 1),
      note: String(r.NOTE || '').trim(), mat: String(r.COD_MAT_COMP || '').trim(),
      job: String(r.CODCOM || '').trim(), date: String(r.DATACONS || ''),
    }));
}

//  שם לקוח באופטי-ווי → שמות הלקוח אצלנו (מנורמלים) — **רק** לפי הזוגות (בן, 16/11:
//  "תחבר את השמות רק שאמרתי לך" — באופטי-ווי יש הרבה לקוחות שלא במערכת). לקוח שאינו
//  בזוגות → "לא נמצא", ובדף משייכים אותו ידנית (meta/optyClients).
function _lgOptyClientKeys(optyClient, pairs) {
  const n = lgOptyNorm(optyClient); if (!n) return [];
  //  אופטי-ווי חותך אחרי 12 תווים — שם חתוך מתאים לזוג שהשם שלו מתחיל בו
  const cut = String(optyClient).trim().length >= LG_OPTY_CLIENT_MAX;
  const keys = [...new Set((pairs || []).filter(p => { const o = lgOptyNorm(p.opty); return o === n || (cut && o.startsWith(n)); })
    .map(p => lgOptyNorm(p.ours)))];
  //  לא בזוגות — השם עצמו (בן, 9/12: AV ↔ 'A.V גלאס מקלחונים', 'ערן נאור' ↔ 'ערן נאור' לא חוברו ולא הגיעו לניחוש).
  //  רק לקוח שהשם שלו אצלנו מתחיל בשם שבאופטי-ווי, ורק עם שם סקיצה תואם (ר' direct ב-lgOptyMatch) — לקוח שלא אצלנו לא יתאים לכלום.
  if (!keys.length && n.length >= 2) keys.direct = [n];
  return keys;
}

//  שם סקיצה: שווה אחרי ניקוי, או (מספר של 4+ ספרות) סוף מספר ה-PO (אביבי)
//  וגם (16/11, נתונים אמיתיים): השם אצלנו ארוך יותר — 'מאיה' ↔ 'מאיה פיין', 'זבולון 2' ↔ 'זבולון 1/2/3'
function _lgOptyNameOk(pieceName, sketchName) {
  const a = lgOptyNorm(pieceName), b = lgOptyNorm(sketchName);
  if (!a || !b) return false;
  if (a === b) return true;
  if (/^\d+$/.test(a)) return a.length >= 4 && b.replace(/\D/g, '').endsWith(a);
  const base = a.replace(/\d+$/, ''), n = a.slice(base.length);
  if (base.length < 2 || !b.startsWith(base)) return false;
  //  'אריאל 2' ≠ 'אריאל 1' — מספר באופטי-ווי חייב להופיע בשם אצלנו אם יש בו מספרים ('זבולון 1/2/3' ✓)
  const ours = String(sketchName).match(/\d+/g);
  return !n || !ours || ours.includes(n) || b.slice(base.length).replace(/\D/g, '').includes(n);
}

//  שיפוע: p.cw/p.ch = המידה אחרי קו החיתוך (lgOptyCutSize ב-opty-shape.js — הדף מוסיף מהשרטוט)
const _lgOptyDimFit = (w, h, pw, ph, t) => (Math.abs(w - pw) <= t && Math.abs(h - ph) <= t) || (Math.abs(w - ph) <= t && Math.abs(h - pw) <= t);
//  המידה של אופטי-ווי, או המידה אחרי השיפוע (p.cw/p.ch — הדף מוסיף מהשרטוט)
const _lgOptyDimOk = (p, it) => {
  const w = Number(it.w) || 0, h = Number(it.h) || 0, t = LG_OPTY_DIM_TOL;
  return _lgOptyDimFit(w, h, p.w, p.h, t) || (p.cw > 0 && p.ch > 0 && _lgOptyDimFit(w, h, p.cw, p.ch, t));
};

//  pieces × orders → { auto:[{shape,job,orderId,idx}], review:[{piece,cands:[{orderId,idx}]}], notFound:[piece], already:[piece] }
//  orders: [{id, orderClient, sketchName, items:[{w,h,optyShape?}]}] — הקורא כבר סינן לפי תאריך.
function lgOptyMatch(pieces, orders, pairs) {
  const allPairs = LG_OPTY_CLIENTS_DEFAULT.concat(pairs || []);
  const out = { auto: [], review: [], notFound: [], already: [] };
  const taken = new Set();                                    // 'orderId#idx' שכבר קיבל צורה בריצה הזו
  const rows = [];                                             // כל הפריטים, עם מפתח לקוח
  (orders || []).forEach(o => {
    const items = Array.isArray(o.items) ? o.items : Object.values(o.items || {});
    items.forEach((it, idx) => it && rows.push({ o, it, idx, key: o.id + '#' + idx, client: lgOptyNorm(o.orderClient || o.client) }));
  });
  const shapeAt = new Map(rows.filter(r => r.it.optyShape).map(r => [String(r.it.optyShape), r.key]));
  const posAt = new Set(rows.filter(r => r.it.optyPos && r.it.optyJob).map(r => r.it.optyJob + '#' + r.it.optyPos));
  const free = r => !r.it.optyShape && !r.it.optyPos && !taken.has(r.key);   // פריט שעוד לא חובר לשום דבר

  //  קבוצה = אותו לקוח+שם+מידה; שתי צורות שונות באותה מידה מתחלקות בין השורות לפי הסדר
  const groups = new Map();
  (pieces || []).forEach(p => {
    if (p.shape ? shapeAt.has(p.shape) : posAt.has(p.job + '#' + p.pos)) { out.already.push(p); return; }
    const k = [p.shape ? '' : 'nos', lgOptyNorm(p.client), lgOptyNorm(p.name), Math.round(Math.min(p.w, p.h)), Math.round(Math.max(p.w, p.h))].join('|');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  });

  groups.forEach(list => {
    const p0 = list[0];
    const ck = _lgOptyClientKeys(p0.client, allPairs), direct = !!ck.direct, keys = direct ? ck.direct : ck;
    //  השם אצלנו מתחיל בשם שבזוג — 'פלג מקלחונים בע"מ', 'טום גלאס  25701384'
    const sameClientSize = rows.filter(r => keys.some(k => r.client.startsWith(k)) && free(r) && _lgOptyDimOk(p0, r.it));
    //  שם תואם = שם הסקיצה, או מספר ההזמנה שלנו כתוב באופטי-ווי (L1281 — בן: מעכשיו נרשם שם)
    const nameOk = r => _lgOptyNameOk(p0.name, r.o.sketchName || r.o.type)
      || (!!r.o.orderNum && lgOptyNorm(p0.name).replace(/\s/g, '') === lgOptyNorm(r.o.orderNum).replace(/\s/g, ''));
    const named = p0.name ? sameClientSize.filter(nameOk) : [];
    const units = list.reduce((s, p) => s + p.qty, 0);
    if (named.length && named.length === units && new Set(named.map(r => r.o.id)).size === 1) {
      let i = 0;                                                // מספיק שורות, כולן מאותה הזמנה → ודאי
      list.forEach(p => { for (let q = 0; q < p.qty; q++, i++) {
        const r = named[i]; taken.add(r.key);
        out.auto.push(p.shape ? { shape: p.shape, job: p.job, orderId: r.o.id, idx: r.idx } : { shape: '', pos: p.pos, job: p.job, orderId: r.o.id, idx: r.idx });
      } });
      return;
    }
    if (!p0.shape) return;     //  בלי מספר צורה — רק ודאי; לא נכנס ל"לבדיקה"/"לא נמצא" (שם הכל לפי מספר צורה)
    //  שם תואם אבל המידה רחוקה (השרטט שינה, 717→739) → לבדיקה עם כל הפריטים של אותה הזמנה
    const nameOnly = !named.length && p0.name ? rows.filter(r => keys.some(k => r.client.startsWith(k)) && free(r)
      && nameOk(r)) : [];
    //  לפי השם עצמו (לא בזוגות) — רק כשגם שם הסקיצה תואם; לפי מידה בלבד זה ניחוש רחוק מדי
    const cands = (named.length ? named : nameOnly.length ? nameOnly : direct ? [] : sameClientSize).map(r => ({ orderId: r.o.id, idx: r.idx }));
    const by = named.length || nameOnly.length ? 'name' : 'size';      // 'size' = רק לקוח+מידה, ההזמנה לא ידועה
    list.forEach(p => cands.length ? out.review.push({ piece: p, cands, by }) : out.notFound.push(p));
  });
  return out;
}

//  "לבדיקה" שהשם תאם (by:'name') וכל המועמדים שלו באותה הזמנה → ידוע של איזו הזמנה, רק לא לאיזה פריט (שני פריטים באותה
//  מידה וכו'). נשמר על ההזמנה (meta/optyPending/<orderId>/<shape>) ומחובר ביד בחיסום (בן, 16/11).
function lgOptyPendingByOrder(review) {
  const out = {};
  (review || []).forEach(v => {
    const ids = [...new Set((v.cands || []).map(c => c.orderId))];
    if (ids.length !== 1 || v.by !== 'name' || !v.piece || !v.piece.shape) return;
    const p = v.piece;
    //  שיפוע → המידה אחרי החיתוך, כדי שה-✓ בחיסום יתאים לפריט שלנו
    const cut = p.cw > 0 && p.ch > 0;
    (out[ids[0]] = out[ids[0]] || {})[p.shape] = { shape: String(p.shape), job: String(p.job || ''), w: Number(cut ? p.cw : p.w) || 0, h: Number(cut ? p.ch : p.h) || 0,
      qty: Number(p.qty) || 1, name: String(p.name || ''), note: String(p.note || '') };
  });
  return out;
}

//  ניחוש (בן, 8/12: "תחבר כל מה שאתה חושב, ומה שלא בטוח — אזהרה כשמדפיסים מדבקה לחיתוך מחדש").
//  waits: [{ shape, job, w, h, qty, cands:[{orderId,idx}] }] — הזמנה ידועה (pend) קודם, ואז הלא ידועים (rev).
//  לכל צורה: הזכוכיות הפנויות מבין המועמדים, המידה המתאימה (±3) קודם ואז הקרובה ביותר; עד qty יחידות.
//  זכוכית שרחוקה ביותר מ-LG_OPTY_GUESS_MAX מ"מ בצלע — לא מנחשים (נשארת ב"לחיבור").
//  orders: [{ id, items:[{w,h,optyShape?,optyPos?}] }] → [{ shape, job, orderId, idx, fit }] + left (צורות שנשארו)
const LG_OPTY_GUESS_MAX = 60;
function lgOptyGuessLinks(waits, orders) {
  const byId = {}; (orders || []).forEach(o => { if (o && o.id) byId[o.id] = Array.isArray(o.items) ? o.items : Object.values(o.items || {}); });
  const taken = new Set(), out = [], left = [];
  const t = LG_OPTY_DIM_TOL;
  const diff = (p, it) => { const w = Number(it.w) || 0, h = Number(it.h) || 0, a = Number(p.w) || 0, b = Number(p.h) || 0;
    return Math.min(Math.max(Math.abs(w - a), Math.abs(h - b)), Math.max(Math.abs(w - b), Math.abs(h - a))); };
  const sum = (p, it) => { const w = Number(it.w) || 0, h = Number(it.h) || 0, a = Number(p.w) || 0, b = Number(p.h) || 0;
    return Math.min(Math.abs(w - a) + Math.abs(h - b), Math.abs(w - b) + Math.abs(h - a)); };
  //  מי שהמידה שלו מתאימה בדיוק — קודם, כדי שלא "ייקח" לו מישהו קרוב פחות
  const best = p => Math.min(Infinity, ...(p.cands || []).map(c => { const it = (byId[c.orderId] || [])[c.idx]; return it ? diff(p, it) : Infinity; }));
  (waits || []).map((p, i) => ({ p, i, d: best(p) })).sort((a, b) => a.d - b.d || a.i - b.i).forEach(({ p }) => {
    const seen = new Set();
    const opts = (p.cands || []).map(c => ({ c, it: (byId[c.orderId] || [])[c.idx] }))
      .filter(x => { const k = x.c.orderId + '#' + x.c.idx; if (seen.has(k)) return false; seen.add(k);
        return x.it && !x.it.optyShape && !x.it.optyPos && !taken.has(k) && Number(x.it.w) > 0 && Number(x.it.h) > 0 && diff(p, x.it) <= LG_OPTY_GUESS_MAX; })
      .sort((a, b) => sum(p, a.it) - sum(p, b.it));
    const n = Math.max(1, Number(p.qty) || 1), got = opts.slice(0, n);
    got.forEach(x => { taken.add(x.c.orderId + '#' + x.c.idx); out.push({ shape: String(p.shape), job: String(p.job || ''), orderId: x.c.orderId, idx: x.c.idx, fit: diff(p, x.it) <= t }); });
    if (got.length < n) left.push(String(p.shape));
  });
  return { links: out, left };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { LG_OPTY_CLIENTS_DEFAULT, lgOptyNorm, lgOptyPieces, lgOptyMatch, lgOptyPendingByOrder, lgOptyGuessLinks, LG_OPTY_GUESS_MAX };
}
