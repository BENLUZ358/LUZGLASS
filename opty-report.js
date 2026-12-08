//  ─── דוחות ותעודות (בן, 24/11) ───
//  "דוח" — למעקב שלנו: כל מה שנחתך ביום עבודה והולך לחיסום, לפי לקוח (באופטי-ווי) ושם הזמנה.
//  "תעודה" — למי שמעבד (חיסום: לכבוד עוזי), כמו התעודה של התוכנה הקודמת (מס' 5900): בלי שמות,
//    "חיסום בלבד 8 מ"מ", גובה, רוחב, כמות, שטח (מ"ר) — שורה לכל זכוכית, לפי רוחב מהקטן לגדול.
//  ארבע תעודות נפרדות, כל אחת עם מספר משלה:
//    חיסום — רק מה שרשום "חיסום" בהערה באופטי-ווי (בן, 24/11: "כל עוד לא רשום חיסום, זה לא נכנס")
//    צבע — "צבע <קוד>" בהערה; נמצא גם בחיסום
//    CNC — "CNC" בהערה; בחיסום רק אם רשום גם "חיסום"
//    טריפלקס — "טריפלקס" בהערה; רק בתעודת טריפלקס, לא בחיסום
//  המידות נטו (בלי 2 מ"מ ליטוש) והתאריך המודפס = יום העבודה שאחרי החיתוך (אז זה יוצא) — כמו בתוכנה הקודמת.
//  שמירה: meta/optyReports/<יום>/{ nos/<סוג>, manual/<id>, hide/<key> } · מספור רץ אחד: meta/optyReportSeq
//
//  דוחות ממוספרים (בן, 26/11 — "יום חיתוך" ו"תאריך על הדף" בלבלו את העובדים):
//    "ממתין" = כל מה שנקלט מאופטי-ווי ועוד לא נכנס לשום דוח (+ שורות ידניות, meta/optyRepPending/{manual,hide}).
//    "הוצא דוח" = מספר חדש (meta/optyReportSeq) → meta/optyRepBatches/<no> = { no, at, date, rows, keys, notes }.
//    הדוח לא משתנה אחרי שיצא. התעודות של הדוח (חיסום / צבע / CNC / טריפלקס) — באותו מספר בדיוק (בן: "כדי שנדע מה שייך למה").
//    ימי החיתוך שכבר הודפסו בשיטה הישנה (meta/optyReports/<יום>/nos) — לא חוזרים ל"ממתין".

const LG_REPORT_FIRST_NO = 5901;
const LG_REP_START_DAY = '2026-11-25';    // לפני זה הדוחות יצאו מהתוכנה הקודמת — לא "ממתין"          // המספר האחרון בתוכנה הקודמת: 5900 (בן, 24/11)
const LG_REPORT_HEAD = { name: 'לוז זגגות ומראות האחים בע"מ', id: '513020198' };
const LG_REPORT_KINDS = {
  chisum:  { he: 'חיסום',   item: 'חיסום בלבד', to: 'עוזי' },
  paint:   { he: 'צבע',     item: 'צבע',        to: '' },
  cnc:     { he: 'CNC',     item: 'CNC',        to: '' },
  triplex: { he: 'טריפלקס', item: 'טריפלקס',    to: '' },
};

function _repNoteChisum(note) {
  const f = typeof lgOptyNoteInfo === 'function' ? lgOptyNoteInfo : (typeof require === 'function' ? require('./opty-layout.js').lgOptyNoteInfo : null);
  return f ? f(note).chisum : null;
}
//  מההערה: { triplex: '' | 'טריפלקס' | 'טריפלקס מט', paint: '' | '7016', cnc }
function lgOptyReportProc(note) {
  const t = String(note || '').replace(/\s+/g, ' ').trim();
  const tr = t.match(/טריפלקס(\s*מט)?/), pc = t.match(/צבע\s*([^/]*)/);
  return { triplex: tr ? tr[0].replace(/\s+/g, ' ') : '', paint: pc ? (pc[1].trim() || 'צבע') : '', cnc: /\bCNC\b/i.test(t) };
}

//  מידה נטו, כמו בתעודה 5900 של התוכנה הקודמת, במ"מ שלמים. "רוחב" = Y באופטי-ווי, "גובה" = X.
//  זכוכית שהמידה שלה כוללת את הליטוש (MOLATURA 0 — השרטט הוסיף 2) → פחות 2; MOLATURA > 0 (אופטי-ווי מוסיף לבד) → כמו שהיא.
//  (נבדק 24/11 מול 5900: 39 שורות של החיתוך של 23/11 עם ליטוש 0 → פחות 2, 2 שורות עם ליטוש 2 → כמו שהן)
function lgOptyReportNet(v, grind) { const n = Number(v) || 0; return Math.round(Number(grind) > 0 || n <= 2 ? n : n - 2); }

//  jobs = meta/optyJobs · rep = meta/optyReports/<day> → שורות:
//  { key, src: 'opty'|'manual', client, name, glass, mat, w (רוחב), h (גובה), qty, job, chisum, paint, cnc, triplex, hidden }
//  רק זכוכית שהולכת לאחד מהעיבודים. hidden = שורות שבן הוריד (מוצגות בעמוד עם "החזר", לא בהדפסה)
function lgOptyReportRows(jobs, day, mats, rep) {
  const r = rep || {}, hide = r.hide || {}, rows = [];
  const push = x => { if (x.chisum || x.paint || x.cnc || x.triplex) rows.push(x); };
  Object.values(jobs || {}).filter(j => j && j.day === day).sort((a, b) => String(a.job).localeCompare(String(b.job))).forEach(j => {
    Object.entries(j.pieces || {}).sort((a, b) => Number(a[0]) - Number(b[0])).forEach(([pos, p]) => {
      if (!p) return;
      //  בן, 24/11: "כל עוד לא רשום חיסום, זה לא נכנס לחיסום" — רק ההערה קובעת, לא סוג הזכוכית
      const pr = lgOptyReportProc(p.note), chisum = !pr.triplex && _repNoteChisum(p.note) === true;
      const key = j.job + '_' + pos;
      push({ key, src: 'opty', job: j.job, client: String(p.client || '').trim(), name: String(p.name || '').trim(),
        glass: String(j.matName || j.mat || '').trim(), mat: String(j.mat || ''), w: lgOptyReportNet(p.h, p.grind), h: lgOptyReportNet(p.w, p.grind), qty: Number(p.qty) || 1,
        //  ow/oh = המלבן הכללי בשיפוע (בן, 8/12) — רק למדבקת שבר; w/h = המידה הסופית
        ...(p.ow ? { ow: lgOptyReportNet(p.oh, p.grind), oh: lgOptyReportNet(p.ow, p.grind) } : {}),
        chisum, paint: pr.paint, cnc: pr.cnc, triplex: pr.triplex, hidden: !!hide[key] });
    });
  });
  //  ידני: kind = chisum | paint | cnc | triplex. צבע ו-CNC נכנסים גם לחיסום, טריפלקס — רק לטריפלקס
  Object.entries(r.manual || {}).sort((a, b) => (Number(a[1] && a[1].at) || 0) - (Number(b[1] && b[1].at) || 0)).forEach(([id, m]) => {
    if (!m) return;
    const k = LG_REPORT_KINDS[m.kind] ? m.kind : 'chisum';
    //  src 'broken' = שבר שיובא מתחנת הבדיקה (בן, 29/11) — orderId/idx כדי לבטל את הסימון אם מוחקים
    push({ key: 'm_' + id, id, src: m.src === 'broken' ? 'broken' : 'manual', orderId: m.orderId || '', idx: m.idx != null ? m.idx : '', client: String(m.client || '').trim(), name: String(m.name || '').trim(),
      glass: String(m.glass || '').trim(), mat: '', w: Number(m.w) || 0, h: Number(m.h) || 0, qty: Number(m.qty) || 1,
      ...(Number(m.ow) > 0 ? { ow: Number(m.ow), oh: Number(m.oh) || 0 } : {}),
      chisum: k === 'chisum' || k === 'paint', paint: k === 'paint' ? (String(m.color || '').trim() || 'צבע') : '', cnc: k === 'cnc', triplex: k === 'triplex' ? 'טריפלקס' : '', hidden: false });
  });
  return rows;
}
//  סימן קטן בדוח (בן, 29/11): "י" = נכנס ידנית, "ש" = שבר. מאופטי-ווי — בלי סימן
function lgOptyRepMark(r) { return r && r.src === 'broken' ? 'שבר' : r && r.src === 'manual' ? 'ידני' : ''; }   // בן 29/11: המילה המלאה, לא אות

