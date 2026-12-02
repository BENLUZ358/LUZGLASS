// ═══════════════════════════════════════════════════════════════════
//  api/_agent-okev.js — עוקב: מציאת הזמנה ונוסח תשובה ללקוח.
//
//  עוזר משותף, לא route (קידומת _ מונעת מ-Vercel להפוך אותו לנתיב).
//  טהור: בלי DB ובלי שליחה. מקבל רשימת הזמנות של הלקוח ומחזיר החלטה / טקסט.
//  בשלב הצללית (shadow) שום דבר מכאן לא יוצא ללקוח.
// ═══════════════════════════════════════════════════════════════════

// stage → מה אומרים ללקוח
const OKEV_STATUS_TEXT = {
  '': 'קיבלנו, ההזמנה בבדיקה',
  pending: 'קיבלנו, ההזמנה בבדיקה',
  chash: 'ההזמנה בהכנה',
  drafter: 'ההזמנה בהכנה',
  opty: 'ההזמנה בהכנה',
  workday: 'ההזמנה בייצור',
  chisum: 'ההזמנה בחיסום',
  paint: 'ההזמנה בצבע',
  graphic: 'ההזמנה בגרפיקה',
  delivery: 'מוכן, יוצא אליך במשלוח',
  done: 'מוכן, אפשר לבוא לאסוף',
  collected: 'ההזמנה כבר נאספה',
};

const AGENT_MENU_TEXT = [
  "הצ'אט הזה מיועד לעבודה בלבד. אפשר:",
  '1. לבדוק איפה הזמנה',
  '2. לבטל או לשנות הזמנה',
  '3. לקבל חשבונית או סקיצה',
  '4. לקבל הצעת מחיר',
  '5. לשלוח הזמנה חדשה',
  'לכל דבר אחר — כתבו כאן ונחזור אליך בהקדם',
].join('\n');

//  איך שולחים הזמנה בטקסט (בן, 13/11): רק ללקוח שמסומן ב"הזמנות מטקסט חופשי"
//  וכותב בצ'אט פרטי — שם הטקסט באמת נקלט כהזמנה. אחרת — שאלה לבן.
const KOLET_HOWTO_TEXT = [
  'אפשר לשלוח הזמנה בטקסט. שורה לכל זכוכית: סוג, עובי, רוחב על גובה בס"מ, וכמות.',
  'לדוגמה:',
  'מראה 5 80 על 60 X2',
  'ההזמנה תיקלט אוטומטית.',
].join('\n');

// ביטול/שינוי מותר רק לפני שההזמנה נכנסה לייצור
const CHANGEABLE = ['', 'pending', 'chash', 'drafter', 'opty'];

// ── נחתך (בן, 17/11): חותמת מאופטי-ווי על הפריט — items[k].optyCut = { at: יום עבודה, job, marked?, undone? }
//    נחתך = לא בוטל, והיום שלו עבר או שהלוח סומן "נחתך". total = פריטים שמחוברים לאופטי-ווי (optyJob).
function _ilToday(now) {
  const p = {};
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(now == null ? Date.now() : now)).forEach(x => { p[x.type] = x.value; });
  return `${p.year}-${p.month}-${p.day}`;
}
function lgOkevCutInfo(order, todayIso) {
  const today = todayIso || _ilToday();
  const items = Object.values((order && order.items) || {}).filter(it => it && it.optyJob);
  const cut = items.filter(it => { const c = it.optyCut; return c && !c.undone && c.at && (c.marked || c.at < today); }).length;
  return { cut, total: items.length };
}
function lgOkevCanChange(order, todayIso) {
  if (!CHANGEABLE.includes(String((order && order.stage) || ''))) return false;
  return lgOkevCutInfo(order, todayIso).cut === 0;    // זכוכית כבר נחתכה → מאוחר מדי, גם אם השלב עוד מוקדם
}

// הזמנה "פתוחה": לא נאספה, לא בוטלה על ידי הסוכן, ולא תמונה שבן סימן כדוגמה (שיפור 1, 11/11)
const isOpen = o => o.stage !== 'collected' && !o.agentCancelled && !o.isSample && !o.sqDeletedAt;