//  בן, 29/11: הידני והשברים — אחרונים בדוח, אחרי כל הלקוחות, עם כותרת משלהם (ולקוח שמופיע בשניהם — פעמיים)
const LG_REPORT_EXTRA_TITLE = 'תוספות — ידני ושבר';
function lgOptyReportSections(rows) {
  const main = [], extra = [];
  (rows || []).forEach(r => (lgOptyRepMark(r) ? extra : main).push(r));
  return { main: lgOptyReportByClient(main), extra: lgOptyReportByClient(extra) };
}

//  שבר מהמערכת → סוג הזכוכית כמו באופטי-ווי. "8SMH" → "08S" → "8 mm clear" (mats = { '08S': '8 mm clear', ... } מהעבודות)
//  לא נמצא → '' (בוחרים ביד)
function lgOptyBrokenGlass(item, mats) {
  const it = item || {}, m = mats || {};
  const sku = String(it.sku || '').toUpperCase().match(/^(\d{1,2})([A-Z]+?)(MH|H)?$/);
  const mm = sku ? Number(sku[1]) : Number(it.mm) || 0;
  let code = sku ? sku[2] : '';
  if (!code) { const g = String(it.glass || it.name || ''); code = /קליר/.test(g) ? 'C' : /שקוף/.test(g) ? 'S' : ''; }
  if (!mm || !code) return '';
  return m[String(mm).padStart(2, '0') + code] || '';
}
//  שברים שנבדקו בתחנת הבדיקה ועוד לא נכנסו לדוח כאן. orders = מערך הזמנות. since = מאיזה תאריך מסומן מראש (ISO)
//  loose = workday/csLoose: שבר מדוח בלי הזמנה במערכת (בן, 3/12) — אחרי "✓ נבדק" בתחנה
function lgOptyBrokenToImport(orders, mats, since, loose) {
  const out = [], from = since ? Date.parse(since + 'T00:00:00') : 0;
  Object.entries(loose || {}).forEach(([k, v]) => {
    if (!v || !v.checkedAt || v.optyRepNo) return;
    out.push({ loose: k, orderId: '', idx: '', orderNum: '', client: String(v.client || '').trim(), name: String(v.name || '').trim(), w: Number(v.w) || 0, h: Number(v.h) || 0,
      ...(Number(v.ow) > 0 ? { ow: Number(v.ow), oh: Number(v.oh) || 0 } : {}),
      qty: 1, item: v.shape ? 'צורה ' + v.shape : '', glass: String(v.glass || ''), checkedAt: Number(v.checkedAt) || 0, pre: Number(v.checkedAt) >= from });
  });
  (orders || []).forEach(o => {
    const b = (o && o.brokenChisum) || {};
    Object.keys(b).forEach(k => {
      const v = b[k], idx = Number(k);
      if (!v || !Number.isInteger(idx) || !v.redoCheckedAt || v.returnedAt || v.optyRepNo) return;
      const its = Array.isArray(o.items) ? o.items : Object.values(o.items || {}), it = its[idx] || {};
      out.push({ orderId: String(o.id), idx, orderNum: String(o.orderNum || ''), client: String(o.orderClient || o.businessName || o.client || '').trim(),
        name: String(o.sketchName || '').trim(), w: Number(it.w) || 0, h: Number(it.h) || 0, qty: 1, item: String(it.name || ''),
        glass: lgOptyBrokenGlass(it, mats), checkedAt: Number(v.redoCheckedAt) || 0, pre: Number(v.redoCheckedAt) >= from });
    });
  });
  return out.sort((a, b) => b.checkedAt - a.checkedAt);
}

//  השורות של תעודה אחת (בלי מה שהורד). 'report' = הדוח שלנו = מה שבחיסום; 'report-triplex' = דוח טריפלקס נפרד (בן, 25/11)
const LG_REPORT_OF = { report: 'chisum', 'report-triplex': 'triplex' };
function lgOptyReportFor(rows, kind) {
  const k = LG_REPORT_OF[kind] || kind;
  return (rows || []).filter(r => !r.hidden && r[k]);
}

//  מדבקות לזכוכית שחזרה מהחיסום (בן, 29/11): לפי הדוח, בלי קשר להזמנות במערכת — גם ללקוח שקיים רק באופטי-ווי.
//  לקוחות בדוח: [{ client, units }] לפי סדר הלקוחות של הדוח
//  kind: 'report' (חיסום, ברירת מחדל) | 'paint' — מדבקות צבע (בן, 1/12)
function lgOptyRepLabelClients(rows, kind) {
  const by = {};
  lgOptyReportFor(rows, kind === 'paint' ? 'paint' : 'report').forEach(r => { const c = r.client || 'בלי שם לקוח'; by[c] = (by[c] || 0) + (Number(r.qty) || 1); });
  return Object.keys(by).sort(lgOptyClientCmp).map(c => ({ client: c, units: by[c] }));
}
//  מדבקה לכל יחידה (כמות 3 = 3 מדבקות): שם לקוח, מידה, שם הסקיצה. המידה — הקטנה × הגדולה, כמו במדבקות שהודפסו ב-29/11
//  צבע (בן, 1/12): אותה מדבקה + שורה גדולה של הצבע והעובי ("צבע 7016 · 8 מ"מ")
//  סוג הזכוכית בעברית למדבקה (בן, 7/12: "8AC → בעברית"): השם ששמור בהגדרות (meta/optyMats/<קוד>.he);
//  אין — מתרגמים את האנגלית מאופטי-ווי ("8 mm acid" → "8 חלבי"). בלי "mm".
function lgOptyGlassHe(mat, glass, mats) {
  const m = (mats || {})[String(mat || '')];
  let t = m && m.he ? String(m.he)
    : glass && typeof lgOptyMatHe === 'function' ? lgOptyMatHe(mat, glass) : String(glass || mat || '');
  return t.replace(/(\d)\s*mm(?![a-z])/gi, '$1').replace(/\s+/g, ' ').trim();
}
function lgOptyRepLabels(rows, clients, kind, mats) {
  const want = new Set(clients || []), out = [], paint = kind === 'paint';
  lgOptyReportFor(rows, paint ? 'paint' : 'report').forEach(r => {
    const c = r.client || 'בלי שם לקוח'; if (!want.has(c)) return;
    const a = Math.round(Number(r.w) || 0), b = Math.round(Number(r.h) || 0);
    const l = { title: c, dims: Math.min(a, b) + ' × ' + Math.max(a, b), sketchName: String(r.name || '') };
    if (paint) { const t = lgOptyReportThick(r.mat, r.glass); l.glass = 'צבע' + (r.paint && r.paint !== 'צבע' ? ' ' + r.paint : '') + (t ? ' · ' + t + ' מ"מ' : ''); }
    else { const g = lgOptyGlassHe(r.mat, r.glass, mats); if (g) l.glass = g; }   // סוג הזכוכית, כמו במדבקה מהחיסום (בן, 7/12)
    for (let i = 0, n = Math.max(1, Number(r.qty) || 1); i < n; i++) out.push(Object.assign({}, l));
  });
  return out;
}

//  💥 הוצא שברים מדוח (בן, 3/12): "להיכנס למספר דוח מסוים וללחוץ הוצא שברים — לחפש לפי לקוח ומספרי הזמנה את אותו השייפ".
//  כל זכוכית בדוח + ההזמנה והפריט שלה (אם מחוברת) + מספר הצורה. orders = הזמנות גולמיות { id, orderNum, stage, items, brokenChisum }.
//  שורה מאופטי-ווי (מפתח <עבודה>_<מיקום>) → החתיכה בעבודה → הפריט עם optyJob ואותה צורה (או אותו מיקום, בלי צורה).
//  שורה ידנית / שבר עם orderId+idx → ישר. canBreak = כמו "💥 שבר" בלוח: לא לפני שנחתך, ולא פעמיים.
//  לא מחובר להזמנה (רוב הזכוכית בדוחות, 3/12: ~80%) → direct: גם הוא לתחנת הבדיקה (בן: "כמובן שזה מגיע לתחנת הבדיקה
//  ואז אני מייבא שברים רגיל") — נשמר ב-workday/csLoose/<k>, שם "✓ נבדק", ואז "💥 ייבא שברים שנבדקו".
//  loose = workday/csLoose — שבר שכבר יצא מהשורה הזו (fromKey) ועוד לא נכנס לדוח → לא פעמיים.
function lgOptyRepBreakList(rows, jobs, orders, loose) {
  //  שורה עם כמה יחידות (בן, 3/12: "איציק — 2 פריטים, אני רוצה רק אחד"): כל שבר = יחידה אחת; חסום רק כשכל היחידות כבר שבורות
  const waiting = {};
  Object.values(loose || {}).forEach(m => { if (m && m.fromKey && !m.optyRepNo) waiting[m.fromKey] = (waiting[m.fromKey] || 0) + 1; });
  const byId = {}, byJob = {};
  (orders || []).forEach(o => {
    if (!o || !o.id || o.isTest) return;
    byId[String(o.id)] = o;
    (Array.isArray(o.items) ? o.items : Object.values(o.items || {})).forEach((it, idx) => {
      if (it && it.optyJob) (byJob[it.optyJob] = byJob[it.optyJob] || []).push({ o, idx, it });
    });
  });
  const itemsOf = o => (Array.isArray(o.items) ? o.items : Object.values(o.items || {}));
  return (rows || []).filter(r => r && !r.hidden).map(r => {
    let o = null, idx = null, shape = '', job = '';
    if (r.orderId && r.idx !== '' && r.idx != null && byId[String(r.orderId)]) { o = byId[String(r.orderId)]; idx = Number(r.idx); shape = String((itemsOf(o)[idx] || {}).optyShape || ''); }
    else if (r.src === 'opty' || r.job) {
      const k = String(r.key || ''), cut = k.lastIndexOf('_'), pos = k.slice(cut + 1);
      job = String(r.job || k.slice(0, cut));
      const p = (((jobs || {})[job] || {}).pieces || {})[pos] || {};
      shape = String(p.shape || '');
      const hit = (byJob[job] || []).find(x => shape && String(x.it.optyShape || '') === shape)
        || (byJob[job] || []).find(x => !x.it.optyShape && String(x.it.optyPos == null ? '' : x.it.optyPos) === String(pos));
      if (hit) { o = hit.o; idx = hit.idx; }
    }
    const it = o ? itemsOf(o)[idx] || {} : {};
    if (!job && it.optyJob) job = String(it.optyJob);
    const b = (o && o.brokenChisum && o.brokenChisum[idx]) || null;
    const open = !!(b && !b.returnedAt);
    const early = o && ['', 'pending', 'chash', 'drafter'].includes(String(o.stage || ''));
    const nBroken = o ? 0 : (waiting[String(r.key)] || 0), inPend = !o && nBroken >= Math.max(1, Number(r.qty) || 1);
    const why = !o ? (inPend ? 'כבר רשום כשבר' : '') : open ? 'כבר רשום כשבר' : early ? 'ההזמנה עוד לא נחתכה' : '';
    const kind = r.triplex ? 'triplex' : r.paint ? 'paint' : r.cnc && !r.chisum ? 'cnc' : 'chisum';
    const out = { key: r.key, direct: !o, guess: !!(o && it.optyGuess && it.optyShape), kind, color: r.paint && r.paint !== 'צבע' ? String(r.paint) : '', client: r.client || 'בלי שם לקוח', name: r.name || '', glass: r.glass || '', mat: r.mat || '', w: r.w, h: r.h, ...(r.ow ? { ow: r.ow, oh: r.oh } : {}), qty: Number(r.qty) || 1, src: r.src || '',
      shape, job, orderId: o ? String(o.id) : '', idx: o ? idx : null, orderNum: o ? String(o.orderNum || '') : '', item: String(it.name || ''), open: open || inPend, canBreak: !why, why, nBroken };
    out.txt = [out.client, out.name, out.orderNum, out.shape, out.w + 'x' + out.h, out.h + 'x' + out.w].join(' ').toLowerCase();
    return out;
  });
}

//  מדבקת שבר לזכוכית שהוצאה מדוח (בן, 3/12: "כל לחיצה של שבר — גם ידפיס לי מדבקה שאדע לחתוך את זה")
function lgOptyRepBreakLabel(x, mats) {
  const l = { title: x.client === 'בלי שם לקוח' ? '' : String(x.client || ''), broken: true,
    //  מדבקת שבר = המידה הכללית לחיתוך מחדש (בן, 8/12) — בשיפוע ow/oh, אחרת כמו בשאר
    dims: Math.round(Number(x.ow || x.w) || 0) + ' × ' + Math.round(Number(x.ow ? x.oh : x.h) || 0),
    sketchName: String(x.name || x.item || ''), glass: lgOptyGlassHe(x.mat, x.glass, mats), orderNum: String(x.orderNum || '') };   // בעברית (בן, 7/12)
  if (x.shape) { l.shape = String(x.shape); l.withShape = true; }
  if (x.guess) l.guess = true;     // חיבור לפי ניחוש — "לא בטוח" על המדבקה (בן, 8/12)
  if (x.job) l.job = String(x.job);   // מספר האופטימיזציה (M00498) — בן, 3/12: "שאדע באיזה פריט מדובר באופטי-ווי"
  return l;
}