// ── נרמול הפניה: רווחים, גרש/גרשיים, אותיות קטנות ──
const normRef = s => String(s == null ? '' : s).toLowerCase().replace(/[\s'"`׳״‘’“”]/g, '');
// מספר הזמנה → ספרות בלבד אם זה L+ספרות או ספרות; אחרת ''
const digitsOf = s => { const m = normRef(s).replace(/^l/, ''); return /^\d+$/.test(m) ? m : ''; };

// ⚠️ מספר: התאמה מדויקת בספרות (123 לא מתאים ל-1234).
//    טקסט: שם הסקיצה, equal או includes, ורק מ-2 תווים ומעלה.
function refMatches(order, ref) {
  const n = normRef(ref);
  if (!n) return false;
  const d = digitsOf(ref);
  if (d) return digitsOf(order.orderNum) === d || digitsOf(order.refNum) === d;
  if (n.length < 2) return false;
  const sk = normRef(order.sketchName);
  return !!sk && (sk === n || sk.includes(n));
}

const verdict = (orders, via) => ({ match: orders.length === 1 ? 'one' : orders.length ? 'many' : 'none', orders, via: orders.length ? via : '' });

// quoted גובר על ref, ref גובר על "הפתוחה היחידה"
function lgOkevFind(orders, q) {
  orders = orders || []; q = q || {};
  if (q.quotedId) {
    // התאמה לפי ההודעה שהלקוח ציטט — בלי קשר לשלב או לפתיחות.
    // ציטוט שלא שייך לאף הזמנה שלו (סתם הודעה בצ'אט) → ממשיכים ל-ref ואז לפתוחות
    const hit = orders.filter(o => o.waMessageId === q.quotedId);
    if (hit.length) return verdict(hit, 'quoted');
    // ציטוט של תמונה שאוחדה כצרופה (בן, 10/11) → ההזמנה הראשית
    const att = require('./_order-attachments').lgAttFindByMsg(orders, q.quotedId);
    const main = att && orders.find(o => o.id === att.orderId);
    if (main) return verdict([main], 'quoted');
  }
  if (normRef(q.ref)) {
    // קודם בין הפתוחות; אם אין, גם הזמנה שכבר נאספה (כדי לענות "כבר נאספה")
    const alive = orders.filter(o => !o.agentCancelled);
    let hit = alive.filter(o => isOpen(o) && refMatches(o, q.ref));
    if (!hit.length) hit = alive.filter(o => refMatches(o, q.ref));
    return verdict(hit, 'ref');
  }
  return verdict(orders.filter(isOpen), 'open');
}

// ללקוח מדברים בשם הסקיצה שלו (הוא לא מכיר את מספר ההזמנה של המערכת); בלי שם סקיצה → מספר ההזמנה (בן, 12/11)
const label = o => o.sketchName ? 'סקיצה ' + o.sketchName : 'הזמנה ' + (o.orderNum || o.refNum || '');
const NOT_FOUND = 'לא מצאתי את ההזמנה. אפשר לכתוב את שם הסקיצה?';

// ── נוסחים קבועים של שלב 2 (הסוכנים עונים בפועל) ──
const AGENT_HANDOFF_TEXT = 'העברנו לשאול, הוא יחזור אליך';
const CANCEL_DONE_TEXT = 'ההזמנה בוטלה';
const CANCEL_KEPT_TEXT = 'בסדר, ההזמנה ממשיכה';
// ההזמנה כבר בייצור — גם כשהביטול נדחה בזמן הביצוע (too-late)
const lgOkevTooLate = o => label(o) + ' כבר בייצור ואי אפשר לבטל או לשנות אותה';
// הודעה לשאול על שינוי: "שינוי בהזמנה L1003 (מטבח) של כהן: <טקסט>"
const lgOkevChangeStaffText = (o, who, text) => 'שינוי בהזמנה ' + (o.orderNum || o.refNum || '')
  + (o.sketchName ? ' (' + o.sketchName + ')' : '') + ' של ' + who + ': ' + text;

// ── הודעות לשאול (תיקונים סופיים 3, 4): שם השלב כפי שאומרים אותו ──
const OKEV_STAGE_NAME = { '': 'תור סקיצות', pending: 'תור סקיצות', chash: 'שרטוט', drafter: 'שרטוט', opty: 'OptyWay',
  workday: 'ייצור', chisum: 'חיסום', paint: 'צבע', graphic: 'גרפיקה', delivery: 'משלוח', done: 'מוכן לאיסוף', collected: 'נאסף' };
const lgOkevStageName = st => OKEV_STAGE_NAME[String(st == null ? '' : st)] || String(st);
const _numSk = o => (o.orderNum || o.refNum || '') + (o.sketchName ? ' (' + o.sketchName + ')' : '');
// "כהן ביקש לבטל את הזמנה L1001 (מטבח) — כבר בשלב ייצור" (spec §2: "ומעדכן את שאול")
const lgOkevTooLateStaffText = (o, who, intent) => who + ' ביקש ' + (intent === 'change' ? 'לשנות' : 'לבטל')
  + ' את הזמנה ' + _numSk(o) + ' — כבר בשלב ' + lgOkevStageName(o.stage);
// "בוטלה הזמנה L1004 (אמבטיה) של כהן — הייתה בשלב שרטוט"
const lgOkevCancelledStaffText = (o, who, stage) => 'בוטלה הזמנה ' + _numSk(o) + ' של ' + who + ' — הייתה בשלב ' + lgOkevStageName(stage);

function lgOkevReply(intent, found, todayIso) {
  if (!found || found.match === 'none') return NOT_FOUND;
  if (found.match === 'many') {
    return 'על איזו הזמנה מדובר?\n' + found.orders.map((o, i) =>
      (i + 1) + '. ' + label(o)
      // שתי הזמנות עם אותו שם סקיצה → מספר ההזמנה בסוגריים, כדי שאפשר יהיה להבדיל
      + (o.sketchName && found.orders.some(x => x !== o && x.sketchName === o.sketchName)
        ? ' (' + (o.orderNum || o.refNum || '') + ')' : '')).join('\n');
  }
  const o = found.orders[0];
  if (intent === 'status') {
    const st = String(o.stage || '');
    if (CHANGEABLE.includes(st)) {
      const c = lgOkevCutInfo(o, todayIso);
      if (c.cut && c.cut === c.total) return label(o) + ': הזכוכיות נחתכו, ההזמנה בייצור';
      if (c.cut) return label(o) + ': חלק מהזכוכיות כבר נחתכו, ההזמנה בייצור';
    }
    return label(o) + ': ' + (OKEV_STATUS_TEXT[st] || OKEV_STATUS_TEXT['']);
  }
  if (!lgOkevCanChange(o, todayIso)) return lgOkevTooLate(o);
  if (intent === 'cancel') return 'בטוח לבטל את ' + label(o) + '?';
  // שינוי: לברר אם זה כל הסקיצה או זכוכית אחת (בן, 12/11)
  if (intent === 'change') return 'מה לשנות ב' + label(o) + '? כל הסקיצה, או זכוכית מסוימת? אם זכוכית מסוימת — כתוב את המידה שלה.';
  return NOT_FOUND;
}

// ── ניתוב לפי כוונה. לא מקושר → שאול; אדם עונה עכשיו → שקט ──
function lgOkevRoute(p) {
  const { intent, isGroup, linked, humanQuiet, ref } = p || {};
  if (!linked) return 'shaul';
  if (humanQuiet) return 'silent-human';
  switch (intent) {
    case 'status': case 'cancel': case 'change': return 'okev';
    case 'order': return 'kolet';
    case 'document': return 'archive';
    case 'quote': return 'quote';
    case 'price': return 'price';
    case 'chitchat': return isGroup ? 'ignore' : 'menu';
    case 'thanks': return 'none';
    //  איך שולחים הזמנה בטקסט (בן, 13/11) — של הקולט
    case 'howto': return 'kolet-howto';
    //  תלונה: עם הפניה להזמנה — עוקב ההזמנות (עובדות), בלי — המרכזן
    case 'complaint': return String(ref || '').trim() ? 'okev' : 'complaint';
    default: return 'shaul';
  }
}

module.exports = { lgOkevCutInfo, OKEV_STATUS_TEXT, AGENT_MENU_TEXT, KOLET_HOWTO_TEXT, AGENT_HANDOFF_TEXT, CANCEL_DONE_TEXT, CANCEL_KEPT_TEXT, NOT_FOUND,
                   lgOkevCanChange, lgOkevFind, lgOkevReply, lgOkevRoute, lgOkevTooLate, lgOkevChangeStaffText,
                   lgOkevStageName, lgOkevTooLateStaffText, lgOkevCancelledStaffText };