//  "ממתין לדוח": כל הזכוכית מאופטי-ווי מיום LG_REP_START_DAY שלא נכנסה לדוח (batches) ולא ביום שהודפס בשיטה הישנה (legacy),
//  + השורות הידניות שמחכות. pend = meta/optyRepPending { manual, hide } · batches = meta/optyRepBatches · legacy = meta/optyReports
function lgOptyPendingRows(jobs, mats, pend, batches, legacy) {
  const used = {}, oldDays = {}, p = pend || {};
  Object.values(batches || {}).forEach(b => Object.keys((b && b.keys) || {}).forEach(k => { used[k] = 1; }));
  Object.entries(legacy || {}).forEach(([d, r]) => { if (r && r.nos && Object.keys(r.nos).length) oldDays[d] = 1; });
  const days = [...new Set(Object.values(jobs || {}).map(j => j && j.day).filter(d => d && d >= LG_REP_START_DAY && !oldDays[d]))].sort();
  const rows = [];
  days.forEach(d => lgOptyReportRows(jobs, d, mats, { hide: p.hide }).forEach(r => { if (!used[r.key]) rows.push(Object.assign(r, { day: d })); }));
  lgOptyReportRows({}, '', mats, { manual: p.manual }).forEach(r => { r.hidden = !!(p.hide || {})[r.key]; rows.push(r); });
  return rows;
}
//  ⚠ בחיסום ולא בשום דוח (בן, 2/12): הזמנה שעברה בדרך לא רגילה (הורדה ביד, תיקון מלוטש→מחוסם) —
//  זכוכית לחיסום בתחנה / בחיסום שלא נמצאת בשום דוח ולא בממתין. "לא בדוח" רק אם כל הבדיקות אומרות לא:
//  (1) החיתוך באופטי-ווי (עבודה_מיקום) לא בשום דוח ולא בממתין, (2) אין שורה שסומנה עם ההזמנה והפריט,
//  (3) אין זכוכית באותה מידה לאותו לקוח בדוחות / בממתין (lgOptyRepDupes). שבר בטיפול — לא כאן (יש לו רשימה משלו).
//  opts: { inStation: [orderId], pending: rows, batches, jobs, now, days (45), mats, removed: rows }
//  מפתח שורה בדוח = <עבודה>_<מספר החתיכה באופטי-ווי>. זכוכית מחוברת בצורה (optyShape) → מוצאים את החתיכה בעבודה.
//  המידות באופטי-ווי שונות לפעמים מההזמנה (232×2002 מול 210×2000), ולכן החיבור קודם למידה.
//  רק מה שנחתך מאז שהדוחות התחילו (LG_REP_START_DAY) — לפני כן הדוחות היו ידניים.
//  strict: רק חתיכה שבאמת קיימת בעבודה שנטענה (אחרת '' — לא יודעים, לא מסמנים)
function _lgMissKey(it, jobs, strict) {
  if (!it || !it.optyJob) return '';
  const j = (jobs || {})[it.optyJob], ps = (j && j.pieces) || {};
  if (it.optyShape) { const k = Object.keys(ps).find(x => ps[x] && String(ps[x].shape || '') === String(it.optyShape)); if (k != null) return it.optyJob + '_' + k; }
  if (it.optyPos == null || it.optyPos === '') return '';
  return !strict || ps[it.optyPos] ? it.optyJob + '_' + it.optyPos : '';
}
function lgOptyMissingFromReports(orders, opts) {
  const o = opts || {}, now = Number(o.now) || Date.now(), from = now - (o.days || 45) * 86400000;
  const inSt = new Set((o.inStation || []).map(String)), pend = (o.pending || []).filter(r => r && !r.hidden), bat = o.batches || {};
  const keys = new Set(), oi = new Set();
  const see = r => { if (!r) return; if (r.key) keys.add(String(r.key)); if (r.orderId && r.idx !== '' && r.idx != null) oi.add(String(r.orderId) + '_' + r.idx); };
  pend.forEach(see);
  (o.removed || []).forEach(see);   //  הוסר מדוח בכוונה (בן, 8/12) — לא 'חסר'
  Object.values(bat).forEach(b => { if (b) (Array.isArray(b.rows) ? b.rows : Object.values(b.rows || {})).forEach(see); });
  const out = [];
  (orders || []).forEach(ord => {
    if (!ord || ord.isTest) return;
    const id = String(ord.id || '');
    if (!(inSt.has(id) || (ord.stage === 'chisum' && !ord.chisumArrived))) return;
    if ((Number(ord.createdAt) || now) < from) return;
    if (typeof LG_REP_START_DAY !== 'undefined' && (Number(ord.createdAt) || now) < Date.parse(LG_REP_START_DAY + 'T00:00:00')) return;
    const its = Array.isArray(ord.items) ? ord.items : Object.values(ord.items || {}), brk = ord.brokenChisum || {};
    const client = String(ord.orderClient || ord.businessName || ord.client || '').trim(), name = String(ord.sketchName || '').trim();
    its.forEach((it, idx) => {
      if (!it || !it.chisum || it.optyRepNo) return;
      if (brk[idx] && brk[idx].redoAt) return;
      if (oi.has(id + '_' + idx)) return;
      //  "בטוחים שזה לא בדוח" (בן): זכוכית מחוברת לאופטי-ווי — רק כשהחתיכה נמצאה בעבודה ואינה בשום דוח.
      //  לא מחוברת — רק בהזמנה שהועברה ביד לתחנה (stationManualAt, "🔍 לתחנת הבדיקה"); בלי חיבור המידות לא אמינות
      const k = _lgMissKey(it, o.jobs, true);
      if (it.optyJob) { if (!k || keys.has(k)) return; }
      else if (!ord.stationManualAt) return;
      const w = Number(it.w) || 0, h = Number(it.h) || 0;
      if (lgOptyRepDupes({ client, name, w, h }, pend, bat, now).length) return;
      out.push({ orderId: id, idx, orderNum: String(ord.orderNum || ''), client, name, w, h,
        qty: Math.max(1, Number(it.quantity || it.qty) || 1), item: String(it.name || ''), glass: lgOptyBrokenGlass(it, o.mats) });
    });
  });
  return out;
}
//  סיכום לכרטיס: יחידות, לקוחות, ולכל סוג תעודה — כמה יחידות (0 = אין תעודה כזאת)
//  ─── זכוכית שכבר רשומה (בן, 1/12: דוח 5906 — ויקטורי ורפאל נכנסו אוטומטית וגם ביד ב-5907; השי 3 פעמים;
//  אלעד טנצר בשני חיתוכים). אותה מידה (±5 מ"מ, בכל כיוון) + אותו לקוח (מילה משותפת בשם, בלי מילים כלליות).
const LG_DUP_DAYS = 14, LG_DUP_MM = 5;
const LG_DUP_SKIP = new Set(['גלאס', 'glass', 'זכוכית', 'זכוכיות', 'מקלחונים', 'מקלחוני', 'מקלחון', 'מראות', 'בעמ', 'ובניו', 'בע', 'מ']);
function _lgDupWords(s) {
  return String(s || '').toLowerCase().replace(/["'״׳.\-_/\\,()]/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !LG_DUP_SKIP.has(w));
}
function lgOptyDupSameSize(a, b) {
  const aw = Math.round(Number(a.w) || 0), ah = Math.round(Number(a.h) || 0), bw = Math.round(Number(b.w) || 0), bh = Math.round(Number(b.h) || 0);
  if (!aw || !ah || !bw || !bh) return false;
  const n = (x, y) => Math.abs(x - y) <= LG_DUP_MM;
  return (n(aw, bw) && n(ah, bh)) || (n(aw, bh) && n(ah, bw));
}
//  "רפאל" = "רפאלי", "ויקטורי" = "ויקטורי גלאס", "המקום שי" = "המקום לאמבט / שי".
//  לשתיהן יש שם הזמנה ושונה ("דוד" / "משה") → שתי הזמנות שונות של אותו לקוח, לא אותה זכוכית.
const _lgDupW = (x, y) => x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x)));
function lgOptyDupSameClient(a, b) {
  const A = _lgDupWords(a.client), B = _lgDupWords(b.client);
  const At = _lgDupWords(a.client + ' ' + (a.name || '')), Bt = _lgDupWords(b.client + ' ' + (b.name || ''));
  if (!(A.some(w => Bt.some(v => _lgDupW(w, v))) || B.some(w => At.some(v => _lgDupW(w, v))))) return false;
  //  שם ההזמנה — לפי מילים שלמות (בן, 7/12: "נועם" סומן כ"אבינועם" מדוח 5906). "רועי" = "רועי 1", "נועם" ≠ "אבינועם"
  const na = _lgDupNameWords(a.name), nb = _lgDupNameWords(b.name);
  if (na.length && nb.length) {
    const [s, l] = na.length <= nb.length ? [na, nb] : [nb, na];
    if (!s.every(w => l.some(v => _lgDupW(w, v)))) return false;
  }
  return true;
}
function _lgDupNameWords(s) {
  return String(s || '').toLowerCase().replace(/["'״׳.\-_/\\,()]/g, ' ').split(/\s+/).filter(Boolean);
}
//  row = זכוכית שעומדים להוסיף. pending = הממתין, batches = meta/optyRepBatches. now = לחלון של 14 יום.
//  מחזיר [{ no ('' = ממתין), when, client, name, w, h, glass, src }] — בלי השורה עצמה (לפי key).
function lgOptyRepDupes(row, pending, batches, now) {
  const out = [], from = (Number(now) || Date.now()) - LG_DUP_DAYS * 86400000;
  const hit = (r, no, when) => { if (!r || (row.key && r.key === row.key) || r.hidden) return;
    if (lgOptyDupSameSize(row, r) && lgOptyDupSameClient(row, r))
      out.push({ no: no ? String(no) : '', when: when || '', client: r.client || '', name: r.name || '', w: r.w, h: r.h, glass: r.glass || '', src: r.src || '' }); };
  (pending || []).forEach(r => hit(r, '', ''));
  Object.values(batches || {}).forEach(b => {
    if (!b || !b.no || (Number(b.at) || 0) < from) return;
    (Array.isArray(b.rows) ? b.rows : Object.values(b.rows || {})).forEach(r => hit(r, b.no, b.date || ''));
  });
  return out.sort((x, y) => (Number(y.no) || 1e9) - (Number(x.no) || 1e9));
}
//  לפני "הוצא דוח": שורות בממתין שכבר רשומות בדוח אחר, או כפולות בתוך הממתין כשאחת מהן ידנית / שבר
//  (שתי זכוכיות אוטומטיות באותה מידה לאותו לקוח הן לרוב שתי זכוכיות אמיתיות באותה הזמנה).
function lgOptyRepPendingDupes(pending, batches, now) {
  const rows = (pending || []).filter(r => r && !r.hidden), out = [];
  rows.forEach((r, i) => {
    const inPend = rows.filter((o, j) => j !== i && (r.src !== 'opty' || o.src !== 'opty') && lgOptyDupSameSize(r, o) && lgOptyDupSameClient(r, o));
    const inRep = lgOptyRepDupes(r, [], batches, now);
    if (inPend.length && rows.indexOf(inPend[0]) < i && !inRep.length) return;   // זוג בממתין — פעם אחת
    if (inPend.length || inRep.length) out.push({ row: r, inPend: inPend.length, reps: [...new Set(inRep.map(d => d.no))] });
  });
  return out;
}
//  שורת אזהרה קצרה לבן: "דוח 5907 · ויקטורי · 600×540 (ידני)"
function lgOptyDupLine(d) {
  return (d.no ? 'דוח ' + d.no : 'בממתין') + ' · ' + (d.client || 'בלי שם') + (d.name ? ' / ' + d.name : '') + ' · ' + Math.round(d.w) + '×' + Math.round(d.h)
    + (d.src === 'manual' ? ' (ידני)' : d.src === 'broken' ? ' (שבר)' : '');
}

function lgOptyRepSummary(rows) {
  const live = (rows || []).filter(r => !r.hidden), u = rs => rs.reduce((n, r) => n + (Number(r.qty) || 1), 0);
  const by = {}; Object.keys(LG_REPORT_KINDS).forEach(k => { by[k] = u(lgOptyReportFor(live, k)); });
  return { rows: live.length, units: u(live), clients: new Set(live.map(r => r.client || '')).size, by };
}
//  חיפוש בדוחות ובממתין (בן, 26/11): לקוח, שם הזמנה, סוג זכוכית, מספר אופטימיזציה, מידה.
//  "1885" — רוחב או גובה (±2: נטו מול ברוטו); "550x1885" / "550 1885" — שתי המידות, בכל סדר. כל המילים חייבות להתאים.
function lgOptyRepMatch(r, q) {
  const toks = String(q || '').toLowerCase().replace(/(\d)\s*[×x*]\s*(?=\d)/g, '$1 ').replace(/×/g, ' ').split(/\s+/).filter(Boolean);
  if (!toks.length) return false;
  const txt = [r.client, r.name, r.glass, r.job, r.mat].map(v => String(v || '').toLowerCase()).join(' ');
  const nums = [Number(r.w) || 0, Number(r.h) || 0], used = [false, false];
  return toks.every(t => {
    if (/^\d{2,}$/.test(t)) {
      const n = Number(t), i = nums.findIndex((v, k) => !used[k] && Math.abs(v - n) <= 2);
      if (i >= 0) { used[i] = true; return true; }
      return txt.includes(t);
    }
    return txt.includes(t);
  });
}
//  → [{ no (null = ממתין), b, rows }] — הממתין ראשון, אחר כך מהדוח החדש לישן
function lgOptyRepSearch(q, pending, batches, max) {
  const out = [], cap = max || 150; let n = 0;
  const add = (no, b, rows) => { const hit = rows.filter(r => r && !r.hidden && lgOptyRepMatch(r, q)).slice(0, Math.max(0, cap - n)); if (hit.length) { out.push({ no, b, rows: hit }); n += hit.length; } };
  add(null, null, pending || []);
  Object.values(batches || {}).filter(b => b && b.no).sort((a, b) => Number(b.no) - Number(a.no))
    .forEach(b => add(b.no, b, Array.isArray(b.rows) ? b.rows : Object.values(b.rows || {})));
  return out;
}
//  🔍 חיפוש וסינון בתוך דוח אחד (בן, 8/12): טקסט (לקוח/שם/זכוכית/מידה, כמו lgOptyRepMatch), לקוח, זכוכית, סוג.
//  kind: chisum | paint | cnc | triplex | broken | manual. ריק = הכל.
function lgOptyRepFilter(rows, f) {
  const o = f || {}, q = String(o.q || '').trim();
  return (rows || []).filter(r => r && !r.hidden
    && (!q || lgOptyRepMatch(r, q))
    && (!o.client || (r.client || 'בלי שם לקוח') === o.client)
    && (!o.glass || String(r.glass || '') === o.glass)
    && (!o.kind || (o.kind === 'broken' || o.kind === 'manual' ? r.src === o.kind : !!r[o.kind])));
}
//  מספר התעודה = מספר הדוח. רק בדוחות הישנים (לפני 27/11) לטריפלקס/CNC/צבע היה מספר משלו — שומרים אותו.
function lgOptyBatchNoteNo(b, kind) {
  return (b && b.legacy && b.legacy.nos && b.legacy.nos[kind]) || (b && b.no) || '';
}

//  דוח: [{ client, orders: [{ name, rows }] }] — לפי סדר ההופעה (כמו באופטי-ווי)
//  סדר לקוחות (בן, 26/11): לפי א-ב, אנגלית קודם ("BathPlace", "H.B.GLASS"), אחר כך עברית; "בלי שם לקוח" בסוף
function lgOptyClientCmp(a, b) {
  const grp = s => { s = String(s || '').trim(); if (!s || s === 'בלי שם לקוח') return 2; const L = s.replace(/[^A-Za-z֐-׿]/g, '')[0] || ''; return /[A-Za-z]/.test(L) ? 0 : 1; };   // לפי האות הראשונה
  const ga = grp(a), gb = grp(b);
  if (ga !== gb) return ga - gb;
  return String(a || '').localeCompare(String(b || ''), ga === 0 ? 'en' : 'he', { sensitivity: 'base', numeric: true });
}
function lgOptyReportByClient(rows) {
  const out = [], byC = {};
  (rows || []).forEach(r => {
    const c = r.client || 'בלי שם לקוח';
    if (!byC[c]) { byC[c] = { client: c, orders: [], _o: {} }; out.push(byC[c]); }
    const g = byC[c], n = r.name || '';
    if (!g._o[n]) { g._o[n] = { name: n, rows: [] }; g.orders.push(g._o[n]); }
    g._o[n].rows.push(r);
  });
  return out.sort((x, y) => lgOptyClientCmp(x.client, y.client)).map(g => ({ client: g.client, orders: g.orders }));
}

//  עובי: "08S" → "8" · "10C" → "10" · "03+3S" → "3+3"; בשורה ידנית — המספר הראשון בטקסט ("8 mm clear" → "8")
function lgOptyReportThick(mat, glass) {
  const m = String(mat || '').match(/^(\d{1,2})(\+\d{1,2})?/) || String(glass || '').match(/(\d{1,2})(\s*\+\s*\d{1,2})?/);
  return m ? String(Number(m[1])) + (m[2] ? '+' + Number(m[2].replace(/\D/g, '')) : '') : '';
}
//  תעודה: שורה לכל זכוכית { item: 'חיסום בלבד 8 מ"מ' | 'צבע 7016 8 מ"מ' | ..., w, h, qty, m2 } — לפי השם, ואז לפי רוחב מהקטן לגדול
function lgOptyNoteRows(rows, kind) {
  const K = LG_REPORT_KINDS[kind] || LG_REPORT_KINDS.chisum;
  return lgOptyReportFor(rows, kind).map((r, i) => {
    const t = lgOptyReportThick(r.mat, r.glass);
    const what = kind === 'paint' ? 'צבע' + (r.paint && r.paint !== 'צבע' ? ' ' + r.paint : '') : kind === 'triplex' ? r.triplex || K.item : K.item;
    return { i, t, client: r.client || 'בלי שם לקוח', code: kind === "paint" && r.paint !== "צבע" ? r.paint : "", item: what + ' ' + (t ? t + ' מ"מ' : (r.glass || '')), w: r.w, h: r.h, qty: r.qty,
      m2: Math.round((r.w * r.h * r.qty) / 10000) / 100 };
  }).sort((a, b) => (kind === 'paint' ? lgOptyClientCmp(a.client, b.client) : 0) || (parseFloat(a.t) || 99) - (parseFloat(b.t) || 99) || a.item.localeCompare(b.item) || a.w - b.w || a.i - b.i);
}

const _repEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LG_REPORT_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const LG_REPORT_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
//  "יום שלישי 18 אוגוסט 2026"
function lgOptyReportDate(iso) {
  const d = new Date(String(iso) + 'T12:00:00Z'); if (isNaN(d)) return '';
  return 'יום ' + LG_REPORT_DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + LG_REPORT_MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
}

//  התאריך על הדף = יום העבודה שאחרי החיתוך (תעודה 5900 מ-24/11 = החיתוך של 23/11)
function lgOptyReportOutDay(day) {
  const f = typeof lgOptyWorkAdd === 'function' ? lgOptyWorkAdd : (typeof require === 'function' ? require('./opty-layout.js').lgOptyWorkAdd : null);
  return f && /^\d{4}-\d{2}-\d{2}$/.test(String(day)) ? f(day, 1) : day;
}
//  תעודת טריפלקס (בן, 2/12): זוגות ולא זכוכיות — כמות 2 = זוג אחד. חצי זוג (כמות אי-זוגית) נכתב כ-½
const _repNoteQty = (kind, q) => { if (kind !== 'triplex') return String(q); const n = Number(q) || 0, w = Math.floor(n / 2); return n % 2 ? (w ? w + '½' : '½') : String(w); };
const _repNoteQtyHead = kind => kind === 'triplex' ? 'זוגות' : 'כמות';
//  עמוד הדפסה מלא. kind: 'report' (הדוח שלנו) | chisum | paint | cnc | triplex (תעודות)
function lgOptyReportHtml(kind, rows, day, no, outDay) {
  const printDay = /^\d{4}-\d{2}-\d{2}$/.test(String(outDay || '')) ? outDay : lgOptyReportOutDay(day);   // בן 26/11: אפשר לבחור תאריך אחר
  const e = _repEsc, isNote = !LG_REPORT_OF[kind], repName = kind === 'report-triplex' ? 'דוח טריפלקס' : 'דוח חיסום', H = LG_REPORT_HEAD, K = LG_REPORT_KINDS[kind] || LG_REPORT_KINDS.chisum;
  const title = 'הזמנה מס׳ ' + (no || '—');
  let body = '', cols = '';
  if (isNote) {
    const ns = lgOptyNoteRows(rows, kind), qty = ns.reduce((n, r) => n + r.qty, 0), m2 = ns.reduce((n, r) => n + r.m2, 0);
    cols = '<th>פריט</th><th>גובה</th><th>רוחב</th><th>' + _repNoteQtyHead(kind) + '</th><th>שטח</th>';
    //  תעודת צבע (בן, 1/12): שם הלקוח מעל הזכוכית שלו — כדי לדעת למי כל צבע
    const ch = (r, i) => kind === 'paint' && (!i || ns[i - 1].client !== r.client) ? `<tr class="c"><th colspan="5">${e(r.client)}</th></tr>` : '';
    body = ns.length ? `<tbody>${ns.map((r, i) => ch(r, i) + `<tr${i % 2 ? ' class="z"' : ''}><td class="g">${r.code ? e(r.item).replace(e(r.code), "<bdi dir=\"ltr\">" + e(r.code) + "</bdi>") : e(r.item)}</td><td>${e(r.h)}</td><td>${e(r.w)}</td><td>${e(_repNoteQty(kind, r.qty))}</td><td>${r.m2.toFixed(2)}</td></tr>`).join('')}</tbody>
      <tbody><tr class="t all"><td colspan="3">סה"כ</td><td>${e(_repNoteQty(kind, qty))}</td><td>${m2.toFixed(2)}</td></tr></tbody>` : '';
  } else {
    cols = '<th>פריט</th><th>גובה</th><th>רוחב</th><th>כמות</th>';
    let zi = 0; const row = r => `<tr${zi++ % 2 ? ' class="z"' : ''}><td class="g"><bdi dir="ltr">${e(r.glass)}</bdi>${lgOptyRepMark(r) ? ' <small class="mk">' + lgOptyRepMark(r) + '</small>' : ''}</td><td>${e(r.h)}</td><td>${e(r.w)}</td><td>${e(r.qty)}</td></tr>`;
    const sec = lgOptyReportSections(lgOptyReportFor(rows, kind)), grp = c => `<tbody><tr class="c"><th colspan="4">${e(c.client)}</th></tr>${c.orders.map(o =>
      (o.name ? `<tr class="o"><th colspan="4">${e(o.name)}</th></tr>` : '') + o.rows.map(row).join('')).join('')}</tbody>`;
    body = sec.main.map(grp).join('') + (sec.extra.length ? `<tbody><tr class="x"><th colspan="4">${e(LG_REPORT_EXTRA_TITLE)}</th></tr></tbody>` + sec.extra.map(grp).join('') : '');
  }
  return `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="UTF-8"><title>${isNote ? 'תעודת ' + e(K.he) : repName} ${e(no || '')} · ${e(day)}</title><style>
  @page { size: A4; margin: 12mm 12mm 16mm; @bottom-center { content: "דף " counter(page) " מ-" counter(pages); font: 11px Arial, sans-serif; } }
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact} body{font-family:Arial,"Heebo",sans-serif;color:#111;margin:0;font-size:14px}
  .hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:6px}
  .hd .n{font-size:22px;font-weight:900} .hd .id{font-size:12px}
  .mid{display:grid;grid-template-columns:1fr auto 1fr;align-items:end;margin:12px 0 6px}
  .ttl{font-size:22px;font-weight:700;text-align:center} .ttl small{display:block;font-size:14px;font-weight:400}
  .side{font-size:13px;text-align:left} .side b{display:block;font-style:italic}
  .to{font-size:14px;margin-bottom:6px} .to .blank{display:inline-block;width:60mm;border-bottom:1px solid #111;vertical-align:-2px}
  table{width:100%;border-collapse:collapse} thead th{font-size:12px;font-weight:400;border-bottom:1px solid #111;padding:4px 6px;text-align:center}
  thead th:first-child,td.g{text-align:right} td{padding:4px 6px;text-align:center} tr.z td{background:#dcdcdc}
  tr.c th{font-size:17px;padding:12px 6px 4px;text-align:center} tr.o th{font-size:14px;text-align:center;padding:6px;text-decoration:underline}
  tr.t td{font-weight:700;border-top:2px solid #111;background:#fff!important;font-size:15px} tr.t td:first-child{text-align:right}
  .mk{font-size:14px;font-weight:900;color:#c0392b;margin-right:8px} tr.x th{font-size:17px;color:#c0392b;padding:18px 6px 4px;text-align:center;border-top:2px solid #c0392b} tr{break-inside:avoid} .empty{text-align:center;padding:40px;color:#666}
  </style></head><body>
  <div class="hd"><span class="n">${e(H.name)}</span><span class="id">ע.מ. ${e(H.id)}</span></div>
  <div class="mid"><span></span><div class="ttl">${e(title)}<small>${isNote ? 'תעודת ' + e(K.he) : repName}</small></div><div class="side">${isNote ? '<b>מקור</b>' : ''}${e(lgOptyReportDate(printDay))}</div></div>
  ${isNote ? `<div class="to">לכבוד: ${K.to ? e(K.to) : '<span class="blank"></span>'}</div>` : ''}
  ${body ? `<table><thead><tr>${cols}</tr></thead>${body}</table>` : '<p class="empty">אין זכוכית לתעודה הזאת בדוח הזה</p>'}
  </body></html>`;
}

//  מקור + העתק לתעודה (בן, 1/12: "2 עותקים, אחד מקור ואחד העתק, על 2 צדדים").
//  כל עותק מרופד לזוגי בעמוד ריק, כדי שההעתק יתחיל בדף נפרד בהדפסה דו-צדדית.
function lgOptyNoteCopies(orig, copy, blank) {
  const pad = a => (a.length % 2 ? a.concat([blank]) : a.slice());
  return [pad(orig || []), pad(copy || [])].filter(a => a.length);
}
//  חלון הדפסה מהדפדפן: אותה תעודה פעמיים — השנייה עם "העתק", מדף חדש
function lgOptyNoteHtmlWithCopy(html) {
  const s = String(html), a = s.indexOf('<body>') + 6, b = s.lastIndexOf('</body>');
  if (a < 6 || b < a) return s;
  const body = s.slice(a, b);
  const copy = body.replace('<b>מקור</b>', '<b>העתק</b>');
  return s.slice(0, a) + body + '<div style="break-before:page;page-break-before:always"></div>' + copy + s.slice(b);
}

//  הדפסה ישר ל-Brother (בן, 26/11: "מהאייפון / אייפד — שיישאל ויישלח למדפסת הרגילה")
//  מודל עמודים לציור על קנבס (A4): כותרת בכל עמוד, שורות עם פס כל שנייה, "דף i מ-N".
//  per = כמה יחידות גובה בעמוד (שורה = 1). כותרת לקוח לא נשארת לבד בתחתית עמוד.
function lgOptyReportPrintModel(kind, rows, day, no, outDay, per) {
  const isNote = !LG_REPORT_OF[kind], K = LG_REPORT_KINDS[kind] || LG_REPORT_KINDS.chisum, cap = per || 40;
  const printDay = /^\d{4}-\d{2}-\d{2}$/.test(String(outDay || '')) ? outDay : lgOptyReportOutDay(day);
  const head = { company: LG_REPORT_HEAD.name, id: 'ע.מ. ' + LG_REPORT_HEAD.id, title: 'הזמנה מס׳ ' + (no || '—'),
    sub: isNote ? 'תעודת ' + K.he : (kind === 'report-triplex' ? 'דוח טריפלקס' : 'דוח חיסום'),
    date: lgOptyReportDate(printDay), orig: isNote, to: isNote ? (K.to ? 'לכבוד: ' + K.to : 'לכבוד: ____________') : '' };
  const cols = isNote ? ['פריט', 'גובה', 'רוחב', _repNoteQtyHead(kind), 'שטח'] : ['פריט', 'גובה', 'רוחב', 'כמות'];
  const lines = [];
  if (isNote) {
    const ns = lgOptyNoteRows(rows, kind);
    ns.forEach((r, i) => { if (kind === 'paint' && (!i || ns[i - 1].client !== r.client)) lines.push({ t: 'c', text: r.client }); lines.push({ t: 'r', z: i % 2 === 1, cells: [r.item, String(r.h), String(r.w), _repNoteQty(kind, r.qty), r.m2.toFixed(2)] }); });
    if (ns.length) lines.push({ t: 't', cells: ['סה"כ', '', '', _repNoteQty(kind, ns.reduce((n, r) => n + r.qty, 0)), ns.reduce((n, r) => n + r.m2, 0).toFixed(2)] });
  } else {
    let zi = 0;
    const sec = lgOptyReportSections(lgOptyReportFor(rows, kind));
    const extraAt = sec.main.length;
    sec.main.concat(sec.extra).forEach((c, ci) => {
      if (ci === extraAt) lines.push({ t: 'c', text: LG_REPORT_EXTRA_TITLE, red: true });
      lines.push({ t: 'c', text: String(c.client || '') });
      c.orders.forEach(o => { if (o.name) lines.push({ t: 'o', text: String(o.name) });
        o.rows.forEach(r => lines.push({ t: 'r', z: zi++ % 2 === 1, cells: [String(r.glass || ''), String(r.h), String(r.w), String(r.qty)], mk: lgOptyRepMark(r) })); });
    });
  }
  const H = { c: 1.8, o: 1.3, r: 1, t: 1.5 };
  const pages = [[]]; let used = 0;
  lines.forEach((ln, i) => {
    let need = H[ln.t];
    if (ln.t === 'c' || ln.t === 'o') for (let j = i + 1; j < lines.length && lines[j].t !== 'r'; j++) need += H[lines[j].t];
    if (ln.t === 'c' || ln.t === 'o') need += 1;                     // לפחות שורה אחת אחרי הכותרת
    if (used + need > cap && pages[pages.length - 1].length) { pages.push([]); used = 0; }
    pages[pages.length - 1].push(ln); used += H[ln.t];
  });
  return { head, cols, pages, empty: !lines.length };
}

//  ─── הסרת זכוכית מדוח שכבר יצא (בן, 2/12: "בכל שלב אני יכול להסיר פריטים") ───
//  mode 'back' = חוזרת לממתין ותצא בדוח הבא · 'del' = יורדת לגמרי.
//  אופטי-ווי: back מוחק את keys[key] (ואז lgOptyPendingRows מחזיר אותה), del משאיר את המפתח — לא תחזור.
//  ידני/שבר: back מחזיר שורה ידנית לממתין (pend), del פשוט מוחק. כל הסרה נרשמת ב-removed (מי, מתי, לאן).
//  מחזיר עותק חדש של הדוח, את השורה שהוסרה, ואת השורה לממתין (או null). שורה שלא נמצאה → row null, הדוח כמו שהוא.
function lgOptyBatchRemove(batch, key, mode, meta) {
  const b = JSON.parse(JSON.stringify(batch || {})), m = meta || {};
  const rows = (Array.isArray(b.rows) ? b.rows : Object.values(b.rows || {})).filter(Boolean);
  const i = rows.findIndex(r => r.key === key);
  if (i < 0) return { batch: batch, row: null, pend: null };
  const row = rows.splice(i, 1)[0];
  b.rows = rows; b.keys = b.keys || {};
  const back = mode === 'back';
  if (back || row.src !== 'opty') delete b.keys[key];
  const pend = back && row.src !== 'opty' ? lgOptyRowToPend(row, m) : null;
  b.removed = Object.assign({}, b.removed, { [m.id || ('r' + (m.at || Date.now()))]: { row, mode: back ? 'back' : 'del', at: m.at || Date.now(), by: m.by || '' } });
  return { batch: b, row, pend };
}

//  שורת דוח ידנית/שבר → שורה ידנית בממתין (אותם נתונים). אופטי-ווי לא צריך — היא חוזרת לבד כשהמפתח יורד מהדוח
function lgOptyRowToPend(row, meta) {
  const m = meta || {}, kind = row.triplex ? 'triplex' : row.cnc ? 'cnc' : row.paint ? 'paint' : 'chisum';
  const pend = { w: row.w, h: row.h, qty: Number(row.qty) || 1, glass: row.glass || '', client: row.client || '', name: row.name || '', kind,
    color: row.paint && row.paint !== 'צבע' ? row.paint : '', at: m.at || Date.now(), by: m.by || '' };
  if (Number(row.ow) > 0) Object.assign(pend, { ow: row.ow, oh: row.oh });
  if (row.src === 'broken') Object.assign(pend, { src: 'broken', orderId: row.orderId || '', idx: row.idx != null ? row.idx : '' });
  else if (row.orderId && row.idx !== '' && row.idx != null) Object.assign(pend, { src: 'manual', miss: true, orderId: row.orderId, idx: row.idx });
  return pend;
}
//  ─── 🗑 הוסרו מדוחות (בן, 8/12: "שיימחק לגמרי ולא יפתח חדש, ושיהיה לי בטיוטה מה שביטלתי — להוסיף לדוח מסוים בלחיצה") ───
//  meta/optyRepRemoved/<id> = { row, from, at, by }. החזרה לדוח שיצא: השורה נכנסת לדוח עם אותו מפתח (גם לאותו דוח שממנו הוסרה).
//  מחזיר עותק חדש של הדוח; added=false אם השורה כבר בדוח
function lgOptyRemovedToBatch(batch, row, meta) {
  const b = JSON.parse(JSON.stringify(batch || {})), m = meta || {};
  const rows = (Array.isArray(b.rows) ? b.rows : Object.values(b.rows || {})).filter(Boolean);
  b.keys = b.keys || {};
  if (rows.some(r => r.key === row.key)) { b.rows = rows; b.keys[row.key] = true; return { batch: b, added: false }; }
  rows.push(Object.assign({}, row, { addedAt: m.at || Date.now(), addedBy: m.by || '' }));
  b.rows = rows; b.keys[row.key] = true;
  return { batch: b, added: true };
}
//  רשימת "הוסרו מדוחות" — החדש למעלה
function lgOptyRemovedList(removed) {
  return Object.entries(removed || {}).filter(([, v]) => v && v.row).map(([id, v]) => Object.assign({ id }, v)).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { lgOptyBatchRemove, lgOptyRowToPend, lgOptyRemovedToBatch, lgOptyRemovedList, lgOptyRepDupes, lgOptyRepPendingDupes, lgOptyDupLine, lgOptyDupSameSize, lgOptyDupSameClient, lgOptyNoteCopies, lgOptyNoteHtmlWithCopy, lgOptyReportRows, lgOptyReportProc, lgOptyReportFor, lgOptyReportByClient, lgOptyReportThick, lgOptyNoteRows, lgOptyReportHtml, lgOptyReportDate, lgOptyReportOutDay, lgOptyReportNet, lgOptyReportPrintModel, lgOptyClientCmp, LG_REPORT_FIRST_NO, LG_REPORT_KINDS,
    lgOptyPendingRows, lgOptyRepSummary, lgOptyBatchNoteNo, LG_REP_START_DAY, lgOptyRepMatch, lgOptyRepFilter, lgOptyRepSearch, lgOptyRepLabelClients, lgOptyRepLabels, lgOptyGlassHe, lgOptyRepBreakList, lgOptyRepBreakLabel,
    lgOptyRepMark, lgOptyBrokenGlass, lgOptyBrokenToImport, lgOptyMissingFromReports, lgOptyReportSections, LG_REPORT_EXTRA_TITLE };
}
