// ═══════════════════════════════════════════════════════════════════
//  firebase-db.js  —  LuzGlass · מקור אמת מרכזי
//  גרסה: 2.0
//
//  כיצד להשתמש בכל קובץ HTML:
//  ──────────────────────────────
//  1. הוסף לפני </head>:
//       <script src="https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js"></script>
//       <script src="https://www.gstatic.com/firebasejs/9.23.0/firebase-database-compat.js"></script>
//       <script src="firebase-db.js"></script>
//
//  2. קרא לפונקציות — אל תגע ב-Firebase ישירות.
//
//  פונקציות עיקריות:
//  ─────────────────────────────────────────────
//  updateStage(id, stage)         ← שינוי סטטוס (הפונקציה המרכזית)
//  saveOrder(data)                ← הזמנה חדשה
//  saveSubmission(data)           ← העלאת לקוח
//  updateOrder(id, fields)        ← עדכון שדות
//  deleteOrder(id)                ← מחיקה
//  getAllOrders()                  ← קריאה חד-פעמית
//  listenAllOrders(cb)            ← זמן אמת — דשבורד
//  listenClientOrders(name, cb)   ← זמן אמת — פורטל לקוח
//  getWorkDay() / saveWorkDay()   ← יום עבודה
//  lgTest()                       ← בדיקת חיבור מהקונסול
//
//  כלי מידות (כל המערכת עובדת במ"מ שלמים):
//  ─────────────────────────────────────────────
//  lgParseDimensionInput(str)     ← קלט חופשי → { ok, mm } | { ok:false, error }
//  lgMmToMeterStr(mm)             ← 885 → "0.885"  (לשדות עריכה)
//  lgDimPreviewText(raw)          ← "195" → "195 → 1950 מ"מ"  (תצוגה חיה)
//  lgCalcAreaM2(wMm, hMm)        ← 1900,800 → 1.52  (מ"ר, 3 ספרות)
//  lgFormatMm(mm)                 ← 885 → "885"  (לתצוגה בכרטיסים)
// ═══════════════════════════════════════════════════════════════════

'use strict';

// ─── 1. הגדרת Firebase — ייצור מול בדיקות ───────────────────────────
//
//  שתי סביבות, ואותו קוד בדיוק רץ בשתיהן. הבחירה היא לפי שם המארח, כי
//  לאתר הזה אין שלב בנייה: אין איך להזריק משתנה סביבה לדפדפן, ושני
//  קבצים בשני ענפים היו נפרדים זה מזה תוך שבוע.
//
//  ⚠️ כיוון הסכנה אינו סימטרי, וזה מה שקובע את ברירת המחדל:
//
//    ייצור שמצביע בטעות על בדיקות  → המסך ריק. רועש, מיידי, הפיך.
//    בדיקות שמצביעות בטעות על ייצור → הזמנות בדיקה נכתבות לנתונים
//                                      אמיתיים, בשקט. בלתי הפיך.
//
//  לכן **רק מארח שמופיע ברשימה המפורשת מקבל את הייצור**, וכל השאר —
//  localhost, קובץ מקומי, תצוגות מקדימות של Vercel, וכל מארח שלא הכרנו
//  — מקבלים את סביבת הבדיקות. מארח חדש שנשכח לרשום יראה מסך ריק ויצעק;
//  ההפך היה משחית נתונים בלי שאיש ידע.
//
//  להוספת דומיין ייצור (למשל luzglass.co.il) — שורה אחת ב-LG_PROD_HOSTS,
//  ובלעדיה הדומיין החדש יעבוד מול בסיס הבדיקות.
//
//  הקוד זהה בשתי הסביבות; מה שנפרד הוא הענף שממנו כל אתר נפרס —
//  main → luzglass.vercel.app, test → luzglass-test.vercel.app.
//  ר' ENVIRONMENTS.md.
const LG_PROD_HOSTS = ['luzglass.vercel.app'];

const LG_ENVIRONMENTS = {
  production: {
    apiKey:            'AIzaSyD7hylVJlzCACQVLtmJPRhYvkArSDE4xz4',
    authDomain:        'lussglass.firebaseapp.com',
    databaseURL:       'https://lussglass-default-rtdb.europe-west1.firebasedatabase.app',
    projectId:         'lussglass',
    storageBucket:     'lussglass.firebasestorage.app',
    messagingSenderId: '493589302388',
    appId:             '1:493589302388:web:4e5dc00e9590eb41415521'
  },
  test: {
    apiKey:            'AIzaSyBCA1kCBVTF4Gwnv0LVphS2m3rP41sN4nU',
    authDomain:        'luz-glass-test.firebaseapp.com',
    databaseURL:       'https://luz-glass-test-default-rtdb.europe-west1.firebasedatabase.app',
    projectId:         'luz-glass-test',
    storageBucket:     'luz-glass-test.firebasestorage.app',
    messagingSenderId: '181902194112',
    appId:             '1:181902194112:web:9ee1e052fdcdc4a1864425'
  }
};

// שם המארח → שם הסביבה. מופרד מהבחירה עצמה כדי שאפשר יהיה לבדוק אותו
// בלי דפדפן — ר' scripts/test-env-isolation.js.
function lgEnvForHost(host) {
  return LG_PROD_HOSTS.indexOf(String(host || '').toLowerCase()) > -1 ? 'production' : 'test';
}

const LG_ENV_NAME = lgEnvForHost(typeof location !== 'undefined' ? location.hostname : '');
const LG_IS_TEST  = LG_ENV_NAME !== 'production';
const LG_CONFIG   = LG_ENVIRONMENTS[LG_ENV_NAME];

if (!firebase.apps.length) firebase.initializeApp(LG_CONFIG);
const _lgDb = firebase.database();

// סימון קבוע על המסך בסביבת בדיקות.
//
// שני תפקידים, והשני חשוב לא פחות: הוא אומר לך איפה אתה עומד, **וגם**
// יצעק אם הייצור יצביע יום אחד על בסיס הבדיקות — התג פשוט יופיע שם.
// בלי זה התקלה הזו הייתה נראית כמו "המערכת ריקה" בלי סיבה.
(function () {
  if (!LG_IS_TEST || typeof document === 'undefined') return;
  var paint = function () {
    if (!document.body || document.getElementById('lgEnvBadge')) return;
    var b = document.createElement('div');
    b.id = 'lgEnvBadge';
    b.textContent = 'TEST · ' + LG_CONFIG.projectId;
    b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;bottom:0;left:0;z-index:2147483647;pointer-events:none;' +
      'background:#c0392b;color:#fff;font:700 11px/1 Heebo,sans-serif;letter-spacing:.3px;' +
      'padding:4px 9px;border-top-right-radius:4px;direction:ltr;opacity:.92;';
    document.body.appendChild(b);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint);
  else paint();
})();

// ─── 2. מפות stage ↔ status ─────────────────────────────────────────
const LG_STAGE_TO_STATUS = {
  '':          'ממתין לאישור',
  'pending':   'ממתין לאישור',
  'chash':     'אצל שרטט',
  'drafter':   'אצל שרטט',
  'opty':      'מחכה ל-OptyWay',
  'workday':   'ירד לביצוע',
  'chisum':    'נשלח לחיסום',
  'graphic':   'בגרפיקה',
  'paint':     'בצבע',
  'delivery':  'ממתין להובלה',
  'done':      'מוכן לאיסוף',
  'collected': 'נאסף'
};

const LG_STATUS_TO_STAGE = {
  'ממתין לאישור':    '',
  'הזמנה חדשה':      '',
  'התקבלה':          '',
  'בתור שרטט':       'chash',
  'אצל שרטט':        'drafter',
  'מחכה ל-OptyWay':  'opty',
  'ב-OptyWay':       'opty',
  'ירד לביצוע':      'workday',
  'ביום עבודה':      'workday',
  'נשלח לחיסום':     'chisum',
  'בתחנת בדיקה':     'chisum',
  'חזר מחיסום':      'chisum',
  'בגרפיקה':         'graphic',
  'בצבע':            'paint',
  'ממתין להובלה':    'delivery',
  'מוכן לאיסוף':     'done',
  'נאסף':            'collected'
};

function lgStageToStatus(stage)  { return LG_STAGE_TO_STATUS[stage]  ?? LG_STAGE_TO_STATUS['']; }
function lgStatusToStage(status) { return LG_STATUS_TO_STAGE[status] ?? ''; }

// ─── זיהוי פריט גרפיקה — flag ישיר או שם המכיל "גרפיקה" (תאימות לאחור) ──
function _lgItemHasGraphic(item) {
  if (!!item.graphic) return true;
  const n = (item.name || item.glassFullName || '').toLowerCase();
  return n.includes('גרפיקה');
}

// ─── חלבי וטריפלקס ─────────────────────────────────────────────────────
//
//  שניהם נגזרים מהמק"ט בקטלוג, עם נפילה חזרה לשם הפריט — פריטים שנוצרו
//  לפני שהדגלים היו קיימים נושאים רק שם. אותו דפוס כמו גרפיקה למעלה.

// חלבי = התזת חול. אינו סוג זכוכית: "8 מ''מ חלבי" הוא 8 שקוף שעוד חייב
// מעבר במתיז. טריפלקס חלבי מגיע כבר חלבי מהספק ולא עובר שם — ולכן הדגל
// שם נכתב false במפורש, וה-false הזה חייב לגבור על ניחוש לפי השם.
function _lgItemHasChalavi(item) {
  if (!item) return false;
  if (item.chalavi === true)  return true;
  if (item.chalavi === false) return false;
  const n = item.name || item.glassFullName || '';
  return n.includes('חלבי') && !n.includes('טריפלקס');
}

function _lgItemIsTriplex(item) {
  if (!item) return false;
  if (item.triplex) return true;
  return (item.name || item.glassFullName || '').includes('טריפלקס');
}

// טריפלקס נוסע למפעל רק כשהוא מחוסם — שם מדביקים אותו, והוא חוזר אחרי כמה
// ימים ולא למחרת כמו שאר החיסום. טריפלקס שאינו מחוסם נחתך אצלנו ומוכן מיד,
// בדיוק כמו מראה.
function _lgItemIsLaminatedTriplex(item) {
  return _lgItemIsTriplex(item) && !!item.chisum;
}

// עבודת פנים = גרפיקה או התזת חול. שתיהן מתבצעות באותה תחנה ובאותו שלב,
// ולכן חלבי לא מקבל שלב משלו אלא נכנס ל-graphic הקיים.
function _lgItemHasSurfaceWork(item) {
  return _lgItemHasGraphic(item) || _lgItemHasChalavi(item);
}

// ── PAINT-CNC START (בן, 2/12)
//  צבע — נשלח לחיסום, חוזר, ואז נשלח למפעל אחר לצביעה. שלב משלו (paint) אחרי חיסום.
//  CNC — נשלח למפעל החיסום ונשאר שם כמה ימים. מסלול משלו כמו טריפלקס; לא שבר אוטומטי.
//  "גלגל סי אן סי" הוא ליטוש, לא CNC.
const LG_PAINT_SKUS = ['6CC', '8CMHC'];
const LG_CNC_SKUS   = ['8CCNC', '8SCNC'];
function lgItemIsPaint(item) {
  if (!item) return false;
  if (LG_PAINT_SKUS.includes(String(item.sku || '').toUpperCase().trim())) return true;
  return (item.name || item.glassFullName || '').includes('צבע');
}
function lgItemIsCnc(item) {
  if (!item) return false;
  if (LG_CNC_SKUS.includes(String(item.sku || '').toUpperCase().trim())) return true;
  const n = item.name || item.glassFullName || '';
  if (n.includes('גלגל')) return false;
  return /CNC/i.test(n) || n.includes('סי אן סי');
}
//  נוסע למפעל: מסומן חיסום, או CNC (תמיד דרך מפעל החיסום — בן, 2/12)
function lgItemGoesToFactory(item) {
  return !!(item && (item.chisum || lgItemIsCnc(item)));
}
//  סיכום כמויות לפי סוג זכוכית (הובלות). כמות ריקה = 1. מהגדול לקטן.
function lgQtyByGlass(items, skuCatalogMap) {
  const m = new Map();
  (items || []).forEach(it => {
    if (!it) return;
    const label = (typeof lgGlassLabelOf === 'function' && lgGlassLabelOf(it, skuCatalogMap))
      || (it.glass && it.mm ? it.mm + ' ' + it.glass : '') || it.name || '—';
    const q = Number(it.quantity) > 0 ? Number(it.quantity) : 1;
    m.set(label, (m.get(label) || 0) + q);
  });
  return [...m].map(([label, qty]) => ({ label, qty })).sort((a, b) => b.qty - a.qty);
}
// ── PAINT-CNC END

// ─── סוג הזכוכית של פריט, לתצוגה ולסינון ───────────────────────────────
//
//  "8 מ״מ שקוף" — עובי וסוג, בלי המק"ט ובלי חלק העיבוד שבשם ("חתוך"/"מלוטש"/
//  "מחוסם"). זה מה שמופיע ברשימת הסינון. טריפלקס: "8+8 טריפלקס קליר".
//
//  מקור: הפריט עצמו אם הוא נושא glass ו-mm (כך נוצרים פריטים באדמין),
//  אחרת דרך המק"ט בקטלוג (workday לא שומר את השדות האלה על הפריט).
//  פריט בלי מק"ט ובלי השדות — מוחזר null ולא משתתף בסינון.
//  השם כמו במק"ט (בן, 9/12): "8 מ״מ קליר", ולטריפלקס "8+8 טריפלקס קליר" —
//  לא "16 קליר". עד 9/12 טריפלקס 6+6 נפל לאותו כפתור עם 12 מ"מ רגיל.
//  העובי של הטריפלקס נקרא משם המק"ט ("טריפלקס 8+8 קליר מחוסם").
function lgGlassLabelOf(item, skuCatalogMap) {
  if (!item) return null;
  let glass = item.glass, mm = item.mm;
  const e = item.sku && skuCatalogMap ? skuCatalogMap[String(item.sku).toUpperCase().trim()] : null;
  if (e) { glass = glass || e.glass; mm = mm || e.mm; }
  if (!glass || !mm) return null;
  const name = String((e && e.name) || item.name || '');
  const lam = name.includes('טריפלקס') && name.match(/(\d+)\s*\+\s*(\d+)/);
  return lam ? lam[1] + '+' + lam[2] + ' טריפלקס ' + glass : mm + ' מ״מ ' + glass;
}

// רשימת הסוגים שקיימים בפועל בהזמנות שנתונות, עם כמה פריטים בכל אחד.
// נבנית מהנתונים ולא מרשימה קשיחה, כך שאופציה שתחזיר ריק לא מוצעת בכלל.
// itemFilter מאפשר לצמצם לפריטים הרלוונטיים לשלב (למשל רק פריטי חיסום).
function lgGlassTypesInOrders(orders, skuCatalogMap, itemFilter) {
  const counts = {};
  (orders || []).forEach(o => {
    const items = Array.isArray(o.items) ? o.items : Object.values((o && o.items) || {});
    items.forEach(it => {
      if (itemFilter && !itemFilter(it, o)) return;
      const label = lgGlassLabelOf(it, skuCatalogMap);
      if (!label) return;
      counts[label] = (counts[label] || 0) + 1;
    });
  });
  return Object.entries(counts)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => {
      const am = parseInt(a.label, 10), bm = parseInt(b.label, 10);
      if (am !== bm) return am - bm;
      return a.label.localeCompare(b.label, 'he');
    });
}

// כל סוגי הזכוכית שהמפעל עובד איתם — מקטלוג המק"טים (חשבשבת) — ועוד כל
// סוג שמופיע על פריט בהזמנות ולא בקטלוג. סוג שנמצא בהזמנות נושא את
// הספירה שלו; סוג שאין ממנו כרגע — בלי "(0)".
// בתור הסקיצות רוב ההזמנות עוד בלי פריטים, ולכן הרשימה מההזמנות לבדה
// הציעה סוג אחד או שניים בלבד (בן, 06/10). שאר המסכים נשארים על
// lgGlassTypesInOrders, שמציע רק מה שיחזיר תוצאה.
function lgGlassTypesWithCatalog(orders, skuCatalogMap) {
  const counts = {};
  lgGlassTypesInOrders(orders, skuCatalogMap).forEach(t => { counts[t.label] = t.count; });
  const labels = new Set(Object.keys(counts));
  Object.values(skuCatalogMap || {}).forEach(e => {
    if (e && e.glass && e.mm) labels.add(lgGlassLabelOf({ mm: e.mm, glass: e.glass, name: e.name }, null));
  });
  return [...labels]
    .map(label => (counts[label] ? { label, count: counts[label] } : { label }))
    .sort((a, b) => {
      const am = parseInt(a.label, 10), bm = parseInt(b.label, 10);
      if (am !== bm) return am - bm;
      return a.label.localeCompare(b.label, 'he');
    });
}

// ─── מידות: רוחב×גובה, תמיד בסדר הזה ───────────────────────────────
//  ⚠️ בשורה עם עברית הדפדפן הופך את סדר המספרים: "220×550" מוצג
//  "550×220" (ה-× בין שני מספרים בהקשר RTL מקבל כיוון ימין-לשמאל). עד
//  06/10 כל המסכים הראו כך גובה×רוחב. LRI…PDI מבודדים את הזוג משמאל
//  לימין — עובד ב-HTML, בתא טבלה, ב-SVG ובטקסט רגיל. המוסכמה במפעל:
//  רוחב × גובה (בן). כל מסך כותב מידות רק דרך כאן — test-dims-bidi.
//  missing: מה להציג כשצד חסר ('?' ביום עבודה, ריק בשאר).
function lgDimsText(w, h, missing) {
  const m = missing == null ? '' : String(missing);
  // 0 / ריק = חסר — כמו ה-||'?' שהיה בכל המסכים
  const side = v => v ? String(v) : m;
  return String.fromCharCode(0x2066) + side(w) + '×' + side(h) + String.fromCharCode(0x2069);
}

// ─── "הסקיצות טופלו" — שלב 6 (אפיון §16) ────────────────────────────
//  הקיבוץ לפי לקוח: כרטיס חשבשבת אם יש, אחרת טלפון, אחרת שם. אותו סדר
//  עדיפות כמו resolvePhone בשרת, כדי שקבוצה כאן לא תתפרק שם ל-409.
function lgSketchAckClientKey(o) {
  // קבוצה קודמת — לשם יוצאת ההודעה, ולכן היא קבוצת השליחה (resolveRecipient)
  if (o && o.waGroup) return 'g:' + o.waGroup;
  // מייל — קבוצה נפרדת מוואטסאפ של אותו כרטיס: ערבוב בלחיצה אחת = 409 בשרת
  if (o && o.source === 'email' && o.customerId) return 'e:' + o.customerId;
  if (o && o.customerId) return 'c:' + o.customerId;
  const p = String((o && (o.clientPhone || o.phone)) || '').replace(/\D/g, '');
  if (p) return 'p:' + p;
  return 'n:' + String((o && o.orderClient) || '');
}

// טופלו וטרם עודכנו — לכל לקוח. רק WhatsApp (D3). stage לא משנה: סקיצה
// שכבר נפתחה ממנה הזמנה עדיין ממתינה לעדכון. unassigned = אין כרטיס לקוח,
// ולכן אין למי לשלוח (נעילה 3 בשער) — מוצג, לא נשלח.
//  מפתח כתובת מייל — **אותו כלל** כמו lgEmailKey בשרת (api/_email-recipient.js;
//  test-email-outbox משווה ביניהם): הכתובת שב-<…> האחרון, אותיות קטנות, '.'→','.
function lgEmailLinkKey(raw) {
  const s = String(raw || '');
  const groups = [...s.matchAll(/<([^<>]*)>/g)];
  const m = groups.length ? groups[groups.length - 1] : null;
  const a = (m ? m[1] : s).trim().toLowerCase();
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(a)) return '';
  const k = a.replace(/[.]/g, ',');
  return ['$', '#', '[', ']', '/'].some(c => k.includes(c)) ? '' : k;
}

//  תווית אדומה על הזמנה מזגאגי שהזגג תיקן אחרי השליחה (בן, 1/11: "הסקיצה
//  החדשה חייבת להחליף את הישנה, כדי שהמפעל יעבוד לפי החדשה"). בתור, אצל
//  השרטט ובתחנת הבדיקה. '' כשאין. ⚠️ בלי המילה "זגאגי" — במסכים זו הזמנה
//  רגילה של הלקוח, כמו מוואטסאפ (בן, 1/11).
function lgZgagiUpdatedTag(o) {
  if (!o || !Number(o.zgagiUpdatedAt)) return '';
  const when = new Date(Number(o.zgagiUpdatedAt)).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return '<span class="sq-tag lg-zg-updated" title="הלקוח תיקן — הסקיצה הוחלפה בגרסה החדשה" style="background:rgba(192,57,43,0.18);color:#e57361;font-weight:700">הסקיצה עודכנה · ' + lgEsc(when) + '</span>';
}

//  האם "הסקיצות טופלו" יוצא על ההזמנה. WhatsApp — תמיד (D3). מייל (בן, 26/10)
//  — רק כשהשולח עדיין מקושר לאותו כרטיס (waMeta/emailSenders), כמו
//  resolveRecipient בשרת. בלי emailLinks — מייל לא נכלל, בדיוק כמו קודם.
function lgSketchAckEligible(o, emailLinks) {
  if (!o) return false;
  if (o.source === 'whatsapp') return true;
  // זגאגי (בן, 1/11) — השרת בודק שוב שהשדה zgagi אמיתי (lgSketchAckSkip)
  if (o.source === 'zgagi' && o.zgagi && o.zgagi.biz) return true;
  if (o.source !== 'email' || !o.emailThreadId || !o.emailMessageId || !emailLinks) return false;
  const l = emailLinks[lgEmailLinkKey(o.emailFrom)];
  return !!(l && l.customerId && String(l.customerId) === String(o.customerId || ''));
}

function lgSketchAckPending(orders, emailLinks) {
  const groups = {};
  (orders || []).forEach(o => {
    if (!o || !lgSketchAckEligible(o, emailLinks) || !o.sketchSeenAt || o.isTest) return;
    if (o.sketchAck && o.sketchAck.sentAt) return;
    if (o.emailNotices && o.emailNotices['sketches-handled']) return;
    const key = lgSketchAckClientKey(o);
    const g = groups[key] || (groups[key] = { key, clientName: o.orderClient || '—', ids: [], unassigned: false });
    g.ids.push(String(o.id));
    if (!o.customerId) g.unassigned = true;
  });
  return Object.values(groups);
}

// סקיצות WhatsApp של אותו לקוח שעוד בתור ולא סומנו — "יש עוד".
function lgSketchAckUnseen(orders, key, excludeId) {
  return (orders || []).filter(o => o && (o.source === 'whatsapp' || o.source === 'email' || o.source === 'zgagi') && !(o.stage) && !o.sketchSeenAt &&
    !o.isTest && String(o.id) !== String(excludeId) && lgSketchAckClientKey(o) === key);
}

// האם בהזמנה יש ולו פריט אחד מסוג הזכוכית שנבחר.
// הזמנה נשארת ברשימה גם אם רוב פריטיה מסוג אחר — הצמצום למה שנבחר נעשה
// בתצוגה של הפריטים עצמם, לא בהסתרת ההזמנה.
function lgOrderHasGlass(order, label, skuCatalogMap) {
  if (!label) return true;
  const items = Array.isArray(order && order.items)
    ? order.items : Object.values((order && order.items) || {});
  return items.some(it => lgGlassLabelOf(it, skuCatalogMap) === label);
}

// רשימת הלקוחות שקיימים בהזמנות שנתונות.
function lgClientsInOrders(orders) {
  return [...new Set((orders || []).map(o => o && o.orderClient).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'he'));
}

// בונה תוכן ל-select סינון ושומר את הבחירה הקיימת אם היא עדיין רלוונטית.
// בלי שמירת הבחירה, כל רענון נתונים היה מאפס את הסינון תוך כדי עבודה.
// `options` — מחרוזות, או {label, count}.
function lgFillFilterSelect(sel, options, placeholder) {
  if (!sel) return;
  const keep = sel.value;
  const norm = (options || []).map(o => (typeof o === 'string' ? { label: o } : o));
  const esc  = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
                             .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  sel.innerHTML = `<option value="">${esc(placeholder)}</option>` +
    norm.map(o => `<option value="${esc(o.label)}">${esc(o.label)}` +
                  `${o.count != null ? ' (' + o.count + ')' : ''}</option>`).join('');
  sel.value = norm.some(o => o.label === keep) ? keep : '';
}

// ─── פענוח chisumArrivedIdxs ───────────────────────────────────────────
//
//  נכתב כ-{0:true, 1:true} ומוחזר מ-Firebase כמערך בוליאנים כשהמפתחות
//  צפופים: [true,true,true]. אינדקסים דלילים חוזרים כאובייקט, ומערך דליל
//  חוזר עם null-ים באמצע: [true,true,null,null,true].
//
//  הקוד עשה (raw||[]).map(Number) — שממפה את הערכים ולא את המיקומים.
//  [true,true,true] הפך ל-[1,1,1], כלומר "רק פריט 1 הגיע", בכל הזמנה
//  ובכל דוח. Number(null) הוא 0, אז מערך דליל הוסיף גם 0 מדומה.
//  התוצאה: תיבות סימון על הפריטים הלא נכונים וספירות שגויות.
//
//  שלוש הצורות מפוענחות כאן, במקום אחד.
function lgArrivedIdxs(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((v, i) => (v ? i : -1)).filter(i => i >= 0);
  }
  return Object.keys(raw)
    .filter(k => raw[k])
    .map(Number)
    .filter(n => Number.isInteger(n) && n >= 0);
}

// מראה לא נוסעת למפעל. הגוון חלק מהסוג — מראה, מראה אפורה, מראה ברונזה —
// ולכן די בבדיקת התחילית. נפילה לשם רק לפריטים ישנים בלי glass.
function _lgItemIsMirror(item) {
  if (!item) return false;
  if (String(item.glass || '').startsWith('מראה')) return true;
  return (item.name || item.glassFullName || '').includes('מראה');
}

// מה מתוך ההזמנה באמת נוסע למפעל, ולאיזה משני התהליכים.
//
//  chisum   — חיסום רגיל. חוזר למחרת.
//  triplex  — הדבקת טריפלקס. חוזר אחרי כמה ימים, בלי לדעת כמה.
//
// שני התהליכים מתבצעים באותו מפעל אבל הם עבודות שונות, ולכן הדוח הפיזי
// שנוסע לשם חייב להיות מופרד — אחרת במפעל לא יודעים מה לשלוח לאן.
// מראות וטריפלקס לא-מחוסם לא נוסעים כלל: הם נחתכים אצלנו ומוכנים מיד.
//  cnc — תת-קבוצה של chisum: נוסע בדוח החיסום (התחנה מדפיסה אותו), אבל ביום
//  העבודה הוא במסלול משלו, כי חוזר אחרי כמה ימים (בן, 2/12).
function lgSplitFactoryItems(items) {
  const chisum = [], triplex = [], cnc = [];
  (items || []).forEach((item, idx) => {
    if (!lgItemGoesToFactory(item)) return;
    const isCnc = lgItemIsCnc(item);
    if (!isCnc && _lgItemIsMirror(item)) return;
    if (_lgItemIsLaminatedTriplex(item)) { triplex.push({ item, idx }); return; }
    chisum.push({ item, idx });
    if (isCnc) cnc.push({ item, idx });
  });
  return { chisum, triplex, cnc };
}

// ─── מה יום העבודה עוד לא עשה בהזמנה ──────────────────────────────────
//  הבחירה ביום העבודה היא לפי פריט ("+ הוסף"), אבל השלב הוא של ההזמנה
//  כולה. בלי זיכרון של מה כבר נעשה, "סיים יום עבודה" על חלק מהזמנה קידם
//  את כולה — פריטי ליטוש שלא נחתכו "הושלמו", והלקוח קיבל "מוכן לאיסוף";
//  ופריט חיסום שלא ירד שלח אותה ישר ל-chisum, עוקף את תחנת הבדיקה.
//
//  orders/<id>/wdDoneIdxs = {idx:true} — מה שיום העבודה סיים או מסר:
//    ליטוש  — כשנלחץ "סיים יום עבודה" על הפריט
//    חיסום  — כשההזמנה נכנסת לתחנת הבדיקה. התחנה שולחת את *כל* פריטי
//             החיסום של הסקיצה (lgSplitFactoryItems), ולכן כולם נמסרים יחד.
//  extraDone — מה שמסתיים ברגע זה ועוד לא נכתב.
//  מחזיר את האינדקסים שנשארו: polish (ליטוש/חיתוך) ו-factory (חיסום).
//  ⚠️ הזמנה בלי השדה כלל (לפני התיקון) — tracked:false. הקוראים שמחליטים
//  על עיכוב אחרי יום העבודה מתעלמים ממנה, כדי לא לעצור הזמנות ישנות.
function lgWorkdayLeft(order, extraDone) {
  const raw   = order && order.items;
  const items = Array.isArray(raw) ? raw : (raw && typeof raw === 'object') ? Object.values(raw) : [];
  const tracked = !!(order && order.wdDoneIdxs);
  const done  = new Set(lgArrivedIdxs(order && order.wdDoneIdxs));
  (extraDone || []).forEach(i => done.add(Number(i)));
  const polish = [], factory = [];
  items.forEach((it, i) => {
    if (!it || done.has(i)) return;
    (lgItemGoesToFactory(it) ? factory : polish).push(i);
  });
  return { polish, factory, tracked, done: [...done].sort((a, b) => a - b) };
}

// {idx:true} לכתיבה. Firebase הופך מערך דליל ל-null-ים; אובייקט נשמר כמו שהוא.
function lgIdxsObj(idxs) {
  const o = {};
  (idxs || []).forEach(i => { o[Number(i)] = true; });
  return Object.keys(o).length ? o : null;
}

// ─── חישוב השלב הבא — לוגיקה דינמית לפי פריטים + לקוח הובלות ──────
//  שני מקורות לזיהוי לקוח הובלות (OR — מספיק שאחד מהם נכון):
//    1. order.deliveryClient = true  (denormalized על ההזמנה)
//    2. isDelivery = true            (מה-cache של משתמשים בworkday.html)
//  לקוחות הובלות בלי משתמש בניהול המשתמשים (אין להם כפתור 🚚) — לפי מפתח
//  הכרטיס בחשבשבת. בסיום יום עבודה / בדיקה הם עוברים להובלות, בלי הודעת
//  "מוכן לאיסוף". (בן, 9/11: פלג מקלחונים — ההזמנות מגיעות במייל.)
const LG_DELIVERY_ACCOUNTS = ['07', '3150'];   // פלג מקלחונים; אגן ברזל (בן, 2/12)

// ── שבר בחיסום (בן, 10/11) ──
//  לקוח הובלות: פריט שלא חזר מהמפעל כשלוחצים "סיום בדיקה" = שבור, לא משנה אם
//  באמת נשבר או רק מתעכב. ההזמנה ממשיכה להובלה ולחשבונית על כולה; השבור נרשם
//  ב-brokenChisum/<מספר פריט> = {at, track, returnedAt?, deliveredAt?} ונשאר
//  בלוח החיסום עד שהוא חוזר. טריפלקס שעוד במפעל — מחכים לו (בן): לא שבור.
//  מחזיר את השבורים, או null = אין שינוי מהיום (נשארת / ממשיכה כרגיל).
function lgBrokenPlan(x) {
  if (!x || !x.isDelivery || x.done || x.waitsPolish) return null;
  const txPending = x.triplexPending || [];
  if (txPending.length && !x.triplexBack) return null;
  const chArr = x.chisumArrived || [], txArr = x.triplexArrived || [];
  const somethingReady = chArr.length + txArr.length > 0 || !!x.closedAny || (x.itemCount || 0) > (x.factoryCount || 0);
  if (!somethingReady) return null;
  const out = [];
  (x.chisumPending || []).forEach(i => { if (!chArr.includes(i)) out.push({ idx: i, track: 'chisum' }); });
  txPending.forEach(i => { if (!txArr.includes(i)) out.push({ idx: i, track: 'triplex' }); });
  return out.length ? out : null;
}
function _lgBrokenEntries(o) {
  const b = (o && o.brokenChisum) || {};
  return Object.keys(b).filter(k => b[k]).map(k => ({ idx: Number(k), v: b[k] }))
    .filter(e => Number.isInteger(e.idx) && e.idx >= 0).sort((a, c) => a.idx - c.idx);
}
//  שבורים שעוד לא חזרו
function lgBrokenOpen(o) {
  return _lgBrokenEntries(o).filter(e => !e.v.returnedAt)
    .map(e => ({ idx: e.idx, track: e.v.track || 'chisum', at: e.v.at || 0 }));
}
//  חזרו מהמפעל ועוד לא נמסרו ללקוח — לשונית ההובלה
function lgBrokenReturnedUndelivered(o) {
  return _lgBrokenEntries(o).filter(e => e.v.returnedAt && !e.v.deliveredAt)
    .map(e => ({ idx: e.idx, track: e.v.track || 'chisum', returnedAt: e.v.returnedAt }));
}
// ── שבר חוזר לתחנת הבדיקה (בן, 19/11) ──
//  "💥 שבר" שולח את הזכוכית שוב דרך תחנת הבדיקה לדוח החיסום הבא, מסומנת "שבר".
//  על אותה רשומה: redoAt (נשלח לבדיקה) → redoCheckedAt (נבדק) → redoReportId/Num
//  (יצא בדוח) → returnedAt ("✓ חזר", כמו קודם). בלי חשבונית ובלי "מוכן" נוסף.
//  ר' docs/superpowers/specs/2026-11-19-broken-redo-design.md
function lgBrokenRedoQueue(orders) {
  const out = [];
  (orders || []).forEach(o => _lgBrokenEntries(o).forEach(e => {
    if (e.v.redoAt && !e.v.redoReportId && !e.v.returnedAt)
      out.push({ order: o, idx: e.idx, checked: !!e.v.redoCheckedAt });
  }));
  return out;
}
//  "נאסף בסריקה" — נהג הלקוח סרק את המדבקה ולחץ "הזמנה נאספה" (g.html, בן 19/11).
function lgScanCollectLine(o) {
  const sc = o && o.scanCollect;
  if (!sc || !sc.at) return '';
  const d = new Date(Number(sc.at));
  const t = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return '📱 נאסף בסריקה ' + d.getDate() + '/' + (d.getMonth() + 1) + ' ' + t
    + (sc.name ? ' (' + sc.name + ')' : '') + (sc.early ? ' · ⚠ לפני מוכן' : '');
}

//  ⚠ "לא בדוח" (בן, 2/12): אופטי-ווי (דוחות) כותב ל-meta/optyNotInRep את ההזמנות שיש בהן זכוכית לחיסום
//  שלא נמצאה בשום דוח (lgOptyMissingFromReports). הלוח ותחנת הבדיקה רק מציגים תג אדום.
window._lgNotInRep = window._lgNotInRep || {};
function lgNotInRepListen(onChange) {
  try { return _lgDb.ref('meta/optyNotInRep').on('value', s => { window._lgNotInRep = s.val() || {}; if (onChange) onChange(); }, () => {}); } catch (e) { return null; }
}
function lgNotInRepTag(o) {
  const x = o && window._lgNotInRep[String(o.id)];
  if (!x) return '';
  const n = (x.idxs || []).length;
  return '<span class="tag" title="זכוכית לחיסום שלא נמצאה בשום דוח — אופטי-ווי ← דוחות ← ⚠ בחיסום ולא בשום דוח" style="background:#a93226;color:#fff;font-weight:800;padding:2px 8px;border-radius:10px;font-size:12px;white-space:nowrap">⚠ לא בדוח' + (n > 1 ? ' (' + n + ')' : '') + '</span>';
}
function lgBrokenRedoLabel(v) {
  if (!v || !v.redoAt) return '';
  if (v.redoReportId) return 'בדוח ' + (v.redoReportNum || '');
  if (v.optyRepNo === 'pending') return 'נבדק — ממתין לדוח';
  if (v.optyRepNo && v.optyRepNo !== 'skip') return 'בדוח ' + v.optyRepNo;
  return v.redoCheckedAt ? 'נבדק — להכניס לדוח' : 'בתחנת הבדיקה';
}
//  האם הזמנה עם שבר פתוח נשארת בחיסום ב"סיום בדיקה". לקוח הובלות ממשיך עם
//  השאר (הכלל מ-10/11); לקוח איסוף או חשבונית חלקית מחכה; וגם הובלות מחכה
//  כשכל זכוכיות המפעל שלה שבורות — אין מה לשלוח (בן, 19/11: L1288-3).
function lgBrokenHolds(x) {
  const open = (x && x.openIdxs) || [];
  if (!open.length) return false;
  if (!x.isDelivery || x.partialInvoice) return true;
  const f = x.factoryIdxs || [];
  return f.length > 0 && f.every(i => open.includes(i));
}
//  "סיום בדיקה" בלשונית החיסום (בן, 19/11): כל זכוכית חיסום שלא סומנה שהגיעה = שבר,
//  אצל כל הלקוחות — "מה שבדוח נשלח לחיסום בוודאות". היא נרשמת שבורה ועוברת לתחנת
//  הבדיקה. ואז: טריפלקס שעוד במפעל → מחכה; lgBrokenHolds → מחכה; ליטוש → מחכה; אחרת ממשיכה.
//  x = {done, waitsPolish, chisumMissing:[idx], triplexMissing:n, openIdxs, factoryIdxs, isDelivery, partialInvoice}
function lgFinishPlan(x) {
  if (x.done && x.waitsPolish) return { newBroken: [], action: 'polish' };
  const newBroken = (x.chisumMissing || []).slice();
  const open = [...new Set([...(x.openIdxs || []), ...newBroken])];
  let action = 'advance';
  //  CNC שעוד בחוץ — ההזמנה מחכה, לעולם לא שבר אוטומטי (בן, 2/12)
  if ((x.cncMissing || 0) > 0) action = 'cnc';
  else if ((x.triplexMissing || 0) > 0) action = 'triplex';
  else if (lgBrokenHolds({ openIdxs: open, factoryIdxs: x.factoryIdxs, isDelivery: x.isDelivery, partialInvoice: x.partialInvoice })) action = 'hold';
  else if (x.waitsPolish) action = 'polish';
  return { newBroken, action };
}
function lgNextStage(order, isDelivery) {
  const items      = order.items || [];
  // טריפלקס רגיל אינו מסומן chisum מלכתחילה, ולכן הוא כבר לא נכנס לכאן —
  // הוא נחתך אצלנו ומוכן אחרי יום העבודה, כמו מראה. רק טריפלקס מחוסם נוסע
  // למפעל, ושם הוא גם מודבק וחוזר אחרי ימים.
  const hasChisum  = items.some(i => lgItemGoesToFactory(i));
  const hasPaint   = items.some(i => lgItemIsPaint(i));
  // עבודת פנים = גרפיקה או חלבי. אותו שלב, אותה תחנה, ולכן שם אחד.
  const hasGraphic = items.some(i => _lgItemHasSurfaceWork(i));
  // OR בין שני המקורות — לא מאפשרים ל-false מה-cache לדרוס deliveryClient=true על ההזמנה
  const deliveryFl = !!order.deliveryClient || (isDelivery === true)
                  || LG_DELIVERY_ACCOUNTS.includes(String(order.customerId || ''));
  const finalStage = deliveryFl ? 'delivery' : 'done';

  switch (order.stage || '') {
    case 'workday':
      if (hasChisum)  return 'chisum';
      if (hasPaint)   return 'paint';
      if (hasGraphic) return 'graphic';
      return finalStage;
    case 'chisum':
      if (hasPaint)   return 'paint';
      if (hasGraphic) return 'graphic';
      return finalStage;
    case 'paint':
      if (hasGraphic) return 'graphic';
      return finalStage;
    case 'graphic':
      return finalStage;
    case 'done':
    case 'delivery':
      return 'collected';
    default:
      return null;
  }
}

// ─── 3. updateStage — הפונקציה המרכזית לשינוי סטטוס ────────────────
//  כל שינוי סטטוס במערכת חייב לעבור כאן בלבד
async function updateStage(id, stage) {
  if (!id || id === 'null' || id === 'undefined') throw new Error('updateStage: id לא תקין — ' + id);
  const status = lgStageToStatus(stage);
  const patch = { stage, status, updatedAt: Date.now() };
  // הרגע שההזמנה נכנסה ל-OptyWay (השרטט סיים) — לוח הסקיצות ביום העבודה
  // מסדר לפיו את הסקיצות של כל לקוח, כמו באופטי ווי (בן, 19/10).
  if (stage === 'opty') patch.optyAt = patch.updatedAt;
  //  החזרה מנאסף (למשל סריקה בטעות) — רישום הסריקה יורד (בן, 19/11)
  if (stage !== 'collected') patch.scanCollect = null;
  await _lgDb.ref('orders/' + id).update(patch);
  return { id, stage, status };
}

// ─── 4. CRUD — הזמנות ────────────────────────────────────────────────

// מזהה חשבשבת של הלקוח, לפי הטלפון שאיתו הוא מחובר. תוספתי בלבד —
// orderClient נשאר כפי שהוא, שום סינון קיים לא משתנה.
async function _lgLookupClientMeta(phone) {
  const p = _lgNormalizePhone(phone || '');
  if (!p) return {};
  try {
    const snap = await _lgDb.ref('users/' + p).once('value');
    const u = snap.val();
    if (!u) return {};
    return { customerId: u.customerId || '', businessName: lgClientDisplayName(u) };
  } catch (e) {
    console.warn('[firebase-db] _lgLookupClientMeta:', e);
    return {};
  }
}

// ─── הסקיצה יוצאת מרשומת ההזמנה ─────────────────────────────────────────
//
//  היום התמונה נשמרת כ-base64 בתוך orders/<id>/sketch. נמדד: 23 הזמנות =
//  4.6MB, מהם 99% סקיצות. וארבעה דפים מאזינים ל-orders דרך on('value'),
//  שמשדר מחדש את *כל* תת-העץ בכל שינוי — כלומר כל סימון וי בתחנת הבדיקה
//  מוריד 4.6MB מחדש. בפי עשרה הזמנות זה 46MB, בכל לחיצה.
//
//  היעד: התמונה בצומת נפרד, וברשומה נשאר סימן בלבד. הרשימה יורדת ל-45KB
//  והתמונה נטענת רק כשפותחים אותה.
//
//  המעבר תוכנן בארבעה שלבים, כדי שבשום רגע לא יהיה נתון שקיים במקום אחד
//  בלבד:
//    1. כתיבה כפולה — לכאן ולשדה הישן.                        ✓ 04/10
//    2. קריאה מהחדש עם נפילה לישן, דרך שכבת הסקיצה.           ✓ 04/10
//    3. העברת הקיים, עם ריצה יבשה.                            — לא נדרש
//    4. הפסקת הכתיבה הכפולה — ורק אז הרווח בפועל.             ✓ 11/10
//
//  ⚠️ שלב 3 לא בוצע **ולא היה צריך להתבצע**: ב-11/10/2026 נמחקו כל
//  ההזמנות בייצור לקראת הפיילוט (בהחלטת בן — כולן כבר טופלו), ולכן לא
//  נשארה ולו הזמנה אחת שצריך להעביר. זה היה החלון הזול ביותר שיהיה אי
//  פעם לסגור את הכפילות, ולכן נסגרה אז ולא אחר כך.
//
//  מכאן: saveSubmission כותב את התמונה ל-sketches/<id> **בלבד**, ורשומת
//  ההזמנה נושאת hasSketch:true ותו לא. הנפילה לשדה הישן ב-_lgInlineSketch
//  נשארת בכוונה — בטסט יש עדיין הזמנות ישנות עם עותק מוטבע, והקוד חייב
//  להמשיך להציג אותן.
async function lgSaveSketch(orderId, dataUrl) {
  if (!orderId || !dataUrl) return false;
  try {
    await _lgDb.ref('sketches/' + orderId).set(dataUrl);
    // בלי זה עריכה נעלמת מעצמה תחת המקור החדש: lgGetSketch משמר את מה
    // שקרא, ולכן היה מחזיר את התמונה מלפני ההדגשה ודורס את זו שהוצגה.
    _lgSketchCache.set(orderId, dataUrl);
    return true;
  } catch (e) {
    // כישלון כאן לא נוגע בשדה הישן, שכבר נשמר — ולכן אינו מאבד כלום
    console.warn('[firebase-db] lgSaveSketch:', e && e.message);
    return false;
  }
}

// קריאת סקיצה בודדת, לשלב 2. נופלת לשדה הישן כשהחדש עוד לא קיים.
async function lgGetSketch(orderId) {
  if (!orderId) return null;
  if (_lgSketchCache.has(orderId)) return _lgSketchCache.get(orderId);
  let val = null;
  try {
    const snap = await _lgDb.ref('sketches/' + orderId).once('value');
    if (snap.exists()) val = snap.val();
  } catch (e) { console.warn('[firebase-db] lgGetSketch:', e && e.message); }
  if (val === null) {
    try {
      const old = await _lgDb.ref('orders/' + orderId + '/sketch').once('value');
      if (old.exists()) val = old.val();
    } catch (e) { /* אין — מוחזר null */ }
  }
  if (val !== null) _lgSketchCache.set(orderId, val);
  return val;
}

// ─── שלב 2 · קריאה ──────────────────────────────────────────────────────
//
//  השדה הישן עדיין קיים ועדיין יורד עם ההזמנה, ולכן ברירת המחדל היא לקחת
//  אותו — הוא כבר בזיכרון, וקריאה נוספת הייתה בזבוז נטו.
//
//  אבל אז הצומת החדש אינו נבדק עד שלב 4, שהוא היחיד שמוחק. לכן יש מתג:
//  הרצה של המערכת כולה מול הצומת החדש, בלי למחוק בייט אחד, וחזרה מיידית
//  אם משהו לא עובד. זו כל תכליתו של שלב 2 — להפוך את שלב 4 למשעמם.
//
//  לבדיקה, ב-console של כל דף:   lgSketchSource('new')
//  לחזרה:                        lgSketchSource('old')
//  הבחירה נשמרת ב-localStorage ושורדת רענון.
const _lgSketchCache = new Map();

function lgSketchSource(mode) {
  if (mode === 'new' || mode === 'old') {
    try { localStorage.setItem('lgSketchSource', mode); } catch (e) {}
    _lgSketchCache.clear();
    console.log('[firebase-db] מקור הסקיצות:', mode, '— רענן את הדף');
  }
  try { return localStorage.getItem('lgSketchSource') || 'new'; } catch (e) { return 'new'; }
}

// ─── שכבת הסקיצה — הדרך היחידה של מסך לגעת בתמונה ────────────────────────
//
//  ⚠️ מסכים לא קוראים o.sketch ולא files.f0.data. לעולם. הם שואלים רק
//  שתי שאלות: "יש סקיצה?" (lgHasSketch) ו"תן לי אותה" (lgLoadSketch /
//  lgSketchIntoImg), וכותבים דרך lgReplaceSketch. רק הפונקציות כאן יודעות
//  איפה התמונה יושבת פיזית — ולכן מעבר עתידי (למשל Firebase Storage) הוא
//  שינוי כאן בלבד. scripts/test-sketch-api-guard.js אוכף את זה.
//
//  ה-src שחוזר הוא אטום: היום data URL, מחר אולי כתובת https. אסור למסך
//  לפרש אותו (base64, אורך, MIME) — רק להציב אותו ב-<img> או בקישור.
//
//  סקיצת WhatsApp (שלב 2 ואילך) נשמרת ב-sketches/<id> בלבד, וברשומת ההזמנה
//  רק hasSketch:true. הזמנות פורטל ממשיכות בכתיבה כפולה עד החלטה נפרדת.

// העותק הישן בתוך רשומת ההזמנה. המקום היחיד שמכיר את שמות השדות האלה.
function _lgInlineSketch(order) {
  if (!order) return null;
  return order.sketch || (order.files && order.files.f0 && order.files.f0.data) || null;
}

// "יש להזמנה סקיצה?" — בלי להוריד אותה.
function lgHasSketch(order) {
  return !!(order && (order.hasSketch || _lgInlineSketch(order)));
}

// לבניית אובייקט-תצוגה מהזמנה: מעביר את מה שהשכבה צריכה כדי לטעון את
// התמונה, בלי שהמסך יגע בשמות השדות. כשהעותק הישן ייעלם — מחזיר null שם,
// והטוען נופל לצומת. המסך לא משתנה.
function lgSketchFields(order) {
  return { sketch: _lgInlineSketch(order), hasSketch: lgHasSketch(order) };
}

// המקור היחיד לתמונת סקיצה בכל המסכים. מחזיר Promise תמיד, כדי שהקוראים
// לא יצטרכו להשתנות שוב כשהשדה הישן ייעלם.
async function lgLoadSketch(order) {
  if (!order) return null;
  const inline = _lgInlineSketch(order);
  if (lgSketchSource() === 'old' && inline) return inline;
  const fromNode = await lgGetSketch(order.id);
  return fromNode || inline;
}

// החלפת התמונה (הדגשה / עריכה). כתיבה **אטומית אחת** לכל הנתיבים: לפני
// כן אלה היו שתי כתיבות עצמאיות שלא חיכו זו לזו, וכישלון של אחת השאיר שני
// עותקים שונים. הזמנה שיש לה עותק ישן (פורטל) — שני העותקים, כמו היום.
// הזמנה בלעדיו (WhatsApp) — הצומת בלבד; לא נוצר עותק בתוך orders.
//
// extra (עורך הסקיצות, 19/10/2026): {layer, base} — כדי שאפשר יהיה לערוך מחר את מה
// שנכתב היום. **באותה כתיבה אטומית**: שכבה שנשמרה בלי הסקיצה שהיא מתארת (או להפך)
// הייתה פותחת מחר עריכה על תמונה אחרת. base נכתב רק כשמבקשים (פעם ראשונה, או
// כשהסקיצה הוחלפה מאז) — לעולם לא נדרס סתם. ר' docs/superpowers/specs/2026-10-19-sketch-editor-design.md §4.4.
async function lgReplaceSketch(order, src, extra) {
  if (!order || !order.id || !src) throw new Error('lgReplaceSketch: חסרים נתונים');
  const id = String(order.id), now = Date.now();
  const upd = {};
  upd['sketches/' + id] = src;
  if (extra && extra.layer) upd['sketches/' + id + '__layer'] = JSON.stringify(extra.layer);
  if (extra && extra.base) upd['sketches/' + id + '__base'] = extra.base;
  upd['orders/' + id + '/hasSketch'] = true;
  upd['orders/' + id + '/updatedAt'] = now;
  if (_lgInlineSketch(order)) upd['orders/' + id + '/sketch'] = src;
  // המטמון מתעדכן לפני הכתיבה, כדי שהמסך יציג את העריכה מיד — כמו קודם.
  // נכשלה? חוזרים לתמונה שהייתה, ולא משאירים על המסך עריכה שלא נשמרה.
  const prev = _lgSketchCache.has(id) ? _lgSketchCache.get(id) : undefined;
  _lgSketchCache.set(id, src);
  try {
    await _lgDb.ref().update(upd);
  } catch (e) {
    if (prev === undefined) _lgSketchCache.delete(id); else _lgSketchCache.set(id, prev);
    throw e;
  }
  return true;
}

// השכבה הניתנת לעריכה של סקיצה שנערכה בעורך החדש: המקור + הכתבים והקווים.
// אין, או שבורה → {base:null, layer:null} — והעורך פותח על התמונה הנוכחית.
async function lgLoadSketchLayer(orderId) {
  const id = String(orderId || '');
  if (!id) return { base: null, layer: null };
  const [b, l] = await Promise.all([
    _lgDb.ref('sketches/' + id + '__base').once('value'),
    _lgDb.ref('sketches/' + id + '__layer').once('value'),
  ]);
  let layer = null;
  try { layer = l.val() ? JSON.parse(l.val()) : null; } catch (e) { layer = null; }
  return { base: b.val() || null, layer: layer && layer.v === 1 ? layer : null };
}

// ממלא <img data-sketch-for="<id>"> בתוך root. עם lazy:true — רק כשהתמונה
// מתקרבת למסך (IntersectionObserver), כדי שרשימה של מאה סקיצות לא תוריד
// מאה תמונות. findOrder(id) מחזיר את ההזמנה מהרשימה שהמסך כבר מחזיק.
function lgHydrateSketchImgs(root, findOrder, opts) {
  if (!root || !findOrder) return;
  const fill = el => {
    const id = el.getAttribute('data-sketch-for');
    if (!id || el.dataset.lgFor === id) return;
    const o = findOrder(id);
    if (o) lgSketchIntoImg(el, o, () => el.classList.add('is-loaded'));
  };
  const imgs = root.querySelectorAll('img[data-sketch-for]');
  if (!(opts && opts.lazy) || typeof IntersectionObserver === 'undefined') { imgs.forEach(fill); return; }
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { io.unobserve(e.target); fill(e.target); }
  }), { rootMargin: '200px' });
  imgs.forEach(el => { if (el.dataset.lgFor !== el.getAttribute('data-sketch-for')) io.observe(el); });
}

// מציב סקיצה ב-<img>. מה שכבר בזיכרון מוצג מיד, ומה שמגיע מהצומת מחליף
// אותו — כדי שלא יהיה רגע שבו המסך ריק. אם המשתמש עבר להזמנה אחרת בינתיים,
// התשובה המאחרת נזרקת ולא דורסת את מה שהוא מסתכל עליו עכשיו.
function lgSketchIntoImg(imgEl, order, onSrc) {
  if (!imgEl || !order) return;
  const inline = _lgInlineSketch(order);
  const done = src => { imgEl.src = src; if (onSrc) onSrc(src); };
  if (inline && lgSketchSource() === 'old') { imgEl.dataset.lgFor = String(order.id); done(inline); return; }
  if (inline) done(inline);
  imgEl.dataset.lgFor = String(order.id);
  const want = String(order.id);
  lgLoadSketch(order).then(src => {
    if (!src || imgEl.dataset.lgFor !== want) return;
    if (src !== imgEl.src) done(src);
  }).catch(() => {});
}

async function saveOrder(data) {
  const id     = data.id || ('ord_' + Date.now());
  const stage  = data.stage ?? lgStatusToStage(data.status || '') ?? '';
  const status = lgStageToStatus(stage);
  const normPhone = _lgNormalizePhone(data.phone || '');
  const meta = await _lgLookupClientMeta(normPhone);
  const record = _lgClean({
    ...meta, ...data, id, stage, status,
    phone:         normPhone,
    clientPhone:   normPhone,
    paymentStatus: data.paymentStatus || 'unpaid',
    source:        data.source        || 'sketch',
    hasSketch:     !!data.sketch,
    date:          data.date          || _lgToday(),
    createdAt:     data.createdAt     || Date.now(),
    updatedAt:     Date.now()
  });
  // ⚠️ אותו כלל כמו ב-saveSubmission: התמונה ל-sketches/<id> בלבד.
  //  לפונקציה הזו אין היום אף קורא, והיא מיושרת דווקא בגלל זה — כותב
  //  רדום שמחזיר את הכתיבה הכפולה ביום שמישהו יקרא לו הוא בדיוק הסוג
  //  של הפתעה שהמיגרציה הזו באה לסגור.
  const sketchSrc = record.sketch || null;
  delete record.sketch;

  await _lgDb.ref('orders/' + id).set(record);

  if (sketchSrc) {
    const ok = await lgSaveSketch(id, sketchSrc);
    if (!ok) throw new Error('התמונה לא נשמרה — נסה שוב');
  }
  return id;
}

async function saveSubmission(data) {
  // המזהה מגיע מהקורא כשהוא רוצה שניסיון חוזר יידרוס במקום ליצור כפילות.
  // בלעדיו — התנהגות זהה לקודם, וכל קורא קיים ממשיך כרגיל.
  const id  = data.id || ('sub_' + Date.now());
  const now = new Date();

  // המר files מ-array ל-object (Firebase Realtime DB לא שומר arrays אמינות)
  // התמונה עוברת כ-sketch (string) ישירות — לא בתוך array
  const filesObj = {};
  if (data.files && data.files.length) {
    data.files.forEach((f, i) => { filesObj['f' + i] = f; });
  }

  const normPhone = _lgNormalizePhone(data.phone || '');
  const meta = await _lgLookupClientMeta(normPhone);
  const record = _lgClean({
    ...meta,
    ...data,
    id,
    stage:         '',
    status:        lgStageToStatus(''),
    phone:         normPhone,
    clientPhone:   normPhone,
    paymentStatus: 'unpaid',
    source:        'upload',
    hasSketch:     !!data.sketch,
    date:          now.toLocaleDateString('he-IL'),
    time:          now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }),
    createdAt:     Date.now(),
    updatedAt:     Date.now(),
    files:         Object.keys(filesObj).length ? filesObj : undefined,
  });

  // ⚠️ התמונה **אינה** נכנסת לרשומת ההזמנה. היא יושבת ב-sketches/<id>
  //  בלבד, ולכן listenAllOrders — שמוריד את כל עץ ההזמנות בכל פתיחה של
  //  admin / יום עבודה / תחנת בדיקה / שרטט / חשבוניות — אינו גורר אותה.
  //  זה כל ההבדל בין רשימה של 45KB לרשימה שגדלה בלי גבול.
  const sketchSrc = record.sketch || null;
  delete record.sketch;

  await _lgDb.ref('orders/' + id).set(record);

  if (sketchSrc) {
    // ⚠️ מכאן ואילך כישלון בכתיבת התמונה הוא כישלון של ההעלאה כולה.
    //  קודם היה עותק מוטבע שהציל; עכשיו אין. הזמנה עם hasSketch:true בלי
    //  תמונה היא הדבר הגרוע ביותר — הלקוח בטוח ששלח, והמפעל רואה ריק.
    //  upload.html תופס את החריגה, מדווח על הקובץ הזה בלבד, וניסיון חוזר
    //  דורס את אותו מזהה בלי לשכפל.
    const ok = await lgSaveSketch(id, sketchSrc);
    if (!ok) throw new Error('התמונה לא נשמרה — נסה שוב');
  }
  return id;
}

async function updateOrder(id, fields) {
  if (!id || id === 'null' || id === 'undefined') throw new Error('updateOrder: id לא תקין — ' + id);
  const update = _lgClean({ ...fields, updatedAt: Date.now() });
  if (fields.stage !== undefined) update.status = lgStageToStatus(fields.stage);
  await _lgDb.ref('orders/' + id).update(update);
}

async function deleteOrder(id) {
  if (!id) throw new Error('deleteOrder: id חסר');
  await _lgDb.ref('orders/' + id).remove();
}

// ─── 5. קריאה ────────────────────────────────────────────────────────

async function getAllOrders() {
  const snap = await _lgDb.ref('orders').once('value');
  if (!snap.exists()) return [];
  return Object.values(snap.val()).map(lgNormalizeOrder).filter(Boolean);
}

// האזנה בזמן אמת — מחזיר פונקציית ניתוק
//   const off = listenAllOrders(orders => { ... });
//   off(); // לניתוק
// onError אופציונלי — בלעדיו כשל הרשאה/רשת נבלע בשקט והדף נשאר בטעינה לנצח.
function listenAllOrders(callback, onError) {
  const ref     = _lgDb.ref('orders');
  const handler = snap => {
    if (!snap.exists()) { callback([]); return; }
    callback(Object.values(snap.val()).map(lgNormalizeOrder).filter(Boolean));
  };
  ref.on('value', handler, err => {
    console.error('[firebase-db] listenAllOrders failed:', err);
    if (typeof onError === 'function') onError(err);
  });
  return () => ref.off('value', handler);
}

// האזנה לפי לקוח — לפורטל. מסוננת בשאילתת Firebase עצמה לפי clientPhone
// (לא קריאת-כל-ההזמנות + סינון בצד הלקוח) — כי ברגע שחוקי Firebase ננעלים,
// לקוח לא יורשה לקרוא הזמנות של אחרים בכלל. clientPhone הוא הזיהוי היציב
// שכל הזמנה מקבלת אוטומטית (saveOrder/saveSubmission), לא orderClient
// (מחרוזת שם שיכולה להשתנות ולנתק היסטוריה).
function listenClientOrders(clientPhone, callback) {
  const phone = _lgNormalizePhone(clientPhone || '');
  if (!phone) { callback([]); return () => {}; }
  const ref     = _lgDb.ref('orders').orderByChild('clientPhone').equalTo(phone);
  const handler = snap => {
    if (!snap.exists()) { callback([]); return; }
    callback(Object.values(snap.val()).map(lgNormalizeOrder).filter(Boolean));
  };
  ref.on('value', handler);
  return () => ref.off('value', handler);
}

// ─── 6. יום עבודה ────────────────────────────────────────────────────

async function getWorkDay() {
  const snap = await _lgDb.ref('workday').once('value');
  if (!snap.exists()) return { date: _lgToday(), inWork: [], inChisum: [], itemsSel: {} };
  return snap.val();
}

// update ולא set — set היה מוחק כל מפתח שלא נכלל ב-data, ובפרט את
// workday/checkState (התקדמות הבדיקה בתחנה) ואת inChisum (תור התחנה), שנכתבים
// על-ידי check-station.html ולא מופיעים באובייקט של הקורא. workday.html כבר
// נכווה מזה ומגדיר לעצמו גרסה מקומית עם update; זה מיישר גם את הגרסה המשותפת.
async function saveWorkDay(data) {
  await _lgDb.ref('workday').update(_lgClean({ ...data, updatedAt: Date.now() }));
}

// ─── 8. Session / Auth ──────────────────────────────────────────────
//
//  sessionStorage הוא כאן מטמון-תצוגה בלבד (שם/role להצגה מיידית) —
//  לא מקור ההרשאה. מקור ההרשאה האמיתי הוא Firebase Authentication
//  (firebase.auth().currentUser), נבדק ב-lgRequireAuthAsync בכל דף מוגן.
//  אי אפשר "לזייף" גישה יותר דרך קונסולת הדפדפן — צריך session אמיתי
//  שנוצר רק דרך lgLoginByPhone (סעיף 11 למטה).

// הטלפון של המשתמש המחובר = המפתח ב-users/. נגזר מהאימייל המלאכותי
// ({phone}@luzglass.local) ולא מ-uid: משתמשים שנוצרו דרך Admin SDK קיבלו
// uid == טלפון, אבל createUserWithEmailAndPassword בדפדפן לא מאפשר לקבוע
// uid — Firebase מגריל אותו. האימייל הוא המזהה היחיד שנכון בשני המקרים.
function _lgPhoneFromAuthUser(fbUser) {
  const fromEmail = String(fbUser && fbUser.email || '').split('@')[0];
  return _lgNormalizePhone(fromEmail || (fbUser && fbUser.uid) || '');
}

function lgGetSession()      { try { return JSON.parse(sessionStorage.getItem('lgSession') || '{}'); } catch(e) { return {}; } }
function lgSetSession(data)  { sessionStorage.setItem('lgSession', JSON.stringify(data)); }
function lgClearSession()    { sessionStorage.removeItem('lgSession'); }

async function lgLogout() {
  lgClearSession();
  try { await firebase.auth().signOut(); } catch(e) { console.warn('[Auth] signOut:', e); }
  window.location.href = 'login.html';
}

// שער הרשאה אמיתי — לקרוא בתחילת כל דף מוגן:
//   await lgRequireAuthAsync('admin');   // או 'client', וכו'
// ממתין שFirebase יקבע אם יש משתמש מחובר בפועל, שולף role טרי מ-Firebase
// (לא סומך על sessionStorage), ומפנה ל-login.html אם אין התאמה.
//  הדף נקשר לזהות אחת ונשאר קשור אליה.
//
//  onAuthStateChanged אינו אירוע חד-פעמי — הוא ממשיך לירות לכל אורך חיי הדף.
//  Firebase Auth שומר את המשתמש ב-localStorage, שמשותף לכל הלשוניות של אותו
//  אתר, בעוד lgSession יושב ב-sessionStorage ששייך ללשונית אחת. לכן התחברות
//  בלשונית אחת שינתה בשקט את הזהות בכל השאר: לשונית פורטל שהייתה פתוחה על
//  לקוח קיבלה את המשתמש החדש, כתבה אותו ל-lgSession, והמסך התחיל לומר
//  "שלום בן לוז". גרוע מכך — upload.html קורא את lgSession ברגע השליחה,
//  ולכן הסקיצה נרשמה על שם המשתמש שהוחלף ולא על הלקוח שהעלה אותה.
//
//  עכשיו: הרענון הרגיל של הטוקן (אותו uid) לא נוגע בכלום, והחלפת משתמש
//  אמיתית מסיימת את הסשן בלשונית הזו במקום לאמץ אותה בשקט. עדיף להחזיר
//  אותך למסך ההתחברות מאשר להמשיך לעבוד בזהות שלא ביקשת.
function _lgNextParam() {
  try {
    const p = String(location.pathname || '').split('/').pop() + String(location.search || '');
    return /^[a-z][a-z0-9-]*\.html/.test(p) && !/^login\.html/.test(p) ? '?next=' + encodeURIComponent(p) : '';
  } catch (e) { return ''; }
}
function lgRequireAuthAsync(role) {
  return new Promise((resolve) => {
    let boundUid = null;   // ה-uid שהדף הזה נקשר אליו
    firebase.auth().onAuthStateChanged(async (fbUser) => {
      //  לא מחובר → כניסה, ואחריה חזרה לדף הזה (ברקוד: הסריקה פותחת לשונית חדשה, 17/11)
      if (!fbUser) { lgClearSession(); window.location.href = 'login.html' + _lgNextParam(); resolve(null); return; }

      if (boundUid) {
        if (fbUser.uid === boundUid) return;   // חידוש טוקן — אותו אדם, אין מה לעשות
        lgClearSession();
        window.location.href = 'login.html?switched=1';
        return;
      }

      try {
        const phone = _lgPhoneFromAuthUser(fbUser);
        const snap  = await _lgDb.ref('users/' + phone).once('value');
        const u     = snap.val();
        if (!u || (role && u.role !== role && u.role !== 'admin')) {
          lgClearSession();
          window.location.href = 'login.html';
          resolve(null);
          return;
        }
        const session = {
          id:          u.id,
          name:        (u.businessName || '').trim() || u.name,
          role:        u.role,
          phone:       u.phone || phone,
          isMainAdmin: !!u.isMainAdmin,
          uid:         fbUser.uid,   // כדי שכתיבה תוכל לאמת מול מי שבאמת מחובר
          loginTime:   Date.now()
        };
        boundUid = fbUser.uid;
        lgSetSession(session);
        window._lgSession = session; // תאימות לאחור — דפים ישנים קוראים ישירות מהמשתנה הזה
        resolve(session);
      } catch(e) {
        console.error('[Auth] lgRequireAuthAsync:', e);
        window.location.href = 'login.html';
        resolve(null);
      }
    });
  });
}

//  מי מחובר עכשיו באמת, לפי Firebase Auth ולא לפי מטמון התצוגה.
//  כל כתיבה שנרשמת על שם מישהו חייבת לעבור כאן: lgSession הוא מטמון, והוא
//  זה שהחליף זהות מתחת לידיים והכניס סקיצות של לקוח על שם בן לוז.
//  מחזיר null אם אין משתמש, או אם הוא אינו זה שהדף נקשר אליו.
function lgVerifiedSession() {
  const sess   = lgGetSession();
  const fbUser = (typeof firebase !== 'undefined' && firebase.auth) ? firebase.auth().currentUser : null;
  if (!fbUser || !sess || !sess.phone) return null;
  if (sess.uid && sess.uid !== fbUser.uid) return null;
  if (_lgPhoneFromAuthUser(fbUser) !== _lgNormalizePhone(sess.phone)) return null;
  return sess;
}

// ─── 9. נרמול הזמנה ──────────────────────────────────────────────────

function lgNormalizeOrder(o) {
  if (!o || !o.id) return null;
  const stage  = o.stage ?? lgStatusToStage(o.status || '') ?? '';
  return {
    id:            o.id,
    stage,
    status:        lgStageToStatus(stage),
    orderClient:   o.orderClient  || o.client     || '—',
    orderNum:      o.orderNum     || o.refNum      || '',
    sketchName:    o.sketchName   || o.type        || o.desc || '',
    // תאריך האיסוף שהלקוח קובע בפורטל. confirmPick כתב אותו ל-Firebase מאז
    // ומתמיד, אבל הוא לא היה ברשימה כאן — ולכן נמחק בדרך חזרה לכל מסך,
    // כולל הפורטל שכתב אותו וכולל לוח האיסופים באדמין. אותה תבנית כמו
    // chisumArrivedIdxs ו-itemType.
    pickedDate:    o.pickedDate    || '',
    pickupDateRaw: o.pickupDateRaw || '',
    // סיכום החשבונית — ולא הרשומה המלאה. hashavshevetInvoice מחזיקה גם
    // response באורך 4000 תווים ו-requestSample, וזה נכפל בכל הזמנה בצומת
    // שכל דף מוריד במלואו. ר' scripts/test-sketch-storage.js.
    // מי שצריך את הגולמי קורא אותו נקודתית מ-orders/<id>/hashavshevetInvoice.
    invoice:       o.hashavshevetInvoice ? {
      reference:  o.hashavshevetInvoice.reference || '',
      total:      Number(o.hashavshevetInvoice.total) || 0,
      sentAt:     Number(o.hashavshevetInvoice.sentAt) || 0,
      documentId: o.hashavshevetInvoice.documentId || '',
      simulated:  !!o.hashavshevetInvoice.simulated,
      httpOk:     !!o.hashavshevetInvoice.httpOk,
    } : null,
    // האסמכתא שנשלחה בפועל לחשבשבת. אותו טעם בדיוק כמו invoice למעלה —
    // orders/<id>/hashavshevet מחזיקה response באורך 4000 תווים
    // ו-requestSample, וזה נכפל בכל הזמנה בצומת שכל דף מוריד במלואו.
    //
    // למה זה כאן בכלל: זה המספר שרשום על המסמך בחשבשבת, והוא מה שמאפשר
    // למצוא הזמנה כשמסתכלים על החשבונית שם. הוא נקרא מהרשומה ולא מחושב
    // ממספר ההזמנה, כי חישוב היה מציג אסמכתא גם להזמנה שמעולם לא נשלחה —
    // מספר שמצביע על מסמך שלא קיים.
    // תיקונים שנעשו אחרי ששורה נשלחה לחשבשבת וממתינים לעדכון ידני שם
    // (דף "תיקון הזמנות"). מפתח → רשומה, כמו ב-Firebase.
    hsCorrections: (o.hsCorrections && typeof o.hsCorrections === 'object') ? o.hsCorrections : null,
    removedItems:  (o.removedItems && typeof o.removedItems === 'object') ? o.removedItems : null,
    hsOrder:       o.hashavshevet ? {
      reference:  o.hashavshevet.reference || '',
      sentAt:     Number(o.hashavshevet.sentAt) || 0,
      httpOk:     !!o.hashavshevet.httpOk,
      simulated:  !!o.hashavshevet.simulated,
    } : null,
    glass:         o.glass        || '',
    glassFullName: o.glassFullName|| o.glass       || '',
    finish:        o.finish       || '',
    area:          o.area         || '',
    total:         Number(o.total)|| 0,
    date:          o.date         || '',
    phone:         o.phone        || '',
    //  CNC תמיד נוסע דרך מפעל החיסום (בן, 2/12) — כל המסכים בודקים it.chisum, ולכן הוא מסומן כאן
    items:         (Array.isArray(o.items) ? o.items
                   : (o.items && typeof o.items === 'object') ? Object.values(o.items)
                   : []).map(it => (it && !it.chisum && lgItemIsCnc(it)) ? Object.assign({}, it, { chisum: true }) : it),
    panels:        o.panels       || [],
    notes:         o.notes        || '',
    // תת-שלב ויזואלי בתוך תור הסקיצות, לא שלב. מסומן כשמי שעובר על
    // הסקיצות אישר אותה, ונקרא רק בתור הסקיצות ובפורטל. stage לא מושפע.
    sketchSeenAt:  o.sketchSeenAt || 0,
    // צרופות — "גרפיקה חלבי" / "שרטוט פרזול" (בן, 10/11, order-attachments.js)
    attachments:   o.attachments || null,
    //  המספר הבא לצרופה — לא חוזר אחורה גם אחרי "הפרד" (מוקצה בטרנזקציה, order-attachments.js)
    attNext:       o.attNext ?? null,
    // מרכזן (10/11): "נראה כמו גרפיקה חלבי — לצרף?" — נכתב רק בשרת (api/_attach-suggest.js)
    attachSuggest: (o.attachSuggest && typeof o.attachSuggest === 'object') ? o.attachSuggest : null,
    // משלוח לשרטט (בן, 10/11) — נכתב רק בשרת (api/_drafter-batch.js)
    drafterBatch:  o.drafterBatch ?? null,
    drafterHold:   o.drafterHold ?? null,
    source:        o.source       || 'sketch',
    // הזמנה מאתר Mirala (בן, 8/12) — סיכום לתצוגה בלבד; בלי קישור המעקב (token)
    mirala:        o.mirala ? {
      num:       String(o.mirala.num || ''), total: Number(o.mirala.total) || 0, shipPrice: Number(o.mirala.shipPrice) || 0,
      ship:      o.mirala.ship || {}, email: String(o.mirala.email || ''), biz: o.mirala.biz || null, paidAt: Number(o.mirala.paidAt) || 0,
      phone:     String((o.manualNotify && o.manualNotify.phone) || ''),
    } : null,
    // סקיצה שהגיעה ב-WhatsApp (source:'whatsapp') — אפיון 2026-10-04 §4.
    // נכתבים רק בשרת, ונקראים בתור: פילטר לקוח, "לא מזוהה", ו"טופל וטרם
    // נשלח עדכון". waPage/waPages — עמוד מתוך PDF; בתמונה 1/1.
    waMessageId:   o.waMessageId  || '',
    waPage:        Number(o.waPage)  || 0,
    waPages:       Number(o.waPages) || 0,
    waSender:      o.waSender     || '',
    waReceivedAt:  Number(o.waReceivedAt) || 0,
    waUnassigned:  !!o.waUnassigned,
    // הזמנת טקסט מוואטסאפ (בן, 20/10) — "כפולה?" כשמספר ההזמנה של הלקוח כבר קיים
    waText:        !!o.waText,
    waDuplicateOf: o.waDuplicateOf || '',
    // מרכזן — תמונה לדוגמה (שיפור 1, 11/11): נכתבים רק בשרת (api/_sample-suspect.js).
    // sampleSuspect → תג "אולי דוגמה" בתור; isSample → בן סימן "דוגמה" — התור מסתיר אותה
    sampleSuspect: o.sampleSuspect === true,
    isSample:      o.isSample === true,
    // 🗑 נמחקה מתור הסקיצות (בן, 23/11) — מוסתרת בתור ובפורטל, אפשר להחזיר מהסל
    sqDeletedAt:   Number(o.sqDeletedAt) || 0,
    sampleText:    typeof o.sampleText === 'string' ? o.sampleText : '',
    // קבוצת WhatsApp שממנה הגיעה הסקיצה — לשם יוצא "הסקיצות טופלו" (06/10)
    waGroup:       o.waGroup      || '',
    waGroupName:   o.waGroupName  || '',
    // סקיצה שהגיעה במייל (source:'email') — אפיון 2026-10-20 §3.2. אותם
    // שדות כמו wa* למעלה, נכתבים רק בשרת (api/_email-inbound.js).
    // emailThreadId — השרשרת שאליה תצא התשובה "טופל".
    emailMessageId:  o.emailMessageId  || '',
    emailThreadId:   o.emailThreadId   || '',
    emailFrom:       o.emailFrom       || '',
    emailReceivedAt: Number(o.emailReceivedAt) || 0,
    emailPage:       Number(o.emailPage)  || 0,
    emailPages:      Number(o.emailPages) || 0,
    emailUnassigned: !!o.emailUnassigned,
    // הזמנה מזגאגי (source:'zgagi') — אפיון 2026-11-01. zgagi נכתב רק בשרת
    // (api/_zgagi-inbound.js); zgagiUpdatedAt = הזגג תיקן אחרי השליחה, והסקיצה
    // הוחלפה → תווית אדומה "עודכן מזגאגי" (lgZgagiUpdatedTag).
    zgagi:          (o.zgagi && typeof o.zgagi === 'object') ? o.zgagi : null,
    zgagiUpdatedAt: Number(o.zgagiUpdatedAt) || 0,
    hardware:       Array.isArray(o.hardware) ? o.hardware : [],
    // הקבלה של "שלח עדכון ללקוח". sentAt נכתב רק אחרי הצלחה אמיתית, ולכן
    // ניסיון שנכשל מגיע כאן עם sentAt:0 — עדיין ממתין לעדכון.
    sketchAck:     (o.sketchAck && typeof o.sketchAck === 'object') ? {
      sentAt:      Number(o.sketchAck.sentAt)      || 0,
      outboxKey:   o.sketchAck.outboxKey   || '',
      attemptedAt: Number(o.sketchAck.attemptedAt) || 0,
      httpStatus:  Number(o.sketchAck.httpStatus)  || 0,
      waMessageId: o.sketchAck.waMessageId || '',
    } : null,
    //  מה קרה כשהדף ניסה לשלוח "מוכן" (workday.html _wdReadyTry, בן 19/11) — לבירור בלבד
    readyTry:      (o.readyTry && typeof o.readyTry === 'object') ? {
      at:     Number(o.readyTry.at) || 0,
      status: String(o.readyTry.status || ''),
      detail: String(o.readyTry.detail || ''),
    } : null,
    // אותה קבלה לערוץ המייל: { <kind>: { sentAt, key } }, נכתבת רק בשרת
    // (_email-outbox.js) אחרי שהסקריפט ב-Gmail שלח. בלעדיה הזמנת מייל שטופלה
    // נשארת "ממתינה לעדכון" לנצח (אביבי, 29/10).
    emailNotices:  (o.emailNotices && typeof o.emailNotices === 'object') ? o.emailNotices : null,
    urgent:        o.urgent       || false,
    sketch:        o.sketch       || null,
    // סימן בלבד — מאפשר למסך לדעת שיש סקיצה בלי להוריד אותה
    hasSketch:     !!(o.hasSketch || o.sketch),
    files:         o.files        || [],
    type:          o.type         || '',
    cat:           o.cat          || '',
    quality:       o.quality      || '',
    sand:          o.sand         || false,
    // תוספות שהלקוח ביקש בבחירת הפרזול. הרשימה הזאת היא לבנה:
    // שדה שאינו נקוב כאן חוזר undefined בכל דף, ולכן בחירה
    // שלא נרשמה כאן נעלמת בדרך למפעל בלי שאף אחד יראה שגיאה.
    supportBar:    o.supportBar   || false,
    blackTrim:     o.blackTrim    || false,
    // חמישה סימוני תהליך נכתבים יחד ב-saveOrderToStorage (workday.html),
    // ושניים מהם — inspectionStatus ו-temperingStatus — נשכחו כאן. התוצאה
    // הייתה שהם נכתבים ל-Firebase ולא חוזרים בקריאה: 12 הזמנות בייצור
    // נושאות אותם, וכל קוד שיקרא אותם יקבל undefined בלי שום שגיאה.
    // אותה רשימה לבנה שמתוארת למעלה, ואותה מלכודת.
    workdayStatus:    o.workdayStatus    || '',
    readyStatus:      o.readyStatus      || '',
    inspectionStatus: o.inspectionStatus || '',
    temperingStatus:  o.temperingStatus  || '',
    chisumArrived:     o.chisumArrived   || false,
    chisumReportId:    o.chisumReportId  || null,
    chisumReportNum:   o.chisumReportNum || null,
    chisumSentAt:      o.chisumSentAt    || null,
    // גולמי, בדיוק כפי ש-Firebase החזיר. הפענוח קורה במקום אחד בלבד —
    // lgArrivedIdxs — ושתי הצורות אינן תואמות: Object.keys מחזיר מערך של
    // אינדקסים ([0,7]), ואילו lgArrivedIdxs מפרש מערך כמערך בוליאנים לפי
    // מיקום. הנרמול הזה הפך "רק פריט 3 הגיע" ל"פריטים 1,2,3 הגיעו",
    // ו"רק פריט 0 הגיע" ל"כלום לא הגיע" — בכל דף ובכל הזמנה.
    chisumArrivedIdxs: o.chisumArrivedIdxs ?? null,
    //  "עטפתי" בלשונית אביבי (בן, 17/11) — גולמי, lgAvWrappedIdxs מפענח (מערך או אובייקט).
    //  בלעדיו הסימון נשמר ב-Firebase אבל נמחק בדרך חזרה למסך — "לא נותן לי לסמן".
    avWrap:            (o.avWrap && typeof o.avWrap === 'object') ? o.avWrap : null,
    // דוח הטריפלקס. השדות האלה נכתבים בתחנת הבדיקה ונקראים ביום עבודה,
    // אבל נשמטו מהרשימה כאן — ולכן חזרו undefined לכל דף. טאב הטריפלקס
    // מסנן לפי triplexReportId, ומעולם לא היה יכול להציג שורה אחת.
    triplexArrived:    o.triplexArrived   || false,
    triplexReportId:   o.triplexReportId  || null,
    triplexReportNum:  o.triplexReportNum || null,
    triplexSentAt:     o.triplexSentAt    || null,
    // גולמי, כמו chisumArrivedIdxs ומאותה סיבה — lgArrivedIdxs הוא המפענח היחיד
    triplexArrivedIdxs: o.triplexArrivedIdxs ?? null,
    // פאנלים שנסגרו ב"סיום בדיקה" — ירדו מהרשימה ולא חוזרים אליה
    chisumClosedIdxs:   o.chisumClosedIdxs   ?? null,
    triplexClosedIdxs:  o.triplexClosedIdxs  ?? null,
    //  צבע ו-CNC (בן, 2/12) — בלעדיהם כאן הסימונים נמחקים בכל טעינה
    paintSentAt:        o.paintSentAt        || null,
    paintBackAt:        o.paintBackAt        || null,
    cncSentAt:          o.cncSentAt          || null,
    cncArrivedIdxs:     o.cncArrivedIdxs     ?? null,
    cncClosedIdxs:      o.cncClosedIdxs      ?? null,
    // שבר בחיסום (בן, 10/11) — גולמי, lgBrokenOpen מפענח. בלעדיו הנרמול היה מעלים
    // את השבור מכל מסך, והכרטיס בחיסום והתג בתחנת החשבוניות לא היו מופיעים.
    brokenChisum:       o.brokenChisum       ?? null,
    // מה שיום העבודה כבר סיים או מסר — גולמי, lgWorkdayLeft מפענח.
    // בלעדיו כאן, הזמנה חלקית הייתה נשכחת בכל טעינה ומתקדמת כולה שוב.
    wdDoneIdxs:         o.wdDoneIdxs         ?? null,
    // הובלות (בן, 6/12): זכוכית שנבדקה ונמצאת על העגלה — {אינדקס: true}. בלעדיו הסימונים נמחקים בכל טעינה
    dlvChecked:         o.dlvChecked         ?? null,
    // הזמנה חלקית שמחכה ב"בנה יום עבודה" עם הפריטים שנותרו
    wdPartial:          !!o.wdPartial,
    // הזמנת בדיקה — רצה בכל התהליך הרגיל אבל לא נפתחת בחשבשבת. חייב לעבור
    // כאן, אחרת אף מסך לא יוכל לסמן אותה ככזו והיא תיראה כמו הזמנה אמיתית.
    isTest:         !!o.isTest,
    deliveryClient: !!o.deliveryClient,
    // שוטף 30 — הלקוח אוסף לאורך החודש ומחויב פעם אחת בסופו. מסומן על
    // ההזמנה ולא רק על הלקוח, כדי שהזמנה תזכור באיזה משטר היא נפתחה גם
    // אם ההגדרה של הלקוח תשתנה מאוחר יותר.
    monthlyBilling: !!o.monthlyBilling,
    createdAt:     o.createdAt    || 0,
    optyAt:        o.optyAt       || 0,
    updatedAt:     o.updatedAt    || 0,
    // שדות "נעילת מחיר" ולקוח — היו נמחקים בשקט כאן, ולכן הנעילה מעולם לא
    // באמת עבדה (lgLockAndAdvance בודק !order.totalFinal על אובייקט שעבר
    // כאן, ותמיד קיבל undefined). totalFinal/pricesLockedAt נשארים בלי
    // ברירת מחדל מאולצת — 0 הוא ערך נעילה אמיתי אפשרי, שונה מ"לא ננעל".
    totalFinal:    o.totalFinal,
    totalM2:       o.totalM2      || 0,
    pricesLockedAt:o.pricesLockedAt || null,
    lockedItems:   Array.isArray(o.lockedItems) ? o.lockedItems : [],
    frozenPrices:  (o.frozenPrices && typeof o.frozenPrices === 'object') ? o.frozenPrices : null,
    frozenMinArea: (o.frozenMinArea && typeof o.frozenMinArea === 'object') ? o.frozenMinArea : null,
    customerId:    o.customerId   || '',
    businessName:  o.businessName || '',
    // הזמנה ידנית (sq-new-order.js, 13/11). priceClient — שם הכרטיס למחירון
    // (lgPriceClientName) כשהלקוח מזדמן ו-orderClient הוא השם הפרטי.
    // manualNotify — הנייד לתצוגה בלבד; הרשומה המהימנה ב-waMeta/manualOrders.
    // manualNotifySaved — השרת אישר את הרשומה. ⚠️ בלי השורות האלה הנרמול
    // מוחק אותם בדרך לכל מסך, ו"מוכן" ביום עבודה לא היה רואה את הנייד.
    priceClient:   o.priceClient  || '',
    privateName:   o.privateName  || '',
    manualNotify:  (o.manualNotify && typeof o.manualNotify === 'object') ? {
      phone:    String(o.manualNotify.phone || ''),
      original: o.manualNotify.original === 'paper' ? 'paper' : 'send',
    } : null,
    manualNotifySaved: !!o.manualNotifySaved,
    clientPhone:   o.clientPhone  || '',
    vatId:         o.vatId        || '',
    paymentStatus: o.paymentStatus|| 'unpaid',
    // תחנת הבקרה לחשבונית — ר' INVOICE_STATION_BUILD.md חלק ה. שני שדות
    // נפרדים ובכוונה, ו-stage לא נוגע בהם. חייבים לעבור כאן: שדה שלא רשום
    // ברשימה הזו נמחק בשקט בדרך לכל מסך, וזה כבר הכשיל ארבע פעמים.
    // (כתוב כאן ולא בפונקציית עזר — בדיקות טוענות את lgNormalizeOrder לבדה.)
    invoiceCheck:  (o.invoiceCheck && typeof o.invoiceCheck === 'object') ? {
      verifiedAt:   Number(o.invoiceCheck.verifiedAt) || 0,
      verifiedBy:   o.invoiceCheck.verifiedBy   || '',
      itemsHash:    o.invoiceCheck.itemsHash    || '',
      note:         o.invoiceCheck.note         || '',
      revokedAt:    Number(o.invoiceCheck.revokedAt) || 0,
      revokedBy:    o.invoiceCheck.revokedBy    || '',
      revokeReason: o.invoiceCheck.revokeReason || '',
    } : null,
    // בלי מספר מסמך אין חשבונית — החלטה 1 של בן: המספר חובה
    invoiceDone:   (o.invoiceDone && typeof o.invoiceDone === 'object' && o.invoiceDone.docNumber) ? {
      markedAt:  Number(o.invoiceDone.markedAt) || 0,
      markedBy:  o.invoiceDone.markedBy || '',
      docNumber: String(o.invoiceDone.docNumber),
    } : null,
    // חשבונית חלקית (בן, 2/11): מספר פריט → מספר המסמך שבו חויב. ר' lgInvoiceablePieces
    // ⚠️ יושב בתוך invoiceDone ולא כשדה משלו: החוקים כבר אוסרים על לקוח ליצור
    // הזמנה עם invoiceDone, ולכן לקוח לא יכול לסמן מראש חתיכות כ"חויבו" — בלי
    // שינוי חוקים. invoiceDone בלי docNumber = עדיין לא נסגרה (למעלה: null).
    invoicePieces: (o.invoiceDone && o.invoiceDone.pieces && typeof o.invoiceDone.pieces === 'object')
      ? Object.keys(o.invoiceDone.pieces).reduce((m, k) => {
          if (/^\d+$/.test(k) && o.invoiceDone.pieces[k]) m[k] = String(o.invoiceDone.pieces[k]);
          return m;
        }, {})
      : {},
    _isSub:        String(o.id).startsWith('sub_')
  };
}

// ─── 9א. תחנת הבקרה לחשבונית ──────────────────────────────────────────
//
//  הייצור הולך לפי הסקיצה; הפריטים הם העתקה ידנית שלה. התחנה משווה ביניהם
//  לפני שמפיקים חשבונית ידנית בחשבשבת. המערכת היא הבקרה — לא המנפיקה.
//
//  invoiceCheck = { verifiedAt, verifiedBy, itemsHash, note }      — "אומתה"
//                 + revokedAt, revokedBy, revokeReason              — בוטל האימות
//  invoiceDone  = { markedAt, markedBy, docNumber }                 — "הופקה חשבונית"
//
//  החלטות בן (2026-09-28): מספר המסמך חובה · חשבונית אחת יכולה לכסות כמה
//  הזמנות · רק בן (isMainAdmin) מבטל אימות, עם סיבה, ורק לפני שהופקה חשבונית.

// טביעת אצבע של הפריטים ברגע האימות. בלעדיה "מאומתת" היא הבטחה ריקה:
// מאמתים ב-10:00, מישהו משנה ב-11:00, ומפיקים ב-14:00 על הבדיקה של 10:00.
// נכנס רק מה שהאימות בודק — מה החתיכה ומה המידות — ובסדר של ההזמנה, כי
// שתי חתיכות שהחליפו מקום הן שני פריטים שונים מול הסקיצה.
function lgItemsHash(items) {
  const list = Array.isArray(items) ? items
             : (items && typeof items === 'object') ? Object.values(items) : [];
  const s = JSON.stringify(list.filter(it => it && typeof it === 'object').map(it => [
    String(it.sku || ''),
    Math.round(Number(it.w) || 0),
    Math.round(Number(it.h) || 0),
    String(it.glassFullName || it.name || ''),
  ]));
  // FNV-1a 32 — לא הגנה מפני זדון, רק זיהוי שינוי. דטרמיניסטי בכל דפדפן.
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return list.length + ':' + h.toString(16).padStart(8, '0');
}

// חשבונית שהופקה פעם דרך ה-API (hashavshevetInvoice) — לפני שהתחנה קיימת.
// היא כבר חויבה, ולכן לא חוזרת לאימות.
function _lgLegacyInvoiced(o) {
  const inv = o && o.invoice;
  return !!(inv && inv.sentAt && (inv.httpOk || inv.simulated));
}

//  המצב של הזמנה בתחנה. null = ההזמנה לא בתחנה (עוד לא נאספה).
//    'pending'   ממתינה לאימות
//    'verified'  מאומתת, והפריטים לא השתנו מאז
//    'changed'   אומתה, אבל הפריטים השתנו אחרי האימות — חוזרת לבדיקה, בדגל אדום
//    'invoiced'  הופקה חשבונית — יוצאת מהתהליך
//  המקום היחיד שמחליט. מסך לא גוזר מצב בעצמו.
const LG_INVOICE_STATES = ['pending', 'verified', 'changed', 'invoiced'];
//  חשבונית לפני איסוף (בן, 19/11: "לפעמים מוציאים חשבונית לפני שהלקוח אוסף"):
//  מוכן לאיסוף / ממתין להובלה נכנסים לתחנה בלשונית משלהם (scope 'ready'), וכשמסמנים
//  חשבונית — נשאלים אם להעביר לנאסף. כשהיא תיאסף אחר כך היא כבר 'invoiced' ולא חוזרת.
const LG_EARLY_INVOICE_STAGES = ['done', 'delivery'];
function lgEarlyInvoiceStage(o) { return !!o && LG_EARLY_INVOICE_STAGES.includes(o.stage); }

// ── חשבונית חלקית (בן, 2/11) ──
//  הלקוחות האלה מקבלים סחורה כל יום. מה שחזר מחיסום ונסגר ב"סיום בדיקה" יוצא
//  אליהם באותו יום, גם כשההזמנה עוד לא שלמה — והחשבונית כוללת בדיוק מה שיצא.
//  בחשבשבת מושכים חלק מההזמנה; מה שלא נמשך נשאר פתוח, ונמשך בחשבונית הבאה.
//  invoiceDone/pieces/<מספר פריט> = מספר המסמך (בהזמנה המנורמלת: invoicePieces). הודעת "מוכן" לא משתנה — רק כשהכל חזר.
//  לפי מפתח הכרטיס בחשבשבת (customerId), כמו LG_MIN_AREA.
const LG_PARTIAL_INVOICE_ACCOUNTS = ['9117', '14201'];   // נאור חזקיה, המקום לאמבט
function lgPartialInvoiceOrder(o) {
  return !!o && LG_PARTIAL_INVOICE_ACCOUNTS.includes(String(o.customerId || ''));
}
//  הפריטים שאפשר לחייב עכשיו (מספרי פריט, ממוינים):
//    נאספה — כל מה שעוד לא חויב.
//    לקוח חלקי, בחיסום — מה שחזר ונסגר ב"סיום בדיקה", פחות מה שכבר חויב.
//  ⚠️ כש"סיום בדיקה" משלים הזמנה, workday מוחק את רשימות הסגורים — לכן מה
//  שחויב נשמר ב-invoicePieces ולא נגזר מהן.
function lgInvoiceablePieces(o) {
  if (!o) return [];
  const n = (o.items || []).length;
  const billed = o.invoicePieces || {};
  let idxs;
  if (o.stage === 'collected' || lgEarlyInvoiceStage(o)) idxs = Array.from({ length: n }, (_, i) => i);
  else if (o.stage === 'chisum' && lgPartialInvoiceOrder(o)) {
    idxs = [...new Set(lgArrivedIdxs(o.chisumClosedIdxs).concat(lgArrivedIdxs(o.triplexClosedIdxs)))].sort((a, b) => a - b);
  } else return [];
  return idxs.filter(i => i < n && !billed[i]);
}
//  כל מספרי החשבונית של הזמנה — מלאה + חלקיות (תווית 🧾 בלוח, בן 19/11).
//  חשבונית ישנה שהופקה דרך ה-API (לפני התחנה) — בלי מספר: [''].
function lgOrderInvoiceDocs(o) {
  if (!o) return [];
  const d = [...new Set([o.invoiceDone && o.invoiceDone.docNumber, ...Object.values(o.invoicePieces || {})].filter(Boolean).map(String))];
  return d.length ? d : (_lgLegacyInvoiced(o) ? [''] : []);
}
//  מספרי המסמכים שכבר כיסו חלק מההזמנה (לתצוגה: "4 חתיכות כבר בחשבונית 67400")
function lgPartialInvoiceDocs(o) {
  return [...new Set(Object.values((o && o.invoicePieces) || {}).map(String))];
}

//  האימות בתוקף: נעשה, לא בוטל, והפריטים לא השתנו מאז
function _lgCheckOk(o) {
  const c = o && o.invoiceCheck;
  return !!(c && c.verifiedAt && !c.revokedAt && c.itemsHash === lgItemsHash(o.items));
}

function lgInvoiceState(o) {
  if (!o) return null;
  const early = o.stage === 'chisum' && lgPartialInvoiceOrder(o) && lgInvoiceablePieces(o).length > 0;
  if (o.stage !== 'collected' && !lgEarlyInvoiceStage(o) && !early) return null;
  if ((o.invoiceDone && o.invoiceDone.docNumber) || _lgLegacyInvoiced(o)) return 'invoiced';
  //  כל הפריטים כבר חויבו בחשבוניות חלקיות
  if ((o.stage === 'collected' || lgEarlyInvoiceStage(o)) && Object.keys(o.invoicePieces || {}).length && !lgInvoiceablePieces(o).length) return 'invoiced';
  const c = o.invoiceCheck;
  if (!c || !c.verifiedAt || c.revokedAt) return 'pending';
  return c.itemsHash === lgItemsHash(o.items) ? 'verified' : 'changed';
}

// מונים לקבוצה של הזמנות (לקוח אחד) — מה שמניע את השער.
// השער נפתח כשיש לפחות הזמנה אחת מאומתת. בן, 10/11: מפיקים חשבונית רק על מה
// שסימן — הזמנות שעוד ממתינות או השתנו לא עוצרות את השאר, הן נשארות לחשבונית
// הבאה. החלון מציג רק מאומתות, וכל אחת עם תיבת סימון.
function lgInvoiceCounts(list) {
  const n = { pending: 0, verified: 0, changed: 0, invoiced: 0 };
  (list || []).forEach(o => { const s = lgInvoiceState(o); if (s) n[s]++; });
  n.open = n.pending + n.changed;
  n.gateOpen = n.verified > 0;
  return n;
}

// מספר המסמך מחשבשבת. חובה, ספרות בלבד — זה מה שחשבשבת נותנים.
function lgDocNumberParse(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false, error: 'חובה להקליד את מספר המסמך מחשבשבת' };
  if (!/^\d{1,12}$/.test(s)) return { ok: false, error: 'מספר המסמך הוא ספרות בלבד' };
  return { ok: true, docNumber: String(Number(s)) };
}

// חשבונית כפולה: אותו מספר כבר רשום על הזמנות אחרות, מחוץ לבחירה הנוכחית.
// אותו מספר על כמה הזמנות שנבחרו יחד הוא תקין — חשבונית אחת לכמה הזמנות.
function lgDocNumberConflicts(allOrders, docNumber, selectedIds) {
  const sel = new Set((selectedIds || []).map(String));
  const dn  = String(docNumber);
  //  חשבונית חלקית: המספר כבר על חלק מהזמנה — של הזמנה אחרת, או של אחת הנבחרות
  //  עצמן (חשבונית שנייה לאותה הזמנה היא מסמך אחר, עם מספר אחר)
  const onPieces = o => lgPartialInvoiceDocs(o).includes(dn);
  return (allOrders || []).filter(o => o && (
    (o.invoiceDone && o.invoiceDone.docNumber === dn && !sel.has(String(o.id))) || onPieces(o)));
}

function _lgInvoiceActor() {
  const s = lgVerifiedSession();
  if (!s) throw new Error('לא מחובר — התחבר מחדש ונסה שוב');
  return s;
}

// "✓ סקיצה מאומתת". items = הפריטים כפי שהוצגו לעובד ברגע הלחיצה, ולא
// קריאה מחדש: אם הם השתנו מתחת לידיים שלו, הטביעה לא תתאים והמצב יהיה
// 'changed' — בדיוק מה שצריך לקרות.
async function lgVerifyInvoice(orderId, items, note) {
  if (!orderId) throw new Error('lgVerifyInvoice: orderId חסר');
  const who = _lgInvoiceActor();
  const now = Date.now();
  await _lgDb.ref('orders/' + orderId).update({
    invoiceCheck: _lgClean({
      verifiedAt: now,
      verifiedBy: who.name || who.phone,
      itemsHash:  lgItemsHash(items),
      note:       String(note || '').slice(0, 500),
    }),
    updatedAt: now,
  });
}

// ביטול אימות — בן בלבד, עם סיבה, ורק לפני שהופקה חשבונית.
// לא מוחקים: הרשומה נשארת עם revokedAt, כך שרואים שהיה אימות ומי ביטל ולמה.
function lgCanRevokeInvoiceCheck(session, order) {
  if (!session || !session.isMainAdmin) return false;
  const s = lgInvoiceState(order);
  return s === 'verified' || s === 'changed';
}
async function lgRevokeInvoiceCheck(order, reason) {
  const who = _lgInvoiceActor();
  if (!who.isMainAdmin) throw new Error('רק בן יכול לבטל אימות');
  const r = String(reason || '').trim();
  if (!r) throw new Error('חובה לכתוב סיבה לביטול האימות');
  if (!lgCanRevokeInvoiceCheck(who, order)) throw new Error('אי אפשר לבטל אימות של הזמנה שכבר הופקה לה חשבונית');
  const now = Date.now();
  await _lgDb.ref('orders/' + order.id).update({
    'invoiceCheck/revokedAt':    now,
    'invoiceCheck/revokedBy':    who.name || who.phone,
    'invoiceCheck/revokeReason': r.slice(0, 500),
    updatedAt: now,
  });
}

// ── עריכת מידה בתחנה ────────────────────────────────────────────────────────
//
// למה זה קיים: המידה בפועל התגלתה שונה ממה שהוזן. בחשבשבת מתקנים ב"בטל
// יתרה לאספקה" ושורה חדשה במקומה, כך שהמספור נשמר, וכאן מתקנים את המידה
// עצמה. שינוי מידה משנה את טביעת האצבע, ולכן הזמנה שהייתה "מאומתת" הופכת
// מיד ל"השתנתה" וחוזרת לבדיקה — בכוונה, ובלי לאפס את invoiceCheck ביד:
// הרשומה נשארת ורואים מי אימת ומתי, לפני שהמידה זזה.
//
// המלכודת שנסגרת כאן: המחיר של הזמנה נעולה יושב ב-lockedItems וב-totalFinal
// ולא נגזר מ-items. עדכון w/h בלבד היה משאיר את כרטיס ההזמנה באדמין מציג את
// המידה הישנה ואת המחיר הישן — עוד מקור אמת מקביל. לכן כל עריכה מחשבת את
// שניהם מחדש מאותו מקור: ה-items אחרי השינוי.
//  index — חשבונית חלקית: חתיכה שכבר חויבה לא נערכת (המידה שלה כבר בחשבונית)
function lgCanEditInvoiceItems(order, index) {
  const s = lgInvoiceState(order);
  if (index != null && order && (order.invoicePieces || {})[Number(index)]) return false;
  return s === 'pending' || s === 'verified' || s === 'changed';
}

function lgParseMm(raw, label) {
  const n = Number(String(raw == null ? '' : raw).trim());
  if (!isFinite(n) || n <= 0) throw new Error(label + ' חייב להיות מספר גדול מאפס');
  const mm = Math.round(n);
  if (mm > 10000) throw new Error(label + ' נראה שגוי — ' + mm + ' מ"מ');
  return mm;
}

// מחשב מחדש lockedItems ו-totalFinal מהפריטים המעודכנים, לפי המחיר למ"ר
// שננעל בזמנו. לא פונה למחירונים בכוונה: המחיר של הזמנה נעולה לא משתנה —
// רק השטח שהוא מוכפל בו. פריט שאין לו מחיר נעול נשאר בלי שורה, כמו בנעילה.
function lgRepriceLockedItems(items, prevLocked) {
  const ppm2 = Object.create(null);
  (prevLocked || []).forEach(li => { if (li && li.sku) ppm2[li.sku] = Number(li.pricePerM2) || 0; });
  const lockedItems = [];
  let totalFinal = 0;
  lgGroupByQuantityId(items || []).forEach(g => {
    const rep = g.items[0], qty = g.items.length;
    const sku = rep.sku || '';
    const p   = ppm2[sku] || 0;
    if (!sku || !p) return;
    const area      = lgCalcAreaM2(rep.w || 0, rep.h || 0);
    const lineTotal = Math.round(area * p * qty);
    totalFinal += lineTotal;
    lockedItems.push({
      name: rep.glassFullName || rep.name || '', sku, w: rep.w || 0, h: rep.h || 0,
      area, quantity: qty, quantityGroupId: g.quantityGroupId, pricePerM2: p, lineTotal,
    });
  });
  return { lockedItems, totalFinal };
}

// עריכת המידות של פריט אחד. index הוא המקום ב-items כפי שהוצג לעובד.
async function lgEditInvoiceItem(order, index, next) {
  const who = _lgInvoiceActor();
  if (!order || !order.id) throw new Error('lgEditInvoiceItem: הזמנה חסרה');
  if (!lgCanEditInvoiceItems(order, index)) throw new Error('אי אפשר לערוך פריט שכבר הופקה עליו חשבונית');
  const items = (Array.isArray(order.items) ? order.items : Object.values(order.items || {}))
                  .map(it => Object.assign({}, it));
  const it = items[Number(index)];
  if (!it) throw new Error('הפריט לא נמצא בהזמנה');
  const w = lgParseMm(next && next.w, 'רוחב');
  const h = lgParseMm(next && next.h, 'גובה');
  const oldW = Math.round(Number(it.w) || 0), oldH = Math.round(Number(it.h) || 0);
  if (w === oldW && h === oldH) return { changed: false };

  // הפריט יוצא מקבוצת הכמות: שלוש חתיכות זהות הפכו לשתיים ועוד אחת אחרת.
  // בלי זה הנציג של הקבוצה היה נשאר עם המידה הישנה, והשינוי לא היה מגיע למחיר.
  // גם originalQuantity ו-groupIndex הולכים: חתיכה שיצאה מהקבוצה אינה
  // "2 מתוך 5" יותר, וכל מי שיקרא אותם אחר כך יקבל מספר שקרי.
  if (it.quantityGroupId && items.filter(x => x.quantityGroupId === it.quantityGroupId).length > 1) {
    delete it.quantityGroupId;
    delete it.originalQuantity;
    delete it.groupIndex;
  }
  it.w = w; it.h = h;
  it.editedAt   = Date.now();
  it.editedBy   = who.name || who.phone;
  it.editedFrom = oldW + '×' + oldH;

  const update = { items, updatedAt: Date.now() };
  if (order.pricesLockedAt && Array.isArray(order.lockedItems) && order.lockedItems.length) {
    const r = lgRepriceLockedItems(items, order.lockedItems);
    update.lockedItems = r.lockedItems;
    update.totalFinal  = r.totalFinal;
    update.totalM2     = lgCalcOrderM2({ items });
  }
  lgAddHsCorrection(update, order, Number(index), 'dims', oldW + '×' + oldH, w + '×' + h, it.editedBy);
  await _lgDb.ref('orders/' + order.id).update(update);
  return { changed: true, from: oldW + '×' + oldH, to: w + '×' + h };
}

// ── תיקון הזמנות · מה שחשבשבת צריכה לקבל ידנית ──────────────────────────────
//
// חשבשבת מקבלת מאיתנו רק פתיחה של הזמנה. אין שם מחיקה, ביטול או עדכון שורה
// דרך ה-API, ולכן כל שינוי בשורה שכבר נשלחה (מידה או סוג זכוכית) נרשם כאן,
// והעובד מעדכן ידנית בסוף היום ("בטל יתרה לאספקה" + שורה חדשה באותו מספר)
// ומסמן "בוצע". הרישום נכתב באותה כתיבה רב-נתיבית של השינוי עצמו — אין מצב
// ששורה השתנתה בלי שנרשם שצריך לתקן אותה.
//
// הזמנה שעוד לא נשלחה לחשבשבת לא נרשמת: אין שם מה לתקן, ומה שיישלח הוא
// המצב העדכני. הזמנת סימולציה (simulated) לא נפתחה שם באמת.
function lgHsWasSent(order) {
  const h = order && order.hsOrder;
  return !!(h && h.sentAt && !h.simulated);
}

function lgAddHsCorrection(update, order, itemIndex, type, from, to, by) {
  if (!lgHsWasSent(order)) return null;
  const items = Array.isArray(order.items) ? order.items : Object.values(order.items || {});
  const it = items[itemIndex] || {};
  const key = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  update['hsCorrections/' + key] = {
    itemIndex, hsLine: Number(it.hsLine) || null, type,
    from: String(from == null ? '' : from), to: String(to == null ? '' : to),
    by: by || '', at: Date.now(), done: false,
  };
  return key;
}

// עריכת פריטים בתור הסקיצות (iwSave) בהזמנה שכבר נשלחה לחשבשבת — גם היא
// נרשמת ב"תיקון הזמנות" (בן, 28/10: הזמנה שטעינו בה ותוקנה באמצע הייצור).
// before = הפריטים לפני השמירה, after = אחריה. כל שמירה בתור היא פעולה אחת:
// אותו אורך = מידה/מק"ט בשורה; ארוך יותר = נוספו בסוף (iwAdd); קצר יותר = נמחקו.
// פריט בלי hsLine לא קיים בחשבשבת — כל שינוי בו הוא 'add' עם המצב העדכני.
// מחזיר את מספר הרישומים שנכתבו ל-update.
function lgHsCorrectionsForEdit(update, order, before, after, by) {
  if (!lgHsWasSent(order)) return 0;
  before = before || []; after = after || [];
  const desc = it => (it.glassFullName || it.name || 'פריט') + (it.sku ? ' (' + it.sku + ')' : '') +
    ' ' + Math.round(Number(it.w) || 0) + '×' + Math.round(Number(it.h) || 0);
  const glassOf = it => (it.glassFullName || it.name || '') + (it.sku ? ' (' + it.sku + ')' : '');
  const dimsOf  = it => Math.round(Number(it.w) || 0) + '×' + Math.round(Number(it.h) || 0);
  const same = (a, b) => dimsOf(a) === dimsOf(b) && (a.sku || '') === (b.sku || '') && (a.name || '') === (b.name || '');
  const was = { hsOrder: order.hsOrder, items: before };
  const now = { hsOrder: order.hsOrder, items: after };
  let n = 0;
  const add = (o, i, type, from, to) => { if (lgAddHsCorrection(update, o, i, type, from, to, by)) n++; };

  const compare = (i) => {
    const b = before[i], a = after[i];
    if (!b || !a || same(b, a)) return;
    if (!b.hsLine) { add(now, i, 'add', '', desc(a)); return; }
    if (dimsOf(b) !== dimsOf(a)) add(was, i, 'dims', dimsOf(b), dimsOf(a));
    if ((b.sku || '') !== (a.sku || '') || (b.name || '') !== (a.name || '')) add(was, i, 'glass', glassOf(b), glassOf(a));
  };

  if (after.length >= before.length) {
    for (let i = 0; i < before.length; i++) compare(i);
    for (let i = before.length; i < after.length; i++) add(now, i, 'add', '', desc(after[i]));
    return n;
  }
  // נמחקו פריטים: יישור חמדני — מה שלא מתאים לפריט הבא שנשאר, נמחק
  let j = 0;
  before.forEach((b, i) => {
    if (j < after.length && same(b, after[j])) { j++; return; }
    if (b.hsLine) { add(was, i, 'remove', desc(b), ''); return; }
    // שורה שעוד לא נוספה בחשבשבת ונמחקה — אין מה להוסיף שם יותר
    Object.keys(order.hsCorrections || {}).forEach(k => {
      const c = order.hsCorrections[k];
      if (c && !c.done && c.type === 'add' && c.itemIndex === i) {
        update['hsCorrections/' + k + '/done'] = true;
        update['hsCorrections/' + k + '/doneAt'] = Date.now();
        update['hsCorrections/' + k + '/doneBy'] = 'נמחקה לפני שנוספה';
      }
    });
  });
  return n;
}

// סימן על כל שורה שנערכה (בן, 26/11: "יהיה סימן על המידה שערוכה כדי שמי שעושה חשבונית
// בחשבשבת יידע"). before/after = הפריטים לפני ואחרי פעולה אחת (כמו lgHsCorrectionsForEdit):
// אותו אורך או ארוך יותר = שורה ששונתה / נוספה בסוף; קצר יותר = נמחקו (יישור חמדני).
// editedFrom / editedGlassFrom שומרים את המצב הראשון — זה מה שעדיין רשום בחשבשבת;
// חזרה למצב הראשון מורידה את הסימן. מחזיר { items (עם הסימנים), removed: [מקומות ב-before] }.
function lgItemsEditMarks(before, after, by, now) {
  before = before || [];
  const items = (after || []).map(it => Object.assign({}, it));
  const dimsOf  = it => Math.round(Number(it.w) || 0) + '×' + Math.round(Number(it.h) || 0);
  const glassOf = it => (it.glassFullName || it.name || '') + (it.sku ? ' (' + it.sku + ')' : '');
  const same = (a, b) => dimsOf(a) === dimsOf(b) && (a.sku || '') === (b.sku || '') && (a.name || '') === (b.name || '');
  const mark = (b, a) => {
    if (!b || !a || same(b, a)) return;
    if (dimsOf(b) !== dimsOf(a)) a.editedFrom = b.editedFrom || dimsOf(b);
    if ((b.sku || '') !== (a.sku || '') || (b.name || '') !== (a.name || '')) a.editedGlassFrom = b.editedGlassFrom || glassOf(b);
    if (a.editedFrom === dimsOf(a)) delete a.editedFrom;
    if (a.editedGlassFrom === glassOf(a)) delete a.editedGlassFrom;
    a.editedAt = now; a.editedBy = by;
  };
  const removed = [];
  if (items.length >= before.length) {
    before.forEach((b, i) => mark(b, items[i]));
    for (let i = before.length; i < items.length; i++) if (!items[i].addedAt) { items[i].addedAt = now; items[i].addedBy = by; }
  } else {
    let j = 0;
    before.forEach((b, i) => { if (j < items.length && same(b, items[j])) j++; else removed.push(i); });
  }
  return { items, removed };
}

// מחיקת שורה מזיזה את כל השורות שאחריה מקום אחד אחורה. כל מה שנשמר על ההזמנה לפי מקום
// (הגיע / נבדק / שבר / נעטף, ותיקונים פתוחים) זז איתן — אחרת "הגיע" עובר לזכוכית אחרת.
// מחזיר עדכונים ל-orders/<id> (ריק כשלא נמחק כלום).
function lgShiftIdxFields(order, removedIdxs) {
  const out = {};
  const rm = (removedIdxs || []).map(Number).sort((a, b) => a - b);
  if (!rm.length || !order) return out;
  const moveTo = k => rm.includes(k) ? -1 : k - rm.filter(r => r < k).length;
  ['wdDoneIdxs', 'chisumArrivedIdxs', 'chisumClosedIdxs', 'triplexArrivedIdxs', 'triplexClosedIdxs', 'cncArrivedIdxs', 'cncClosedIdxs', 'brokenChisum', 'avWrap'].forEach(f => {
    const v = order[f];
    if (!v || typeof v !== 'object') return;
    const next = {};
    Object.keys(v).forEach(k => {
      if (!/^\d+$/.test(k) || v[k] == null) return;
      const n = moveTo(Number(k));
      if (n >= 0) next[n] = v[k];
    });
    out[f] = Object.keys(next).length ? next : null;
  });
  Object.keys(order.hsCorrections || {}).forEach(k => {
    const c = order.hsCorrections[k];
    if (!c || c.done || typeof c.itemIndex !== 'number') return;
    const n = moveTo(c.itemIndex);
    if (n >= 0 && n !== c.itemIndex) out['hsCorrections/' + k + '/itemIndex'] = n;
  });
  return out;
}

// עריכת פריטים מחלון "פרטים" באדמין — בכל שלב, עד שהופקה חשבונית (בן, 28/10:
// הזמנה שכבר בתחנת הבדיקה, ואין לה מקום אחר לעריכה). newItems = כל הפריטים
// אחרי פעולה אחת (מידה / זכוכית / מחיקה / הוספה), כמו iwSave בתור.
// הזמנה נעולה מתומחרת מחדש: מחיר נעול למק"ט שכבר היה, ומחירון למק"ט חדש.
// שליחה לחשבשבת כבר נעשתה → נרשם ב"תיקון הזמנות" באותה כתיבה.
async function lgSaveOrderItemsEdit(order, newItems, opts) {
  opts = opts || {};
  const who = _lgInvoiceActor();
  if (!order || !order.id) throw new Error('הזמנה חסרה');
  if ((order.invoiceDone && order.invoiceDone.docNumber) || _lgLegacyInvoiced(order))
    throw new Error('אי אפשר לערוך הזמנה שכבר הופקה לה חשבונית');
  //  חשבונית חלקית: החתיכות שחויבו מזוהות לפי המקום ברשימה — הוספה או מחיקה
  //  הייתה מזיזה אותן, וחתיכה אחרת הייתה נחשבת "חויבה"
  if (Object.keys(order.invoicePieces || {}).length)
    throw new Error('חלק מההזמנה כבר בחשבונית — אי אפשר להוסיף או למחוק פריטים. תיקון מידה בודדת: בתחנת החשבוניות');
  const before = (Array.isArray(order.items) ? order.items : Object.values(order.items || {}));
  const items = (newItems || []).map(it => Object.assign({}, it));
  const update = { items, updatedAt: Date.now() };
  let newTotal = null;
  if (order.pricesLockedAt && Array.isArray(order.lockedItems) && order.lockedItems.length) {
    const had = new Set(before.map(it => it && it.sku).filter(Boolean));
    const cp = ((opts.clientP || {})[lgPriceClientName(order)]) || {};
    const extra = [];
    items.forEach(it => {
      if (!it.sku || had.has(it.sku) || extra.some(x => x.sku === it.sku)) return;
      const ppm = parseFloat(cp[it.sku] || (opts.globalP || {})[it.sku] || 0);
      if (!ppm) throw new Error('אין מחיר למק"ט ' + it.sku + ' במחירון — אי אפשר לחשב מחדש');
      extra.push({ sku: it.sku, pricePerM2: ppm });
    });
    const rp = lgRepriceLockedItems(items, order.lockedItems.concat(extra));
    update.lockedItems = rp.lockedItems;
    update.totalFinal  = rp.totalFinal;
    update.totalM2     = lgCalcOrderM2({ items });
    newTotal = rp.totalFinal;
  }
  //  סימנים לתחנת החשבוניות + הזזת סימוני "הגיע" אחרי מחיקה (בן, 26/11)
  const by = who.name || who.phone, now = Date.now();
  const mk = lgItemsEditMarks(before, items, by, now);
  update.items = mk.items;
  Object.assign(update, lgShiftIdxFields(order, mk.removed));
  mk.removed.forEach((i, n) => {
    const b = before[i] || {};
    if (b.addedAt) return;                       // נוספה ונמחקה שוב — לא הייתה אף פעם
    update['removedItems/r' + now.toString(36) + n] = {
      name: b.glassFullName || b.name || '', sku: b.sku || '', w: Math.round(Number(b.w) || 0), h: Math.round(Number(b.h) || 0),
      hsLine: Number(b.hsLine) || null, by, at: now,
    };
  });
  const logged = lgHsCorrectionsForEdit(update, order, before, mk.items, by);
  await _lgDb.ref('orders/' + order.id).update(update);
  return { logged, newTotal, removed: mk.removed };
}

// מקבץ את התיקונים לשורה אחת לכל (הזמנה, שורה בחשבשבת): שורה ששונתה כמה
// פעמים מוצגת פעם אחת — מה שהיה לפני התיקון הראשון ומה שיש עכשיו, ועם
// ההיסטוריה. status: 'pending' | 'done' | 'all'.
function lgHsCorrectionQueue(orders, status) {
  const want = status || 'pending';
  const rows = [];
  (orders || []).forEach(o => {
    if (!o || !o.hsCorrections) return;
    const byLine = Object.create(null);
    Object.keys(o.hsCorrections).forEach(k => {
      const c = o.hsCorrections[k];
      if (!c) return;
      const isDone = !!c.done;
      if (want === 'pending' && isDone) return;
      if (want === 'done' && !isDone) return;
      const lineKey = (c.hsLine ? 'l' + c.hsLine : 'i' + c.itemIndex) + (isDone ? ':d' : ':p');
      (byLine[lineKey] || (byLine[lineKey] = [])).push(Object.assign({ key: k }, c));
    });
    Object.keys(byLine).forEach(lk => {
      const hist = byLine[lk].sort((a, b) => (a.at || 0) - (b.at || 0));
      const net = {};   // לכל סוג: ה-from הראשון וה-to האחרון
      hist.forEach(c => { net[c.type] = net[c.type] ? { from: net[c.type].from, to: c.to } : { from: c.from, to: c.to }; });
      const last = hist[hist.length - 1];
      rows.push({
        orderId: o.id, orderNum: o.orderNum || o.id, client: o.orderClient || '',
        // שורה חדשה (add) עוד אין לה מספר בחשבשבת
        hsLine: last.hsLine || (net.add ? null : last.itemIndex + 1), itemIndex: last.itemIndex,
        net, history: hist, keys: hist.map(c => c.key),
        done: !!last.done, lastAt: last.at || 0, lastBy: last.by || '',
        doneAt: last.doneAt || 0, doneBy: last.doneBy || '',
      });
    });
  });
  return rows.sort((a, b) => want === 'done' ? b.doneAt - a.doneAt : a.lastAt - b.lastAt);
}

// "בוצע בחשבשבת" — כל התיקונים הממתינים של השורה יחד
async function lgMarkHsCorrectionDone(orderId, keys) {
  const who = _lgInvoiceActor();
  if (!orderId || !keys || !keys.length) throw new Error('lgMarkHsCorrectionDone: חסרים נתונים');
  const now = Date.now(), update = {};
  keys.forEach(k => {
    update['hsCorrections/' + k + '/done']   = true;
    update['hsCorrections/' + k + '/doneAt'] = now;
    update['hsCorrections/' + k + '/doneBy'] = who.name || who.phone;
  });
  await _lgDb.ref('orders/' + orderId).update(update);
}

// ── החלפת סוג זכוכית בשורה ─────────────────────────────────────────────────
//
// אותם שדות ש-iwSetGroupSku / iwAdd כותבים (שם, עובי, עיבוד, מק"ט, גרפיקה,
// חלבי, טריפלקס), והמידות נשארות. הפריט יוצא מקבוצת הכמות, כמו בעריכת מידה.
// הכללים (DB-00007): מנהל בלבד, רק לפני חשבונית, והמחיר מחושב מחדש לפי מחיר
// הסוג החדש (המחיר הישן של הזמנה נעולה לא רלוונטי לסוג אחר).
//
// opts = { catalog: מפת skuCatalog, globalP, clientP }. lgPlanSkuChange לא
// כותבת כלום — היא גם מזינה את חלון "מחיר ישן מול חדש" לפני האישור.
function lgPlanSkuChange(order, index, newSku, opts) {
  opts = opts || {};
  if (!order || !order.id) throw new Error('הזמנה חסרה');
  if (!lgCanEditInvoiceItems(order, index)) throw new Error('אי אפשר לערוך פריט שכבר הופקה עליו חשבונית');
  const items = (Array.isArray(order.items) ? order.items : Object.values(order.items || {}))
                  .map(it => Object.assign({}, it));
  const it = items[Number(index)];
  if (!it) throw new Error('הפריט לא נמצא בהזמנה');
  const code = String(newSku || '').toUpperCase().trim();
  const r = lgResolveSkuCode(code, opts.catalog || {});
  if (!r) throw new Error('המק"ט ' + (code || '(ריק)') + ' לא נמצא בקטלוג');
  const oldSku  = it.sku || '';
  const oldName = it.glassFullName || it.name || '';
  if (oldSku === code) return { changed: false };

  if (it.quantityGroupId && items.filter(x => x.quantityGroupId === it.quantityGroupId).length > 1) {
    delete it.quantityGroupId; delete it.originalQuantity; delete it.groupIndex;
  }
  Object.assign(it, {
    name: r.label, glassFullName: r.label, glass: r.glass, mm: r.mm,
    chisum: r.proc === 'chisum', litush: r.proc === 'litush', graphic: !!r.graphic,
    chalavi: !!r.chalavi, triplex: !!r.triplex, sku: code,
  });
  delete it.skuMissing;
  const who = _lgInvoiceActor();
  it.skuChangedFrom = oldSku;
  it.skuChangedName = oldName;
  it.editedAt = Date.now();
  it.editedBy = who.name || who.phone;

  const update = { items, updatedAt: Date.now() };
  const res = { changed: true, items, update, fromSku: oldSku, fromName: oldName, toSku: code, toName: r.label,
                oldTotal: null, newTotal: null };
  if (order.pricesLockedAt && Array.isArray(order.lockedItems) && order.lockedItems.length) {
    const cp  = ((opts.clientP || {})[lgPriceClientName(order)]) || {};
    const ppm = parseFloat(cp[code] || (opts.globalP || {})[code] || 0);
    if (!ppm) throw new Error('אין מחיר למק"ט ' + code + ' במחירון — אי אפשר לחשב מחדש');
    const rp = lgRepriceLockedItems(items, order.lockedItems.concat([{ sku: code, pricePerM2: ppm }]));
    update.lockedItems = rp.lockedItems;
    update.totalFinal  = rp.totalFinal;
    update.totalM2     = lgCalcOrderM2({ items });
    res.oldTotal = Number(order.totalFinal) || 0;
    res.newTotal = rp.totalFinal;
  }
  return res;
}

async function lgEditInvoiceItemSku(order, index, newSku, opts) {
  const p = lgPlanSkuChange(order, index, newSku, opts);
  if (!p.changed) return p;
  lgAddHsCorrection(p.update, order, Number(index), 'glass',
    (p.fromName || '') + (p.fromSku ? ' (' + p.fromSku + ')' : ''),
    (p.toName || '') + ' (' + p.toSku + ')', p.items[Number(index)].editedBy);
  await _lgDb.ref('orders/' + order.id).update(p.update);
  return { changed: true, fromSku: p.fromSku, fromName: p.fromName, toSku: p.toSku, toName: p.toName,
           oldTotal: p.oldTotal, newTotal: p.newTotal };
}

// "החשבונית הופקה" — על הזמנה אחת או כמה יחד, עם אותו מספר מסמך.
// כל הזמנה חייבת להיות 'verified' עכשיו; אחרת לא מסמנים אף אחת.
// allOrders — לבדיקת כפילות מול מה שכבר סומן.
//  chosen — {orderId: [מספרי פריט]} כפי שהוצגו בחלון ברגע שנפתח (חשבונית חלקית).
//  ⚠️ לא מחשבים מחדש בלחיצה: חתיכה שנסגרה בינתיים לא נמשכה בחשבשבת, והייתה
//  נרשמת כמחויבת בלי שחויבה. והזמנה שהשלימה בינתיים את המפעל (יצאה מהתחנה עד
//  שתיאסף) עדיין נרשמת — המסמך בחשבשבת כבר קיים.
async function lgMarkInvoiced(selected, docNumberRaw, allOrders, chosen) {
  const who = _lgInvoiceActor();
  const p = lgDocNumberParse(docNumberRaw);
  if (!p.ok) throw new Error(p.error);
  const list = (selected || []).filter(Boolean);
  if (!list.length) throw new Error('לא נבחרה אף הזמנה');
  const pick = o => (chosen && Array.isArray(chosen[o.id])) ? chosen[o.id].map(Number) : null;
  const notReady = list.filter(o => lgInvoiceState(o) !== 'verified' &&
    !(lgPartialInvoiceOrder(o) && pick(o) && _lgCheckOk(o) && !(o.invoiceDone && o.invoiceDone.docNumber)));
  if (notReady.length) {
    throw new Error('יש הזמנות שלא מאומתות: ' + notReady.map(o => o.orderNum || o.id).join(', '));
  }
  const dup = lgDocNumberConflicts(allOrders, p.docNumber, list.map(o => o.id));
  if (dup.length) {
    throw new Error('מספר המסמך ' + p.docNumber + ' כבר רשום על: ' + dup.map(o => o.orderNum || o.id).join(', '));
  }
  const twice = list.filter(o => lgPartialInvoiceOrder(o) && (pick(o) || []).some(i => (o.invoicePieces || {})[i]));
  if (twice.length) {
    throw new Error('יש חתיכות שכבר חויבו בחשבונית אחרת: ' + twice.map(o => o.orderNum || o.id).join(', ') + ' — סגור ופתח שוב');
  }
  const now = Date.now();
  const update = {};
  list.forEach(o => {
    const done = { markedAt: now, markedBy: who.name || who.phone, docNumber: p.docNumber };
    //  לקוח חלקי: כל פריט נרשם על המסמך. ההזמנה נסגרת רק כשהיא נאספה וכל
    //  הפריטים חויבו — חשבונית על מה שחזר מחיסום משאירה אותה פתוחה.
    //  ⚠️ שדה-שדה ולא אובייקט שלם: אובייקט היה מוחק את invoiceDone/pieces
    if (lgPartialInvoiceOrder(o)) {
      const pieces = pick(o) || lgInvoiceablePieces(o);
      pieces.forEach(i => { update[o.id + '/invoiceDone/pieces/' + i] = p.docNumber; });
      const billed = new Set(Object.keys(o.invoicePieces || {}).map(Number).concat(pieces));
      const all = (o.items || []).every((_, i) => billed.has(i));
      if ((o.stage === 'collected' || lgEarlyInvoiceStage(o)) && all) Object.keys(done).forEach(k => { update[o.id + '/invoiceDone/' + k] = done[k]; });
    } else {
      update[o.id + '/invoiceDone'] = done;
    }
    update[o.id + '/updatedAt'] = now;
  });
  await _lgDb.ref('orders').update(update);
  // DB-00004: רושם את החשבונית גם בשרת, כדי לשייך אליה את ה-PDF שהודפס (בכל סדר).
  // כשל כאן לא מפיל את הרישום — הוא כבר נשמר; ההדפסה פשוט תישאר "ממתינה לרישום".
  try {
    await _lgAuthPost('/api/invoice-ctl', { action: 'register', docNumber: p.docNumber, orderIds: list.map(o => o.id) });
  } catch (e) { console.warn('[invoice-ctl] register failed:', e && e.message); }
  return { docNumber: p.docNumber, count: list.length };
}

// ─── שוטף 30 ─────────────────────────────────────────────────────────────
//
//  הכלל ישב רק ב-workday.html (_orderIsMonthly), ותחנת החשבוניות הייתה
//  צריכה אותו גם. עותק שני היה בדיוק הדפוס שנשבר כאן שוב ושוב, ולכן הוא
//  עבר לכאן ושני המסכים קוראים ממנו.
//
//  הזיהוי לפי טלפון בלבד, כי שם לקוח משתנה — אותה צורה בדיוק כמו
//  _isDeliveryClient. הזמנה נושאת את המשטר שבו נפתחה, ולכן monthlyBilling
//  עליה מנצח תמיד; רשומת הלקוח משלימה הזמנות שנוצרו אחרי שהלקוח סומן
//  ומעולם לא קיבלו את הדגל.
function lgMonthlyPhoneSet(users) {
  const s = new Set();
  (users || []).forEach(u => {
    if (u && u.monthlyBilling && u.phone) s.add(String(u.phone).replace(/[-\s]/g, ''));
  });
  return s;
}
function lgIsMonthlyOrder(o, monthlyPhones) {
  if (!o) return false;
  if (o.monthlyBilling) return true;
  const p = String((o.clientPhone || o.phone) || '').replace(/[-\s]/g, '');
  return !!(p && monthlyPhones && monthlyPhones.has(p));
}

// האסמכתא להצגה, או '' כשאין. הזמנה פיקטיבית מוחזרת ריקה בכוונה: היא
// נראתה כאילו נשלחה, אבל בחשבשבת אין לה מסמך, ומספר על המסך היה שולח
// את המזכירה לחפש משהו שלא קיים.
function lgHsReference(o) {
  const h = o && o.hsOrder;
  if (!h || !h.reference || h.simulated || !h.httpOk) return '';
  return String(h.reference);
}

// מפתח לקוח = הטלפון בספרות בלבד. אותו כלל בדיוק כמו _billKey באדמין —
// ולא לפי שם: שני לקוחות עם אותו שם תצוגה היו מחויבים שניהם לחשבון הראשון.
// scripts/test-invoice-station.js מוודא ששני המפתחות מסכימים.
function lgClientKey(o) {
  return String((o && (o.clientPhone || o.phone)) || '').replace(/[-\s]/g, '');
}

// ההזמנות שבתחנה, מקובצות לפי לקוח. הזמנה שהופקה לה חשבונית יוצאת מהתחנה.
// הזמנה בלי טלפון אינה לקוח — היא מקבלת קבוצה משלה, ולעולם לא נכנסת לדלי
// משותף שבו חשבונית אחת הייתה מכסה הזמנות של אנשים שונים.
// המיון: קודם מי שיש לו הזמנה שהשתנתה אחרי אימות, אחר כך לפי כמה פתוחות.
//
// opts.scope — 'all' (ברירת מחדל) · 'daily' · 'monthly' · 'ready'
//   'ready' — רק מוכן לאיסוף / ממתין להובלה (חשבונית לפני איסוף, בן 19/11).
//   'daily' / 'monthly' — רק מה שכבר נאסף (או חלקי בחיסום), כמו תמיד.
//   ברירת המחדל היא 'all' ולא 'daily' בכוונה: קורא ששוכח להעביר scope יראה
//   הכול מעורבב — מכוער ומיד גלוי. עם 'daily' הוא היה מאבד הזמנות בשקט.
//   שוטף 30 עובד לפי חודש ולא לפי יום, ותור מעורב היה מציג למזכירה חמישה
//   לקוחות שצריך לטפל בהם היום לצד שנים־עשר שנוגעים בהם בסוף החודש. ההפרדה
//   היא כדי שמה שעל המסך יהיה מה שצריך לעשות עכשיו.
//
// הסינון הוא ברמת ההזמנה ולא ברמת הלקוח, בכוונה: לקוח שעבר לשוטף 30 באמצע
// נושא הזמנות משני המשטרים, וסינון לפי הלקוח היה מחביא את היומיות שלו בטאב
// החודשי. כך כל הזמנה מופיעה באחד מהשניים, ואף אחת לא נעלמת.
function lgInvoiceGroups(allOrders, q, opts) {
  const scope   = (opts && opts.scope) || 'all';
  const phones  = opts && opts.monthlyPhones;
  const by = {};
  (allOrders || []).forEach(o => {
    const s = lgInvoiceState(o);
    if (!s || s === 'invoiced') return;
    if (scope === 'ready' ? !lgEarlyInvoiceStage(o)
        : scope !== 'all' && (lgEarlyInvoiceStage(o) || lgIsMonthlyOrder(o, phones) !== (scope === 'monthly'))) return;
    // לקוח עם כרטיס בחשבשבת מקובץ לפי הכרטיס: חשבונית יוצאת לכרטיס, ולקוח
    // כמו פלג (07) שמזמין במייל בלי טלפון נפל קודם להזמנה־לקבוצה (בן, 10/11)
    const phone = lgClientKey(o);
    const card  = String((o && o.customerId) || '').trim();
    // הזמנה ידנית על כרטיס מזדמן (99): כל לקוח מזדמן הוא קבוצה משלו, עם השם שלו
    const walkIn = card === '99' && o.source === 'manual';
    const key = walkIn ? ('card:99:' + o.id) : card ? ('card:' + card) : (phone || ('order:' + o.id));
    const g = by[key] || (by[key] = { key, phone, card, name: '', ords: [] });
    if (!g.phone && phone) g.phone = phone;
    if (!g.name && o.orderClient && o.orderClient !== '—') g.name = o.orderClient;
    g.ords.push(o);
  });
  const needle = String(q || '').trim().toLowerCase();
  return Object.values(by)
    .map(g => {
      g.ords.sort((a, b) => String(a.orderNum || '').localeCompare(String(b.orderNum || '')));
      g.counts = lgInvoiceCounts(g.ords);
      if (!g.name) g.name = g.phone || (g.ords[0] && (g.ords[0].orderNum || g.ords[0].id)) || '—';
      return g;
    })
    .filter(g => !needle || g.name.toLowerCase().includes(needle) || (g.phone && g.phone.includes(needle.replace(/[-\s]/g, '')))
                 // מחפשים גם לפי האסמכתא: המזכירה מסתכלת על חשבונית 10683
                 // בחשבשבת ומקלידה את המספר הזה, לא את L1068-3
                 || g.ords.some(o => String(o.orderNum || '').toLowerCase().includes(needle)
                                  || (lgHsReference(o) && lgHsReference(o).includes(needle))))
    .sort((a, b) => (b.counts.changed > 0) - (a.counts.changed > 0)
                 || b.counts.open - a.counts.open
                 || a.name.localeCompare(b.name, 'he'));
}

// ─── 10. lgTest — בדיקת חיבור מהקונסול ──────────────────────────────
//   פתח קונסול בדפדפן (F12) והקלד: lgTest()
async function lgTest() {
  console.group('🔥 LuzGlass Firebase Test');
  let ok = 0;
  try {
    // א. כתיבה
    const tid = '_test_' + Date.now();
    await _lgDb.ref('_test/' + tid).set({ v: 'hello', ts: Date.now() });
    console.log('✓ כתיבה');
    ok++;

    // ב. קריאה
    const snap = await _lgDb.ref('_test/' + tid).once('value');
    if (snap.val()?.v === 'hello') { console.log('✓ קריאה'); ok++; }
    else console.error('✗ קריאה — ערך שגוי');

    // ג. מחיקה
    await _lgDb.ref('_test/' + tid).remove();
    console.log('✓ מחיקה');
    ok++;

    // ד. updateStage
    const oid = '_test_order_' + Date.now();
    await _lgDb.ref('orders/' + oid).set({ id: oid, stage: '', status: lgStageToStatus(''), createdAt: Date.now() });
    await updateStage(oid, 'opty');
    const s2  = await _lgDb.ref('orders/' + oid).once('value');
    const ord = s2.val();
    if (ord?.stage === 'opty' && ord?.status === 'מחכה ל-OptyWay') {
      console.log('✓ updateStage:', ord.stage, '→', ord.status);
      ok++;
    } else {
      console.error('✗ updateStage — תוצאה לא צפויה', ord);
    }
    await _lgDb.ref('orders/' + oid).remove();

  } catch(err) {
    console.error('✗ שגיאה:', err.message);
    console.warn('בדוק שהרשאות Firebase הוגדרו כ: ".read": true, ".write": true');
  }

  if (ok === 4) {
    console.log('%c✅ ' + ok + '/4 בדיקות עברו — Firebase מוכן!', 'color:green;font-weight:bold;font-size:14px');
  } else {
    console.warn('⚠️ ' + ok + '/4 בדיקות עברו');
  }
  console.groupEnd();
}

// ─── 11. ניהול משתמשים ───────────────────────────────────────────────
//
//  ארכיטקטורה: מספר הטלפון המנורמל הוא ה-ID של המסמך.
//  users/0547725552  →  אדמין ראשי
//  users/0548000775  →  לקוח א.מ מראות
//
//  יתרונות:
//  · אין כפילויות — אותו טלפון = אותו מסמך (כתיבה מחדש)
//  · התחברות = GET ישיר, לא סריקה
//  · ללא תלות ב-Firebase index

const LG_MAIN_ADMIN_PHONE = '0547725552';
const LG_EMAIL_DOMAIN     = 'luzglass.local'; // דומיין מלאכותי — Firebase Auth דורש "אימייל", לא נשלח אליו כלום אמיתי

function _lgNormalizePhone(p){ return String(p||'').replace(/[-\s]/g,''); }
function _lgSyntheticEmail(phone){ return `${_lgNormalizePhone(phone)}@${LG_EMAIL_DOMAIN}`; }

// מגבלת זמן לפעולת רשת.
//
// למה זה נחוץ: כשחיבור ה-Realtime Database לא מצליח להיווצר, קריאות כמו
// .once('value') לא נפתרות ולא נדחות — הן פשוט תלויות לנצח. המשתמש נשאר מול
// ספינר בלי שום הודעה, וזה בדיוק מה שקרה כשה-CSP חסם את ה-long-polling.
// עטיפה בזמן קצוב הופכת תקיעה שקטה לשגיאה שאפשר להציג ולהתאושש ממנה.
const LG_NET_TIMEOUT_MS = 15000;

function _lgWithTimeout(promise, ms = LG_NET_TIMEOUT_MS, label = 'פעולת רשת') {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`${label}: חלף זמן ההמתנה (${ms}ms)`);
      err.code  = 'lg/timeout';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// התחברות אמיתית — Firebase Authentication (לא השוואת סיסמה גלויה).
// דורש שהמשתמש כבר קיים ב-Firebase Auth (ראה scripts/migrate-users-to-auth.js).
// זורק שגיאה אם הפרטים שגויים — הקורא (login.html) תופס ומציג הודעה למשתמש.
async function lgLoginByPhone(phone, password) {
  const p     = _lgNormalizePhone(phone);
  const email = _lgSyntheticEmail(p);
  await _lgWithTimeout(
    firebase.auth().signInWithEmailAndPassword(email, password), // זורק על פרטים שגויים
    LG_NET_TIMEOUT_MS, 'אימות'
  );
  // הקריאה הזו היא שנתקעה בבאג ה-CSP — הזמן הקצוב הוא רשת הביטחון שלה
  const snap = await _lgWithTimeout(
    _lgDb.ref('users/' + p).once('value'),
    LG_NET_TIMEOUT_MS, 'טעינת פרטי משתמש'
  );
  if (!snap.exists()) {
    await firebase.auth().signOut().catch(()=>{});
    throw new Error('לא נמצאה רשומת משתמש תואמת');
  }
  return snap.val();
}

// שמירת משתמש — הטלפון הוא ה-ID, כפילויות בלתי אפשריות
async function lgSaveUser(data) {
  if (!data.phone) throw new Error('lgSaveUser: phone חסר');
  const phone  = _lgNormalizePhone(data.phone);
  const record = _lgClean({
    ...data,
    id:        phone,          // phone = document id
    phone,
    customerId: data.customerId || '',
    createdAt:  data.createdAt || Date.now(),
    updatedAt:  Date.now()
  });
  await _lgDb.ref('users/' + phone).set(record);
  return phone;
}

// קבלת כל המשתמשים
async function lgGetAllUsers() {
  const snap = await _lgDb.ref('users').once('value');
  if (!snap.exists()) return [];
  return Object.values(snap.val());
}

// השם העסקי הקנוני של לקוח — businessName כשקיים, אחרת name
// זהו השם שמשמש ב-orderClient, מחירונים, פורטל, וחשבשבת API
function lgClientDisplayName(user){
  return (user && (user.businessName||'').trim()) || (user && user.name) || '';
}

// קבלת לקוחות פעילים בלבד — active !== false (backwards compat: חסר = פעיל)
// זהו ה-API שיש להשתמש בו בכל מקום שמציג רשימות עבודה / מחירונים
// לעתיד: כשיתווסף חיבור חשבשבת, לקוחות מסונכרנים יגיעו עם active:false עד שמפעילים אותם ידנית
async function lgGetActiveClients() {
  const users = await lgGetAllUsers();
  return users.filter(u => u.role === 'client' && u.active !== false);
}

// מחיקת משתמש (אדמין ראשי מוגן)
async function lgDeleteUser(id) {
  const phone = _lgNormalizePhone(id);
  if (!phone || phone === LG_MAIN_ADMIN_PHONE)
    throw new Error('לא ניתן למחוק את האדמין הראשי');
  await _lgDb.ref('users/' + phone).remove();
}

// ─── 11ב. יצירת התחברות ללקוח מתוך כרטיס חשבשבת ────────────────────
//
//  createUserWithEmailAndPassword מחבר אוטומטית כמשתמש החדש ומנתק את
//  האדמין מהסשן שלו. לכן היצירה רצה על מופע Firebase שני ונפרד, שמצב
//  ה-auth שלו אינו קשור למופע הראשי — האדמין נשאר מחובר.

let _lgProvisionApp = null;
function _lgProvisionAuth() {
  if (!_lgProvisionApp) _lgProvisionApp = firebase.initializeApp(LG_CONFIG, 'lgProvision');
  return _lgProvisionApp.auth();
}

// מחזיר את המשתמש שכבר נוצר עבור מפתח חשבשבת מסוים, או null
async function lgFindUserByCustomerId(customerId) {
  const c = String(customerId || '').trim();
  if (!c) return null;
  const users = await lgGetAllUsers();
  return users.find(u => u.customerId === c) || null;
}

// יצירת לקוח חדש מכרטיס חשבשבת: חשבון Firebase Auth + רשומת users/{phone}.
// הסיסמה נשמרת אך ורק ב-Firebase Auth — לא נכתב שדה password ל-RTDB.
async function lgProvisionClientFromHashavshevet({ customerId, name, phone, password, vatId }) {
  const p = _lgNormalizePhone(phone);
  const c = String(customerId || '').trim();
  if (!p) throw new Error('מספר טלפון חסר');
  if (!c) throw new Error('מפתח חשבשבת חסר');
  if (!name) throw new Error('שם לקוח חסר');

  const users = await lgGetAllUsers();
  if (users.some(u => _lgNormalizePhone(u.phone || u.id) === p))
    throw new Error('כבר קיים משתמש עם מספר הטלפון הזה');
  if (users.some(u => u.customerId === c))
    throw new Error('כבר נוצר משתמש עבור כרטיס החשבשבת הזה');

  try {
    await _lgProvisionAuth().createUserWithEmailAndPassword(_lgSyntheticEmail(p), password || p);
  } catch (e) {
    if (e && e.code === 'auth/email-already-in-use')
      throw new Error('קיים חשבון התחברות ישן עם הטלפון הזה — יש להריץ את סקריפט הניקוי');
    if (e && e.code === 'auth/weak-password')
      throw new Error('הסיסמה קצרה מדי — נדרשים לפחות 6 תווים');
    throw e;
  } finally {
    await _lgProvisionAuth().signOut().catch(()=>{});
  }

  await lgSaveUser({
    id: p, phone: p,
    name, businessName: name,
    customerId: c, hashavshevetCode: c,
    vatId: vatId || '',
    role: 'client', active: true,
    source: 'hashavshevet', linkedAt: Date.now()
  });
  return p;
}

// יצירת אדמין חדש: חשבון Firebase Auth אמיתי + רשומת users/{phone}.
// אותו דפוס בדיוק כמו lgProvisionClientFromHashavshevet — בלי זה אדמין
// חדש נראה נוצר בהצלחה אבל לא מסוגל להתחבר בכלל (signInWithEmailAndPassword
// נכשל כי אין חשבון Auth תואם). שוב — אין שדה password ב-RTDB.
async function lgProvisionAdmin({ name, phone, password }) {
  const p = _lgNormalizePhone(phone);
  if (!p) throw new Error('מספר טלפון חסר');
  if (!name) throw new Error('שם חסר');

  const users = await lgGetAllUsers();
  if (users.some(u => _lgNormalizePhone(u.phone || u.id) === p))
    throw new Error('כבר קיים משתמש עם מספר הטלפון הזה');

  try {
    await _lgProvisionAuth().createUserWithEmailAndPassword(_lgSyntheticEmail(p), password);
  } catch (e) {
    if (e && e.code === 'auth/email-already-in-use')
      throw new Error('קיים חשבון התחברות ישן עם הטלפון הזה');
    if (e && e.code === 'auth/weak-password')
      throw new Error('הסיסמה קצרה מדי — נדרשים לפחות 6 תווים');
    throw e;
  } finally {
    await _lgProvisionAuth().signOut().catch(()=>{});
  }

  await lgSaveUser({ id: p, phone: p, name, role: 'admin', isMainAdmin: false });
  return p;
}

// ─── 12. מק"ט → שם פריט (מקור יחיד לכל המערכת) ─────────────────────

const LG_SKU_MAP = {
  // שקוף (S)
  '4SM':'4 מ"מ שקוף מלוטש',   '4SMH':'4 מ"מ שקוף מחוסם',
  '5SM':'5 מ"מ שקוף מלוטש',   '5SMH':'5 מ"מ שקוף מחוסם',
  '6SM':'6 מ"מ שקוף מלוטש',   '6SMH':'6 מ"מ שקוף מחוסם',
  '8SM':'8 מ"מ שקוף מלוטש',   '8SMH':'8 מ"מ שקוף מחוסם',
  '10SM':'10 מ"מ שקוף מלוטש', '10SMH':'10 מ"מ שקוף מחוסם',
  '12SM':'12 מ"מ שקוף מלוטש', '12SMH':'12 מ"מ שקוף מחוסם',
  '15SM':'15 מ"מ שקוף מלוטש', '15SMH':'15 מ"מ שקוף מחוסם',
  // קליר (C)
  '6CM':'6 מ"מ קליר מלוטש',   '6CMH':'6 מ"מ קליר מחוסם',
  '8CM':'8 מ"מ קליר מלוטש',   '8CMH':'8 מ"מ קליר מחוסם',
  '10CM':'10 מ"מ קליר מלוטש', '10CMH':'10 מ"מ קליר מחוסם',
  '12CM':'12 מ"מ קליר מלוטש', '12CMH':'12 מ"מ קליר מחוסם',
  '15CM':'15 מ"מ קליר מלוטש', '15CMH':'15 מ"מ קליר מחוסם',
  // אסיד (A)
  '6AM':'6 מ"מ אסיד מלוטש',   '6AMH':'6 מ"מ אסיד מחוסם',
  '8AM':'8 מ"מ אסיד מלוטש',   '8AMH':'8 מ"מ אסיד מחוסם',
  '10AM':'10 מ"מ אסיד מלוטש', '10AMH':'10 מ"מ אסיד מחוסם',
  // אסיד קליר (AC)
  '6ACM':'6 מ"מ אסיד קליר מלוטש',   '6ACMH':'6 מ"מ אסיד קליר מחוסם',
  '8ACM':'8 מ"מ אסיד קליר מלוטש',   '8ACMH':'8 מ"מ אסיד קליר מחוסם',
  '10ACM':'10 מ"מ אסיד קליר מלוטש', '10ACMH':'10 מ"מ אסיד קליר מחוסם',
  // אפור (GR)
  '6GRM':'6 מ"מ אפור מלוטש',  '6GRMH':'6 מ"מ אפור מחוסם',
  '8GRM':'8 מ"מ אפור מלוטש',  '8GRMH':'8 מ"מ אפור מחוסם',
  // ברונזה (B)
  '8BM':'8 מ"מ ברונזה מלוטש',  '8BMH':'8 מ"מ ברונזה מחוסם',
  '10BM':'10 מ"מ ברונזה מלוטש','10BMH':'10 מ"מ ברונזה מחוסם',
  // גרניט (G)
  '6GM':'6 מ"מ גרניט מלוטש',  '6GMH':'6 מ"מ גרניט מחוסם',
  '8GM':'8 מ"מ גרניט מלוטש',  '8GMH':'8 מ"מ גרניט מחוסם',
  // גרפיקה שקוף (SG) — מלוטש + גרפיקה  /  מחוסם + גרפיקה
  '6SGM': '6 מ"מ שקוף גרפיקה מלוטש',  '6SGMH': '6 מ"מ שקוף גרפיקה מחוסם',
  '8SGM': '8 מ"מ שקוף גרפיקה מלוטש',  '8SGMH': '8 מ"מ שקוף גרפיקה מחוסם',
  '10SGM':'10 מ"מ שקוף גרפיקה מלוטש', '10SGMH':'10 מ"מ שקוף גרפיקה מחוסם',
  // גרפיקה קליר (CG)
  '6CGM': '6 מ"מ קליר גרפיקה מלוטש',  '6CGMH': '6 מ"מ קליר גרפיקה מחוסם',
  '8CGM': '8 מ"מ קליר גרפיקה מלוטש',  '8CGMH': '8 מ"מ קליר גרפיקה מחוסם',
  '10CGM':'10 מ"מ קליר גרפיקה מלוטש', '10CGMH':'10 מ"מ קליר גרפיקה מחוסם',
  // פיפטה (P)
  '8PM':'8 מ"מ פיפטה מלוטש',  '8PMH':'8 מ"מ פיפטה מחוסם',
  // גלינה (GL)
  '8GLM':'8 מ"מ גלינה מלוטש',    '8GLMH':'8 מ"מ גלינה מחוסם',
  '8GLCM':'8 מ"מ גלינה קליר מלוטש',  '8GLCMH':'8 מ"מ גלינה קליר מחוסם',
  '10GLCM':'10 מ"מ גלינה קליר מלוטש','10GLCMH':'10 מ"מ גלינה קליר מחוסם',
  // מראות (MIR)
  '4MIRM':'מראה 4 מ"מ מלוטש', '4MIRH':'מראה 4 מ"מ חתוך',
  '5MIRM':'מראה 5 מ"מ מלוטש', '5MIRH':'מראה 5 מ"מ חתוך',
  '6MIRM':'מראה 6 מ"מ מלוטש', '6MIRH':'מראה 6 מ"מ חתוך',
  '5MIRBM':'מראה ברונזה מלוטש','5MIRBH':'מראה ברונזה חתוך',
  '5MIRAM':'מראה אפור מלוטש',
};

// ─── איזה זכוכית יש לנו, ובאיזה עובי ────────────────────────────────
//
// **נגזר מ-LG_SKU_MAP ולא נכתב פעם שנייה.** הרשימה הזאת היא הפריטים
// שבאמת קיימים בחשבשבת, ולכן היא לא יכולה להציע ללקוח משהו שאין לו
// מק"ט — ולא לשכוח משהו שיש.
//
// שני סינונים, ושניהם כלל של מפעל ולא בחירה של קוד:
//
//   • **כל מקלחון מחוסם.** לכן רק פריטי "מחוסם" נכנסים; המלוטש הוא
//     אותה זכוכית בעיבוד אחר, ולא סוג אחר.
//   • **גרפיקה היא עיבוד, לא סוג.** "שקוף גרפיקה" הוא שקוף שעוד עתיד
//     לעבור טיפול, ולכן הוא לא סוג נפרד בבחירה. מראות אינן מקלחון.
//
// ולכן ייתכן שכמה מק"טים חולקים סוג אחד ונבדלים רק בעיבוד — וזה בדיוק
// למה הבחירה היא סוג ועובי, והמק"ט נגזר מהם.
function lgGlassOptions() {
  const out = {};
  Object.keys(LG_SKU_MAP).forEach(function (sku) {
    const name = LG_SKU_MAP[sku];
    if (!/מחוסם/.test(name)) return;
    // חלבי וגרפיקה הם **עבודות פנים** ולא סוגים. חלבי אפילו נושא שם
    // פריט משלו — "8 מ''מ חלבי מחוסם" — ובלי הסינון הזה הוא הופיע
    // ברשימת הסוגים כאילו הוא חומר, לצד השקוף שהוא עשוי ממנו.
    if (/גרפיקה|חלבי|מראה/.test(name)) return;
    const m = name.match(/^(\d+) מ"מ (.+?) מחוסם$/);
    if (!m) return;
    const mm = Number(m[1]);
    (out[mm] = out[mm] || []).push({ type: m[2], sku: sku, name: name });
  });
  return out;
}

// ─── עבודת פנים ─────────────────────────────────────────────────────
//
// גרפיקה וחלבי אינם סוגי זכוכית אלא **מה שנעשה על הזכוכית**, ולכן הם
// אינם ברשימת הסוגים — אבל הם כן משנים את הפריט, כי לכל אחד מק"ט משלו
// והוא מתומחר בנפרד.
//
// הטבלה נושאת את **המק"ט עצמו** ולא מרכיבה אותו משם. השמות במפעל אינם
// עקביים — "8 מ''מ חלבי מחוסם" בלי המילה שקוף, מול "6 מ''מ שקוף חלבי
// מחוסם" איתה — ובנייה של שם בקוד הייתה מפספסת אחד מהשניים ומחזירה
// null על פריט שקיים.
//
// זו גם הרשימה של מה שנעשה **במקלחון**. פריטי גרפיקה קיימים במפעל גם
// בעוביים אחרים ומשמשים את המערכת במקומות אחרים; כאן מופיע רק מה שבן
// אישר למקלחונים.
const LG_GLASS_WORK = {
  '':        { he: '' },
  'chalavi': { he: 'חלבי' },
  'graphic': { he: 'גרפיקה' },
};

// מה שנעשה במקלחון. **נגזר מהפריטים שקיימים** ולא נכתב ביד: פריט
// שאין לו מק"ט אינו אפשרות, כי אי אפשר להזמין אותו.
//
// ⚠️ פריטי **חלבי אינם ב-LG_SKU_MAP כלל**. הם קיימים בחשבשבת — המנתח
// יודע לקרוא "8 מ''מ חלבי מחוסם" — אבל הקודים שלהם מעולם לא נרשמו כאן.
// עד שיירשמו, חלבי לא יוצע: עדיף בלי אפשרות מאשר עם מק"ט מומצא.
function _lgWorkRows() {
  const rows = [];
  Object.keys(LG_SKU_MAP).forEach(function (sku) {
    const n = LG_SKU_MAP[sku];
    if (!/מחוסם/.test(n) || /מראה/.test(n)) return;
    var m = n.match(/^(\d+) מ"מ (.+?) גרפיקה מחוסם$/);
    if (m) { rows.push({ work: 'graphic', mm: Number(m[1]), type: m[2], sku: sku }); return; }
    m = n.match(/^(\d+) מ"מ (.+?) חלבי מחוסם$/);
    if (m) { rows.push({ work: 'chalavi', mm: Number(m[1]), type: m[2], sku: sku }); return; }
    m = n.match(/^(\d+) מ"מ חלבי מחוסם$/);
    if (m) rows.push({ work: 'chalavi', mm: Number(m[1]), type: LG_GLASS_DEFAULT_BASE, sku: sku });
  });
  return rows;
}

const LG_SHOWER_WORKS = _lgWorkRows();

// עובי + סוג + עבודה → מק"ט. מחזיר null כשאין פריט כזה, כדי שהמסך לא
// ימציא אחד — צירוף שאין לו פריט הוא צירוף שאי אפשר להזמין.
function lgGlassSku(mm, type, work) {
  if (!work) {
    const want = Number(mm) + ' מ"מ ' + type + ' מחוסם';
    return Object.keys(LG_SKU_MAP).filter(function (k) {
      return LG_SKU_MAP[k] === want;
    })[0] || null;
  }
  const hit = LG_SHOWER_WORKS.filter(function (r) {
    return r.work === work && r.mm === Number(mm) && r.type === type;
  })[0];
  // גם כשהשורה קיימת, המק"ט חייב להיות פריט אמיתי. שורה שמצביעה לשום
  // מקום היא הזמנה שתיתקע בחשבשבת.
  return (hit && LG_SKU_MAP[hit.sku]) ? hit.sku : null;
}

// אילו עבודות אפשריות לצירוף הזה, במקלחון.
function lgGlassWorks(mm, type) {
  return Object.keys(LG_GLASS_WORK).filter(function (w) {
    return !w || !!lgGlassSku(mm, type, w);
  });
}

// ─── תפריט הזכוכיות של "הזמנה לפי מידה" ─────────────────────────────
//
//  הטופס הזה נבנה לפני שהיה API לחשבשבת, והרשימה שבו נכתבה ביד: אחת-
//  עשרה מחרוזות כמו 'גלינה שקוף 8מ"מ', שאף אחת מהן אינה מק"ט ושתיים
//  מהן אפילו לא קיימות בקטלוג. התוצאה הייתה שקטה וחמורה — פריט שנוצר
//  כאן יצא **בלי `sku`**, ו-hashavshevet-order.js מדלג על כל שורה בלי
//  מק"ט. הזמנה שלמה נפתחה בחשבשבת בלי אף שורה.
//
//  מכאן והלאה הרשימה **נגזרת מהקטלוג החי** ולא נכתבת פעם שנייה. מה שאין
//  לו מק"ט לא מוצע, ומה שנוסף לקטלוג מופיע לבד.

// מה לא מוצע בטופס המידות, ולמה:
//   טריפלקס / דלתות נגרים — נמכרים בשיחה, לא בטופס מידות
//   גרפיקה — התזה **לפי בקשת הלקוח**, ולכן היא מחייבת סקיצה. חלבי הוא
//            התזה על כל הזכוכית ולכן כן נמצא כאן. זה ההבדל היחיד ביניהם
//            מבחינת הטופס, והוא כל הסיבה שאחד בפנים והשני בחוץ.
//   צורתי / עגול / CNC / צבע — אינם מלבן, ורוחב×גובה לא מתאר אותם
const LG_MEASURE_EXCLUDE = /טריפלקס|דלתות נגרים|גרפיקה|צורתי|עגול|CNC|צבע/;

const LG_MEASURE_PROCS = [
  { key: 'cut',    he: 'חתוך'  },
  { key: 'litush', he: 'מלוטש' },
  { key: 'chisum', he: 'מחוסם' },
];

// שם פריט מהקטלוג → { mm, type, chalavi, proc }, או null כשאינו זכוכית
// מלבנית שאפשר להזמין לפי מידה.
//
// הפירוק הוא מהשם ולא מהקוד בכוונה: הקודים אינם עקביים — `08HH` נושא אפס
// מוביל ו-`8HMH` לא, `8SH` מסתיים ב-H כמו `8SMH` אך האחד חתוך והשני
// מחוסם. השם הוא מה שהמפעל כותב, והוא היחיד שאפשר לסמוך עליו.
function lgParseGlassName(raw) {
  const n = String(raw || '').replace(/''/g, '"').trim();
  if (!n || LG_MEASURE_EXCLUDE.test(n)) return null;
  const m = n.match(/^(\d+)\s*מ"מ\s+(.*?)\s*(חתוך|מלוטש|מחוסם)$/);
  if (!m) return null;
  const proc = { 'חתוך': 'cut', 'מלוטש': 'litush', 'מחוסם': 'chisum' }[m[3]];
  let rest = m[2].trim();
  // חלבי אינו סוג זכוכית אלא מה שנעשה עליה, ולכן הוא יוצא מהשם והופך
  // לדגל. "8 מ"מ חלבי מחוסם" הוא שקוף שעוד יעבור במתיז — ובלי ההפרדה
  // הזו הוא היה מופיע ברשימת הסוגים כאילו הוא חומר בפני עצמו.
  const chalavi = /חלבי/.test(rest);
  rest = rest.replace(/\s*חלבי\s*/, ' ').trim();
  return { mm: Number(m[1]), type: rest || LG_GLASS_DEFAULT_BASE, chalavi, proc };
}

// בונה את התפריט מהקטלוג. `hasPrice` הוא מי שקובע מה מוצע בפועל:
// צירוף בלי מחיר **ללקוח הזה** הוא צירוף שאי אפשר לתמחר, ולכן גם אי
// אפשר להזמין — hashavshevet-order.js מדלג עליו בשקט. עדיף שלא יופיע.
//
// מחזיר: { <סוג>: { <עובי>: { plain:{proc:code}, chalavi:{proc:code} } } }
function lgMeasureMenu(catalog, hasPrice) {
  const ok = typeof hasPrice === 'function' ? hasPrice : function () { return true; };
  const byType = {};
  (catalog || []).forEach(function (e) {
    const code = e && (e.code || e.sku);
    if (!code || e.active === false) return;
    if (!ok(String(code).toUpperCase())) return;
    const p = lgParseGlassName(e.name);
    if (!p) return;
    const t   = byType[p.type] || (byType[p.type] = {});
    const row = t[p.mm] || (t[p.mm] = { plain: {}, chalavi: {} });
    (p.chalavi ? row.chalavi : row.plain)[p.proc] = String(code).toUpperCase();
  });
  return byType;
}

// צירוף → מק"ט, או null כשאין כזה. null הוא תשובה לגיטימית: למראה אין
// מחוסם, ולרוב הסוגים אין חלבי — והמסך חייב להציג את זה ולא להמציא קוד.
function lgMeasureSku(menu, type, mm, chalavi, proc) {
  const t = menu && menu[type];             if (!t)   return null;
  const row = t[mm];                        if (!row) return null;
  return (chalavi ? row.chalavi : row.plain)[proc] || null;
}

// האם לצירוף הזה יש חלבי בכלל — קובע אם תיבת הסימון מוצגת.
function lgMeasureHasChalavi(menu, type, mm) {
  const t = menu && menu[type], row = t && t[mm];
  return !!(row && Object.keys(row.chalavi).length);
}

// אילו עיבודים אפשריים לצירוף, לפי הסדר הקבוע של LG_MEASURE_PROCS.
function lgMeasureProcs(menu, type, mm, chalavi) {
  const t = menu && menu[type], row = t && t[mm];
  if (!row) return [];
  const have = chalavi ? row.chalavi : row.plain;
  return LG_MEASURE_PROCS.filter(function (p) { return !!have[p.key]; });
}

// ממיר מק"ט לשם מלא — מקור אמת יחיד לכל המערכת
// אם המק"ט לא קיים — מחזיר את הערך המקורי (לא שובר)
function lgSkuToName(sku) {
  if (!sku) return '';
  const upper = String(sku).toUpperCase().trim();
  return LG_SKU_MAP[upper] || sku;
}

// ─── אבטחה — הגנת XSS ────────────────────────────────────────────────
//  לכל ערך שמגיע מ-Firebase/משתמש ומוזרק ל-innerHTML חובה לעטוף ב-lgEsc().
//  שימוש:  el.innerHTML = `<div>${lgEsc(o.orderClient)}</div>`
function lgEsc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

//  לערכים שמוזרקים בתוך onclick="fn('${...}')" (מחרוזת JS במרכאות בודדות,
//  בתוך attribute במרכאות כפולות) — lgEsc לבד לא מספיק כאן: הדפדפן מפענח
//  HTML entities לפני שהוא מריץ את ה-JS, כך ש-&#39; חוזר להיות ' ושובר את המחרוזת.
//  שימוש:  onclick="fn('${lgJsStr(clientName)}')"
function lgJsStr(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r?\n/g, '\\n')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ─── כלי עזר פנימיים ─────────────────────────────────────────────────

function _lgClean(obj) {
  const r = {};
  for (const [k, v] of Object.entries(obj)) { if (v !== undefined) r[k] = v; }
  return r;
}

function _lgToday() { return new Date().toLocaleDateString('he-IL'); }

// ─── 13. מספרי הזמנות — מונה רץ ב-Firebase ──────────────────────────────

// מחזיר מספר הזמנה רץ ייחודי (L1000, L1001, ...)
// runTransaction מבטיח אטומיות — אין כפילויות גם אם שני לקוחות שולחים בו-זמנית
async function lgNextOrderNum() {
  const ref = _lgDb.ref('meta/orderCounter');
  const result = await ref.transaction(current => {
    return Math.max(current || 0, 999) + 1;
  });
  return 'L' + result.snapshot.val();
}

// ─── 14. מחירים — Firebase כמקור אמת ──────────────────────────────────

const LG_PRICE_ITEMS = [
  {cat:'מראות',        id:'mir-5-pol',    name:'מראה 5מ"מ מלוטש'},
  {cat:'מראות',        id:'mir-5-gray',   name:'מראה אפורה 5מ"מ מלוטש'},
  {cat:'מראות',        id:'mir-5-brnz',   name:'מראה ברונזה 5מ"מ מלוטש'},
  {cat:'מראות',        id:'mir-5-shape',  name:'מראה 5מ"מ צורתית'},
  {cat:'שקוף מלוטש',   id:'cl-4-pol',    name:'שקוף 4מ"מ מלוטש'},
  {cat:'שקוף מלוטש',   id:'cl-5-pol',    name:'שקוף 5מ"מ מלוטש'},
  {cat:'שקוף מלוטש',   id:'cl-6-pol',    name:'שקוף 6מ"מ מלוטש'},
  {cat:'שקוף מלוטש',   id:'cl-8-pol',    name:'שקוף 8מ"מ מלוטש'},
  {cat:'שקוף מלוטש',   id:'cl-10-pol',   name:'שקוף 10מ"מ מלוטש'},
  {cat:'שקוף מלוטש',   id:'cl-12-pol',   name:'שקוף 12מ"מ מלוטש'},
  {cat:'מחוסם',        id:'tmp-6',        name:'מחוסם 6מ"מ שקוף'},
  {cat:'מחוסם',        id:'tmp-8',        name:'מחוסם 8מ"מ שקוף'},
  {cat:'מחוסם',        id:'tmp-8-klir',   name:'מחוסם 8מ"מ קליר'},
  {cat:'מחוסם',        id:'tmp-8-granit', name:'מחוסם 8מ"מ גרניט'},
  {cat:'מחוסם',        id:'tmp-10',       name:'מחוסם 10מ"מ קליר'},
  {cat:'מחוסם',        id:'tmp-10-gray',  name:'מחוסם 10מ"מ אפור'},
  {cat:'מחוסם',        id:'tmp-15-klir',  name:'מחוסם 15מ"מ קליר'},
];

function lgFindPriceItem(glassName){
  if(!glassName) return null;
  const n = glassName.toLowerCase().replace(/"/g,'');
  if(n.includes('מראה')||n.includes('mir')){
    if(n.includes('ברונז')||n.includes('brnz')) return 'mir-5-brnz';
    if(n.includes('אפור')||n.includes('gray')||n.includes('gr')) return 'mir-5-gray';
    return 'mir-5-pol';
  }
  const mmM = n.match(/(\d+)\s*מ/)||n.match(/^(\d+)/);
  const mm  = mmM ? parseInt(mmM[1]) : 8;
  const isTmp    = n.includes('מחוסם')||n.includes('smh')||n.endsWith('mh')||n.includes('חיסום');
  const isKlir   = n.includes('קליר')||n.includes('klir')||n.includes('cm');
  const isAfor   = n.includes('אפור')||n.includes('gray');
  const isGranit = n.includes('גרניט')||n.includes('granit');
  if(isTmp){
    if(isGranit) return 'tmp-8-granit';
    if(mm<=6) return 'tmp-6';
    if(mm>=15&&isKlir) return 'tmp-15-klir';
    if(mm>=10&&isAfor) return 'tmp-10-gray';
    if(isKlir) return mm>=10?'tmp-10':'tmp-8-klir';
    return mm>=10?'tmp-10':'tmp-8';
  }
  // עובי לא מוכר (למשל 7/9/11/13+) — עדיף להחזיר null (לא מתומחר, גלוי) מאשר
  // לנחש "8 מ"מ קליר" בשקט; ניחוש שגוי כאן היה מוביל לנעילת מחיר שגוי, לא רק חסר.
  const map={4:'cl-4-pol',5:'cl-5-pol',6:'cl-6-pol',8:'cl-8-pol',10:'cl-10-pol',12:'cl-12-pol'};
  return map[mm]||null;
}

// ─── 14ב. קטלוג מק"טים — Firebase, מקור אמת עתידי (מחליף בהדרגה LG_SKU_MAP/IW_CODES/LG_PRICE_ITEMS) ──
//
//  skuCatalog/{CODE}  (CODE = מק"ט, לדוגמה "8SGMH")
//    שדות עסקיים   — מותר לסנכרון מחשבשבת לעדכן: name, hashavshevetCode, active, source
//    שדות תפעוליים — בבעלות המערכת שלנו בלבד, סנכרון לעולם לא נוגע בהם: glass, mm, proc, graphic
//
//  שלב 1 (נוכחי): תוספתי בלבד. כל מקום שמשתמש ב-IW_CODES/LG_SKU_MAP/LG_PRICE_ITEMS ממשיך
//  לעבוד בדיוק כמו היום — קודם בודקים skuCatalog, ורק אם אין שם רשומה נופלים חזרה לישן.
//  שלב 2 (עתידי, אחרי שכל המק"טים יעברו ויאומתו): הסרה הדרגתית של הקטלוגים הישנים.

//  kind: 'hardware' — פרזול ("פריט רגיל" בחשבשבת; בן, 1/11). חסר = זכוכית, כמו תמיד.
const LG_SKU_BUSINESS_FIELDS    = ['name', 'hashavshevetCode', 'active', 'source', 'kind'];
const LG_SKU_OPERATIONAL_FIELDS = ['glass', 'mm', 'proc', 'graphic', 'chalavi', 'triplex'];

//  שורות דוח הפריטים של חשבשבת → מה נכנס לקטלוג. "מכפלה" = זכוכית (כמו מאז
//  ומתמיד), "פריט רגיל" = פרזול (בן, 1/11: "הגדרנו בהתחלה לא למשוך את המקטים של
//  פריט רגיל"). סוג אחר (מונה וכו') לא נכנס. → [{ code, fields, price }]
//  ⚠️ בדוח עצמו הסוג כתוב "רגיל" (1/11: "רגיל: 404, מכפלה: 183, מונה: 1"); גם
//  "פריט רגיל" מתקבל, כפי שהוא מוצג בחשבשבת.
function lgHbItemsForCatalog(items) {
  const KIND = { 'מכפלה': '', 'רגיל': 'hardware', 'פריט רגיל': 'hardware' };
  return (items || []).filter(it => it && it.code && Object.prototype.hasOwnProperty.call(KIND, it.itemType || 'מכפלה'))
    .map(it => {
      const kind = KIND[it.itemType || 'מכפלה'];
      return { code: it.code, price: Number(it.price) || 0,
               fields: { name: it.name, hashavshevetCode: it.code, active: true, ...(kind ? { kind } : {}) } };
    });
}

// ניחוש שדות תפעוליים מתוך שם הפריט בחשבשבת (למשל '8 מ"מ שקוף מחוסם') — משמש רק כברירת מחדל
// חד-פעמית בסנכרון ראשון של מק"ט חדש (ר' syncSkuCatalogFromHashavshevet). לעולם לא דורס ערך
// תפעולי קיים — עריכה ידנית שכבר בוצעה תמיד גוברת על הניחוש.
// סוגי הזכוכית — מה החומר הוא, ותו לא.
//
// מסודר מהארוך לקצר, וזה קריטי: 'אסיד קליר' חייב להיבדק לפני 'אסיד', אחרת
// "10 מ''מ אסיד קליר" יזוהה כ'אסיד' ויאבד את הצירוף. אותו דבר ל'לקובל שחור'
// מול 'לקובל'.
//
// חלבי אינו ברשימה בכוונה — הוא לא סוג זכוכית אלא התזת חול. "8 מ''מ חלבי
// חתוך" נחתך כ-8 שקוף, הוא 8 שקוף בכל המערכת, ורק נושא דגל שאומר שהוא עוד
// חייב מעבר במתיז. אותו דבר לטריפלקס ולדלתות נגרים.
// מראה ושלושת גווניה מטופלים בנפרד למטה, ולכן אינם ברשימה הזו.
const LG_GLASS_TYPES_BY_LENGTH = [
  'לקובל שחור', 'לקובל לבן', 'מאסטר ליין',
  'אסיד קליר', 'גלינה שקוף', 'גלינה קליר',
  'צנצילה', 'פפיטה', 'ברונזה', 'גרניט', 'סבתא',
  'שקוף', 'קליר', 'אפור', 'אסיד'
];

// כשהשם מתאר גימור ולא חומר, החומר שמתחת הוא שקוף — כך הזכוכית נחתכת
// ובזה היא מנוהלת עד שהיא מגיעה לטיפול. צנצילה חלבי הוא החריג היחיד:
// שם החומר כן נאמר, וההתאמה לעיל תופסת אותו לפני שנגיע לכאן.
const LG_GLASS_DEFAULT_BASE = 'שקוף';
const LG_IMPLIES_BASE_GLASS = ['חלבי', 'דלתות נגרים'];

function lgGuessOperationalFromName(name) {
  const n = String(name || '');
  const guess = {};

  // עובי: "8 מ''מ" ‏· או צורת הטריפלקס "3+3" / "4+4", שהיא סכום השכבות
  const mmMatch = n.match(/(\d+)\s*מ["'׳״]{1,2}מ/);
  if (mmMatch) {
    guess.mm = parseInt(mmMatch[1], 10);
  } else {
    const lam = n.match(/(\d+)\s*\+\s*(\d+)/);
    if (lam) guess.mm = parseInt(lam[1], 10) + parseInt(lam[2], 10);
  }

  // מראה היא סוג בפני עצמו והגוון חלק ממנו: מראה רגילה, מראה אפורה, מראה
  // ברונזה. אי אפשר לחפש את הצירוף כמחרוזת כי השמות בחשבשבת לא עקביים —
  // "5 מ''מ מראה אפורה חתוך" מכיל אותו, "מראה 5 מ''מ אפורה עגולה" לא. לכן
  // בודקים את שתי המילים בנפרד. בלי זה מראה אפורה נופלת תחת "אפור" יחד עם
  // זכוכית אפורה רגילה, וזה מה שקרה עד עכשיו.
  if (n.includes('מראה')) {
    if (n.includes('אפור'))        guess.glass = 'מראה אפורה';
    else if (n.includes('ברונזה')) guess.glass = 'מראה ברונזה';
    else                           guess.glass = 'מראה';
  } else {
    const glass = LG_GLASS_TYPES_BY_LENGTH.find(g => n.includes(g));
    if (glass) guess.glass = glass;
    else if (LG_IMPLIES_BASE_GLASS.some(w => n.includes(w))) guess.glass = LG_GLASS_DEFAULT_BASE;
    // טריפלקס שלא נאמר בשמו מאיזו זכוכית הוא — שקוף, כמו כל השאר
    else if (n.includes('טריפלקס')) guess.glass = LG_GLASS_DEFAULT_BASE;
  }

  if (n.includes('מחוסם')) guess.proc = 'chisum';
  else if (n.includes('מלוטש')) guess.proc = 'litush';

  if (n.includes('גרפיקה')) guess.graphic = true;

  // התזת חול. טריפלקס חלבי מגיע כבר חלבי מהספק ולא עובר במתיז — הדגל נשאר
  // false שם, וזו בדיוק הסיבה שטריפלקס חייב להיות דגל ולא מילה בשם.
  if (n.includes('חלבי')) guess.chalavi = !n.includes('טריפלקס');

  if (n.includes('טריפלקס')) guess.triplex = true;

  return guess;
}

async function getSkuCatalog() {
  const snap = await _lgDb.ref('skuCatalog').once('value');
  return snap.exists() ? Object.values(snap.val()) : [];
}

// האזנה בזמן אמת — מחזיר פונקציית ניתוק, אותו דפוס כמו listenAllPrices
function listenSkuCatalog(callback) {
  const ref     = _lgDb.ref('skuCatalog');
  const handler = snap => {
    const list = snap.exists() ? Object.values(snap.val()) : [];
    lgSetSkuMins(list);                  // המינימום למ"ר של כל מק"ט — לחישוב המחיר במסך
    callback(list);
  };
  ref.on('value', handler);
  return () => ref.off('value', handler);
}

// עריכה ידנית מלאה (מסך ניהול באדמין) — אדם, לא סנכרון אוטומטי, רשאי לגעת בכל שדה כולל תפעוליים.
async function saveSkuCatalogItem(code, fields) {
  const c = String(code || '').toUpperCase().trim();
  if (!c) throw new Error('saveSkuCatalogItem: קוד מק"ט חסר');
  const snap     = await _lgDb.ref('skuCatalog/' + c).once('value');
  const existing = snap.val() || {};
  const record   = _lgClean({
    ...existing, ...fields,
    code:      c,
    source:    fields.source || existing.source || 'manual',
    createdAt: existing.createdAt || Date.now(),
    updatedAt: Date.now()
  });
  await _lgDb.ref('skuCatalog/' + c).set(record);
  return c;
}

async function deleteSkuCatalogItem(code) {
  const c = String(code || '').toUpperCase().trim();
  if (!c) return;
  await _lgDb.ref('skuCatalog/' + c).remove();
}

// עתידי — ייקרא מפונקציית סנכרון חשבשבת כשתחובר. נוגע אך ורק בשדות עסקיים —
// גם אם businessFields יכיל בטעות glass/mm/proc/graphic, הם מסוננים ולא נכתבים.
async function syncSkuCatalogFromHashavshevet(code, businessFields) {
  const c = String(code || '').toUpperCase().trim();
  if (!c) return;
  const safe = {};
  LG_SKU_BUSINESS_FIELDS.forEach(k => { if (businessFields && businessFields[k] !== undefined) safe[k] = businessFields[k]; });
  safe.source = 'hashavshevet';
  const snap     = await _lgDb.ref('skuCatalog/' + c).once('value');
  const existing = snap.val() || {};
  // ברירת מחדל לשדות תפעוליים מתוך שם הפריט — רק לשדה שעדיין לא הוגדר בכלל (לא דורס עריכה קיימת).
  // זהו ניחוש טקסטואלי, לא ודאי — מסומן ב-opAuto כדי שיוצג כ"לא מאומת" עד לבדיקה ידנית (ר' saveSkuCatalogItem).
  //  פרזול אינו זכוכית: "מגנט ישר שקוף" היה מנוחש כזכוכית שקופה ונכנס לרשימות הזכוכית
  const isHardware = (safe.kind || existing.kind) === 'hardware';
  const guess = isHardware ? {} : lgGuessOperationalFromName(safe.name || existing.name || '');
  const opFill = {};
  LG_SKU_OPERATIONAL_FIELDS.forEach(k => { if (existing[k] === undefined && guess[k] !== undefined) opFill[k] = guess[k]; });
  if (Object.keys(opFill).length) opFill.opAuto = true;
  //  מק"ט חדש מחשבשבת — מקבל את המינימום למ"ר של הסוג שלו (prices/minArea)
  if (existing.minArea === undefined) {
    try {
      const d = (await _lgDb.ref('prices/minArea').once('value')).val();
      const t = lgSkuMinType({ ...existing, ...safe, ...opFill });
      if (d && t && d[t] != null) opFill.minArea = Number(d[t]) || 0;
    } catch (_) {}
  }
  const record   = _lgClean({
    ...existing, ...safe, ...opFill,
    code:      c,
    createdAt: existing.createdAt || Date.now(),
    updatedAt: Date.now()
  });
  await _lgDb.ref('skuCatalog/' + c).set(record);
  return c;
}

// רזולוציה מאוחדת של קוד מק"ט מול קטלוג טעון-מראש (map: CODE -> record).
// null אם לא נמצא — הקורא נופל חזרה לקטלוג הישן שלו (IW_CODES וכו').
function lgResolveSkuCode(code, skuCatalogMap) {
  const c = String(code || '').toUpperCase().trim();
  const e = skuCatalogMap && skuCatalogMap[c];
  // בלי proc תפעולי אין מה להציג בבטחה — נופלים לקטלוג הישן (IW_CODES) אם יש שם הגדרה תקינה
  if (!e || e.active === false || !e.proc) return null;
  return {
    glass: e.glass, mm: e.mm, proc: e.proc,
    graphic: !!e.graphic,
    chalavi: !!e.chalavi,   // התזת חול — טיפול פנים, כמו גרפיקה
    triplex: !!e.triplex,   // משנה את המסלול: ר' lgNextStage
    label: e.name, sku: c, _fromCatalog: true
  };
}

// ─── 14ג. כרטיסי לקוח חשבשבת (hashavshevetAccounts) — תוספתי, מקביל ל-skuCatalog ──
//
//  hashavshevetAccounts/{KEY}  (KEY = "מפתח" הלקוח בחשבשבת, לדוגמה "14201")
//  עתידי: יתמלא מסנכרון דוח "כרטיסי לקוח" מחשבשבת (טלפון/מפתח/שם) — לא ידני.
//  ריק כברירת מחדל עד שהדוח יחובר.

async function getHashavshevetAccounts() {
  const snap = await _lgDb.ref('hashavshevetAccounts').once('value');
  return snap.exists() ? Object.values(snap.val()) : [];
}

function listenHashavshevetAccounts(callback) {
  const ref     = _lgDb.ref('hashavshevetAccounts');
  const handler = snap => callback(snap.exists() ? Object.values(snap.val()) : []);
  ref.on('value', handler);
  return () => ref.off('value', handler);
}

// עתידי — ייקרא מסנכרון דוח כרטיסי הלקוח. שדות עסקיים בלבד (שם/טלפון/מפתח/פעיל).
// ─── קריאות ל-API שלנו עם זהות המשתמש ───────────────────────────────────
//
//  ה-API בצד השרת בודק בעצמו שהקורא הוא אדמין (api/_verifyAdmin.js), ולכן
//  כל קריאה חייבת לשאת את ה-ID token. היו כאן רק ב-admin.html; משעה שגם
//  workday שולח וואטסאפ הם משותפים, כדי שלא ייווצר עותק שני שיתפצל.
async function _lgAuthFetch(url){
  const token = await (firebase.auth().currentUser && firebase.auth().currentUser.getIdToken());
  return fetch(url, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
}

//  opts.keepalive — הבקשה ממשיכה גם אם הדף נסגר / עובר מסך באמצע (בן, 19/11:
//  "מוכן" אחרי "סיים יום עבודה" לא הגיע לשרת פעמיים ביום). רק לבקשה קטנה (<64KB).
async function _lgAuthPost(url, payload, opts){
  const token = await (firebase.auth().currentUser && firebase.auth().currentUser.getIdToken());
  return fetch(url, {
    method: 'POST',
    keepalive: !!(opts && opts.keepalive),
    headers: Object.assign(
      { 'Content-Type': 'application/json' },
      token ? { Authorization: 'Bearer ' + token } : {}
    ),
    body: JSON.stringify(payload || {}),
  });
}

// ─── ריקון תור ההודעות היוצאות ──────────────────────────────────────────
//
//  הפעולה העסקית מכניסה הודעות ל-waOutbox ומסתיימת מיד. כאן מוציאים אותן.
//
//  ⚠️ למה בלופ ולא בקריאה אחת: אצל GREEN API הקצב הבטוח הוא 10 שניות בין
//  נמענים, ולכן 40 לקוחות הם מעל 6 דקות. כל קריאה ל-drain מוציאה פרוסה
//  קצרה ומחזירה remaining — אין request אחד שמחזיק את כל הזמן הזה.
//
//  ⚠️ ואם הטאב נסגר באמצע, שום הודעה לא אובדת: היא ממתינה בתור ויוצאת
//  בקריאה הבאה. התפיסה בשרת היא טרנזקציה, ולכן שני טאבים שמריצים את זה
//  יחד אינם יכולים לשלוח את אותה הודעה פעמיים.
// ─── מצב החיבור של WhatsApp ─────────────────────────────────────────
//
//  ⚠️ המכשיר מקושר ל-WhatsApp כ-Linked Device, והוא יכול להתנתק. כשזה
//  קורה GREEN API לרוב **אינה מחזירה שגיאה** — היא מכניסה את ההודעה
//  לתור שלה ל-24 שעות. לכן ה-drain שואל אותה לפני ששולח, וכותב את מה
//  שקיבל ל-waMeta/whatsapp. כאן רק קוראים אותו.
//
//  מצבים: authorized · notAuthorized · blocked · starting · sleepMode ·
//  suspended · unknown. רק הראשון אומר שההודעות יוצאות.
async function lgWaStatus(){
  try {
    const snap = await _lgDb.ref('waMeta/whatsapp').once('value');
    const v = snap.val() || {};
    return { state: v.state || 'unknown', pending: v.pending || 0,
             checkedAt: v.checkedAt || 0, reason: v.reason || '' };
  } catch(e){
    console.warn('lgWaStatus:', e && e.message);
    return { state: 'unknown', pending: 0, checkedAt: 0, reason: '' };
  }
}

// שואל את GREEN API עכשיו, בלי לגעת בתור ובלי לשלוח דבר.
async function lgWaCheckState(){
  try {
    const res = await _lgAuthPost('/api/whatsapp-drain', { checkOnly: true });
    if(!res.ok) return { state: 'unknown', pending: 0 };
    const d = await res.json();
    return { state: d.state || 'unknown', pending: d.remaining || 0 };
  } catch(e){
    console.warn('lgWaCheckState:', e && e.message);
    return { state: 'unknown', pending: 0 };
  }
}

let _lgDraining = false;

async function lgWaDrain(onProgress){
  // single-flight בתוך הטאב. השרת מוגן בטרנזקציה בכל מקרה, אבל אין טעם
  // לשלוח שתי קריאות שרק ייחסמו זו את זו.
  if(_lgDraining) return { ok: true, alreadyRunning: true };
  _lgDraining = true;
  let sent = 0, failed = 0, remaining = 0, deferred = 0, detail = null;
  try {
    // תקרה קשה — גם אם משהו בשרת מחזיר remaining לנצח, זה לא הופך ללופ
    // אינסופי שמכה ב-API.
    for(let round = 0; round < 40; round++){
      const res = await _lgAuthPost('/api/whatsapp-drain', {});
      if(!res.ok){
        const e = await res.json().catch(()=>({}));
        return { ok: false, sent, failed, remaining,
                 error: e.error || ('HTTP ' + res.status) };
      }
      const d = await res.json();
      sent      += (d.tally && d.tally.sent)     || 0;
      failed    += (d.tally && d.tally.error)    || 0;
      deferred  += (d.tally && d.tally.deferred) || 0;
      remaining  = d.remaining || 0;
      // ⚠️ מה שהשרת החזיר על הסבב האחרון, כדי שיהיה מה לחקור. בלי זה
      // "לא קרה כלום" ו"נכשל" נראים בדיוק אותו דבר — וזה בדיוק מה שהסתיר
      // את L9005 במשך שעה.
      detail = (d.results || []).slice(0, 5);
      if(onProgress) try { onProgress({ sent, failed, remaining, provider: d.provider }); } catch(_){}
      if(!remaining) break;
      // ⚠️ בלי זה היינו מסתובבים לנצח כשאין התקדמות — למשל כשהספק חסום
      // בסביבה הזו, או כש-drain אחר תפס את הרשומות.
      if(!d.processed) break;
    }
    // ⚠️ "יש מה לשלוח, ושום דבר לא זז, ואיש לא דחה בכוונה" — זו תקלה.
    // זה המצב המדויק שבו L9005 ישבה בתור: pending, attempts=0, ושקט מוחלט.
    const stalled = remaining > 0 && sent === 0 && failed === 0 && deferred === 0;
    return { ok: true, sent, failed, remaining, deferred, stalled, detail };
  } catch(e){
    console.error('lgWaDrain:', e);
    return { ok: false, sent, failed, remaining, error: e.message };
  } finally {
    _lgDraining = false;
  }
}

// ─── לאיזה מספר יוצאת ההודעה ללקוח ──────────────────────────────────────
//
//  מקור האמת הוא הטלפון בכרטיס הלקוח בחשבשבת. שם הוא מתוחזק, ומשם הוא
//  מסונכרן ל-hashavshevetAccounts.
//
//  order.phone הוא מה שהועתק להזמנה ביום שהיא נפתחה. הוא אינו מתעדכן כשהלקוח
//  מחליף מספר, ובהגשה מהפורטל הוא יכול להיות של מי שהעלה את הסקיצה ולא של
//  החשבון שמחויב. הודעה היא פעולה שיוצאת החוצה ואי אפשר להחזיר אותה, ולכן
//  היא צריכה לצאת למספר שבכרטיס.
//
//  מחזיר גם את המקור, כדי שהמסך יוכל להראות לפי מה נבחר המספר במקום להסתיר
//  את ההחלטה.
function lgResolveClientPhone(order, accountsMap, customerIdByPhone) {
  const normalize = p => String(p || '').replace(/[-\s]/g, '');
  const account   = k => (accountsMap || {})[String(k || '').trim()];

  // 0. הזמנה ידנית (בן, 13/11): רק הנייד שבן שמר — לעולם לא הטלפון של הכרטיס.
  //    לתצוגה בלבד; השרת קובע לפי waMeta/manualOrders (api/_wa-recipient.js).
  if (order && order.source === 'manual') {
    const mp = order.manualNotifySaved && order.manualNotify ? normalize(order.manualNotify.phone) : '';
    return { phone: mp, source: mp ? 'manual' : 'manual-missing', accountKey: null };
  }

  // 1. מפתח החשבון שרשום על ההזמנה עצמה
  let acc = account(order && order.customerId);

  // 2. דרך המשתמש שמאחורי טלפון ההתחברות — אותה שרשרת שבה
  //    api/hashavshevet-order.js מוצא את מפתח החשבון
  if (!acc || !acc.phone) {
    const key = (customerIdByPhone || {})[normalize(order && (order.clientPhone || order.phone))];
    if (key) acc = account(key);
  }

  if (acc && acc.phone) {
    return { phone: normalize(acc.phone), source: 'hashavshevet', accountKey: acc.key || null };
  }

  // 3. אין כרטיס או שאין בו טלפון — נופלים למה שעל ההזמנה, ואומרים זאת
  const own = normalize(order && order.phone);
  return { phone: own, source: own ? 'order' : 'none', accountKey: null };
}

async function syncHashavshevetAccount(key, businessFields) {
  const k = String(key || '').trim();
  if (!k) return;
  const safe = {};
  ['name', 'phone', 'email', 'hashavshevetCode', 'active'].forEach(f => { if (businessFields && businessFields[f] !== undefined) safe[f] = businessFields[f]; });
  safe.source = 'hashavshevet';
  const snap     = await _lgDb.ref('hashavshevetAccounts/' + k).once('value');
  const existing = snap.val() || {};
  const record   = _lgClean({
    ...existing, ...safe,
    key:       k,
    createdAt: existing.createdAt || Date.now(),
    updatedAt: Date.now()
  });
  await _lgDb.ref('hashavshevetAccounts/' + k).set(record);
  return k;
}

// מחשב מ"ר כולל של כל פריטי ההזמנה (w,h במ"מ שלמים)
function lgCalcOrderM2(order){
  return Math.round(((order.items||[]).reduce((s,item)=>{
    return s + lgCalcAreaM2(item.w||0, item.h||0);
  }, 0)) * 100) / 100;
}

// globalP = { 'mir-5-pol': 200, ... }
// clientP = { 'clientName': { 'mir-5-pol': 180, ... }, ... }
// המחיר למ"ר של מק"ט אחד בהזמנה אחת. frozenPrices גובר: זה המחיר שהיה
// ביום שההזמנה נכנסה, ונכתב ברגע שבן שינה מחיר במסך המחירונים
// (lgSavePriceChange). בן, 10/11: "שינוי מחיר — על הזמנות חדשות מעכשיו".
// אחריו מחירון הלקוח, ואחריו הכללי. אותו סדר בדיוק ב-api/hashavshevet-order.js.
function lgOrderPpm2(order, pid, cp, gp){
  const fz = (order && order.frozenPrices) || {};
  if (fz[pid] != null && Number(fz[pid]) > 0) return Number(fz[pid]);
  return parseFloat((cp||{})[pid]||(gp||{})[pid]||0) || 0;
}

function lgCalcOrderTotal(order, globalP, clientP){
  // מחיר נעול — ההזמנה כבר עברה ל-done/delivery/collected, המחיר קבוע
  if(order.totalFinal) return order.totalFinal;
  if(!(order.items||[]).length) return order.total||0;
  const cp = (clientP||{})[lgPriceClientName(order)]||{};
  const gp = globalP||{};
  let total = 0;
  let priced = 0;
  (order.items||[]).forEach(item=>{
    const name = item.glassFullName||item.name||'';
    // item.sku מוטבע רק כשהפריט נוצר דרך skuCatalog (המקור החדש) — תמחור מדויק לפי מק"ט.
    // בלי sku (כל פריט קיים/ישן) — ממשיך בדיוק כמו היום, ניחוש קטגוריה לפי שם חופשי.
    const pid  = item.sku || lgFindPriceItem(name);
    if(!pid) return;
    const ppm2 = lgOrderPpm2(order, pid, cp, gp);
    if(!ppm2) return;
    priced++;
    const area = lgBillAreaM2(item, order);
    total += area * ppm2;
  });
  if(!priced) return order.total||0;
  return Math.round(total);
}

// ── lgLockAndAdvance: מעביר stage + נועל מחיר — write אטומי אחד ──────────
// זהו ה-API המומלץ לכל מעבר ל-done/delivery.
// מבטיח: אין מצב שבו done ללא totalFinal, ולא totalFinal בשלב הלא נכון.
// מחזיר { locked, unpricedNames } — unpricedNames מפורט רק כשהנעילה בפועל
// רצה עכשיו (הזמנה שכבר נעולה מחזירה locked:false, unpricedNames:[]).
// הקורא יכול להציג אזהרה אם unpricedNames לא ריק — במקום שהמחיר הנמוך-מדי
// ישקוט בשקט בתוך totalFinal בלי שאף אחד ידע שחלק מהפריטים לא תומחרו.
async function lgLockAndAdvance(orderId, order, globalP, clientP, nextStage){
  const status = lgStageToStatus(nextStage);
  const update = { stage: nextStage, status, updatedAt: Date.now() };
  // מתי יצאה להובלה — הפורטל מציג ממנו "צפוי להגיע" (lgPortalArrival)
  if(nextStage === 'delivery') update.deliveryAt = update.updatedAt;
  // מתי הגיעה ל"מוכן לאיסוף" — רשת הביטחון של הודעת "מוכן" (lgReadyUnsentIds)
  if(nextStage === 'done') update.readyAt = update.updatedAt;
  //  השרת מתחיל לעקוב: אם "מוכן" לא ייצא מהדף תוך 3 דק', הוא שולח (api/_ready-net.js, בן 11/11).
  //  נשלח לפני הכתיבה ובלי לחכות — כדי שגם דף שנסגר מיד אחרי הסימון יספיק לשלוח אותו.
  //  גם מעבר להובלה (בן, 25/11): לכרטיס עם מספר קבוע ל"מוכן" (פלג) השרת שולח; לאחרים מדלג
  if((nextStage === 'done' || nextStage === 'delivery') && typeof _lgAuthPost === 'function'){
    try { _lgAuthPost('/api/whatsapp-dispatch', { kind:'ready-watch', orderIds:[String(orderId)] }).catch(()=>{}); } catch(e){}
  }
  const result = { locked: false, unpricedNames: [] };
  // נעל מחיר רק אם עדיין לא נעול. בודקים pricesLockedAt ולא totalFinal —
  // totalFinal יכול להיות באמת 0 (הזמנה שננעלה בלי אף פריט מתומחר), ואז
  // בדיקת !order.totalFinal הייתה מזהה זאת בטעות כ"עדיין לא ננעל" ונועלת שוב.
  if(!order.pricesLockedAt){
    result.locked = true;
    const cp = (clientP||{})[lgPriceClientName(order)]||{};
    const gp = globalP||{};
    let total=0, priced=0;
    // מקבצים לפי quantityGroupId — כך שהזמנת "3 יחידות" (3 שורות זהות
    // מ-lgMakeQuantityGroup) ננעלת כשורה אחת עם quantity:3, לא 3 שורות נפרדות.
    const groups = lgGroupByQuantityId(order.items||[]);
    const lockedItems = [];
    groups.forEach(({quantityGroupId, items})=>{
      const rep  = items[0];
      const qty  = items.length;
      const name = rep.glassFullName||rep.name||'';
      const pid  = rep.sku || lgFindPriceItem(name); // item.sku (מ-skuCatalog) גובר כשקיים
      const ppm2 = pid ? lgOrderPpm2(order, pid, cp, gp) : 0;
      if(!pid || !ppm2){ result.unpricedNames.push(name||'(ללא שם)'); return; }
      priced++;
      const area      = lgCalcAreaM2(rep.w||0, rep.h||0);
      const lineTotal = Math.round(area*ppm2*qty);
      total += lineTotal;
      lockedItems.push({ name, sku: rep.sku||pid, w:rep.w||0, h:rep.h||0, area, quantity:qty, quantityGroupId, pricePerM2:ppm2, lineTotal });
    });
    // תמיד נועל totalFinal — גם אם המחיר 0 (אין תמחור) כדי שהשדה תמיד יהיה ב-Firebase
    const finalTotal = (priced && total) ? total : (lgCalcOrderTotal(order, gp, cp) || order.total || 0);
    update.totalFinal     = finalTotal;
    update.totalM2        = lgCalcOrderM2(order);
    update.pricesLockedAt = Date.now();
    if(lockedItems.length) update.lockedItems = lockedItems;
  }
  await _lgDb.ref('orders/'+orderId).update(update);
  return result;
}

// ── הודעת "מוכן לאיסוף" שלא יצאה (בן, 9/11) ──
//  יום העבודה שולח את ההודעה מהדפדפן אחרי "סיום בדיקה". דף שנסגר / נטען מחדש
//  באותו רגע — ההודעה לא יוצאת ואיש לא יודע (דוח חיסום 50, 9/11: א.מ מראות ופלג).
//  בטעינת יום העבודה: הזמנות שהגיעו ל"מוכן" ב-24 השעות האחרונות, לפני יותר
//  מ-3 דקות (שהשליחה הרגילה תספיק לצאת), ובלי הודעה — נשלחות. השרת מדלג על
//  מה שכבר נשלח (whatsapp.sentAt / emailNotices.ready) ועל הזמנה פיקטיבית.
const LG_READY_NET_MIN_MS = 3 * 60 * 1000;
const LG_READY_NET_MAX_MS = 24 * 3600 * 1000;
function lgReadyUnsentIds(orders, now){
  const t = Number(now) || Date.now();
  return (orders || []).filter(o => {
    if(!o || o.stage !== 'done' || o.isTest) return false;
    const at = Number(o.readyAt) || 0;
    if(!at || t - at < LG_READY_NET_MIN_MS || t - at > LG_READY_NET_MAX_MS) return false;
    if(o.whatsapp && o.whatsapp.sentAt) return false;
    if(o.emailNotices && o.emailNotices.ready) return false;
    return true;
  }).map(o => String(o.id));
}

// ── עריכת מחירונים במערכת (בן, 10/11) ─────────────────────────────────
// המחירים נקבעים כאן ולא בחשבשבת: כל שורה בהזמנת הסוכן יוצאת עם המחיר
// שלנו, וחשבשבת לא מחשבת אותו מחדש. שינוי חל רק על הזמנות חדשות: לפני
// הכתיבה, כל הזמנה פתוחה (לא נעולה) שהמחיר שלה למק"ט היה זז מקבלת את
// המחיר הישן ב-frozenPrices — באותה כתיבה אטומית, כך שאין רגע שבו הזמנה
// קיימת רואה מחיר חדש.
//
// change = {
//   global:     { SKU: מחיר | null },             null = מחיקה
//   clients:    { מפתח: { SKU: מחיר | null } },
//   clientKeys: { מפתח: שם }                      מחירון לקוח חדש
//   removeClients: [מפתח]                          מחיקת מחירון לקוח שלם
//   note:       'תיאור קצר ליומן'
// }
// prices = הצומת prices כפי שהוא עכשיו (global, clients, clientKeys).
function lgPlanPriceChange(change, prices, orders){
  const P   = prices || {};
  const gp0 = Object.assign({}, P.global || {});
  const cl0 = JSON.parse(JSON.stringify(P.clients || {}));
  const ck0 = Object.assign({}, P.clientKeys || {});
  const gp1 = Object.assign({}, gp0);
  const cl1 = JSON.parse(JSON.stringify(cl0));
  const ck1 = Object.assign({}, ck0);
  const upd = {};
  const log = [];
  const num = v => (v == null || v === '' ? null : Math.round(Number(v) * 100) / 100);

  Object.entries(change.global || {}).forEach(([sku, v]) => {
    const to = num(v), from = gp0[sku] != null ? Number(gp0[sku]) : null;
    if (to === from) return;
    if (to == null) delete gp1[sku]; else gp1[sku] = to;
    upd['prices/global/' + sku] = to;
    log.push({ scope: 'global', sku, from, to });
  });
  Object.entries(change.clientKeys || {}).forEach(([k, name]) => {
    if (ck0[k] === name) return;
    ck1[k] = name;
    upd['prices/clientKeys/' + k] = name;
  });
  Object.entries(change.clients || {}).forEach(([k, list]) => {
    Object.entries(list || {}).forEach(([sku, v]) => {
      const cur = (cl0[k] || {})[sku];
      const to = num(v), from = cur != null ? Number(cur) : null;
      if (to === from) return;
      if (!cl1[k]) cl1[k] = {};
      if (to == null) delete cl1[k][sku]; else cl1[k][sku] = to;
      upd['prices/clients/' + k + '/' + sku] = to;
      log.push({ scope: k, name: ck1[k] || k, sku, from, to });
    });
  });
  (change.removeClients || []).forEach(k => {
    Object.entries(cl0[k] || {}).forEach(([sku, v]) =>
      log.push({ scope: k, name: ck0[k] || k, sku, from: Number(v), to: null }));
    delete cl1[k]; delete ck1[k];
    upd['prices/clients/' + k] = null;
    upd['prices/clientKeys/' + k] = null;
    upd['prices/clientPriceList/' + k] = null;
  });
  // כתיבה לשורש עם prices/clients/K ו-prices/clients/K/SKU יחד נדחית ב-Firebase
  // (נתיב חופף) — מחיקת לקוח שלם גוברת.
  Object.keys(upd).forEach(path => {
    const m = path.match(/^prices\/clients\/([^/]+)\/.+/);
    if (m && upd.hasOwnProperty('prices/clients/' + m[1])) delete upd[path];
  });

  const cpOld = _buildClientP(cl0, ck0);
  const cpNew = _buildClientP(cl1, ck1);
  let frozenOrders = 0;
  (orders || []).forEach(o => {
    if (!o || !o.id || o.pricesLockedAt) return;
    const items = Array.isArray(o.items) ? o.items : Object.values(o.items || {});
    const cOld = cpOld[lgPriceClientName(o)] || {};
    const cNew = cpNew[lgPriceClientName(o)] || {};
    const fz   = o.frozenPrices || {};
    let touched = false;
    const seen = {};
    items.forEach(it => {
      if (!it) return;
      const pid = it.sku || lgFindPriceItem(it.glassFullName || it.name || '');
      if (!pid || seen[pid] || (fz[pid] != null && Number(fz[pid]) > 0)) return;
      seen[pid] = 1;
      const before = parseFloat(cOld[pid] || gp0[pid] || 0) || 0;
      const after  = parseFloat(cNew[pid] || gp1[pid] || 0) || 0;
      if (!before || before === after) return;
      upd['orders/' + o.id + '/frozenPrices/' + pid] = before;
      touched = true;
    });
    if (touched) frozenOrders++;
  });
  return { upd, log, frozenOrders };
}

// ── מינימום למ"ר (בן, 7/12) — ר' lgItemMinArea ───────────────────────
// defaults = { chisum, litush, shaped, cut } — ברירת מחדל לכל סוג
// own      = { CODE: מספר } — כל המק"טים שיש להם מינימום משלהם (המצב המלא אחרי העריכה)
// catalog  = רשימת skuCatalog כפי שהיא עכשיו. מחזיר { upd, changed, frozenOrders }.
// הזמנה פתוחה שהמינימום שלה למק"ט היה זז מקבלת frozenMinArea/<קוד> = הישן —
// באותה כתיבה, כמו frozenPrices.
const LG_MIN_TYPES = ['chisum', 'litush', 'shaped', 'cut'];
function lgPlanMinArea(defaults, own, catalog, orders){
  const num = v => (v == null || v === '' || !isFinite(Number(v)) || Number(v) < 0) ? null : Math.round(Number(v) * 1000) / 1000;
  const d = {};
  LG_MIN_TYPES.forEach(t => { const v = num((defaults || {})[t]); d[t] = v == null ? 0 : v; });
  const ownN = {};
  Object.entries(own || {}).forEach(([c, v]) => { const n = num(v); if (n != null) ownN[String(c).toUpperCase()] = n; });
  const upd = { 'prices/minArea': d };
  const curMap = {}, newMap = {}, changed = [];
  (Array.isArray(catalog) ? catalog : Object.values(catalog || {})).forEach(e => {
    if (!e || !e.code) return;
    const c = String(e.code).toUpperCase();
    const cur = (e.minArea != null && e.minArea !== '' && isFinite(Number(e.minArea))) ? Number(e.minArea) : null;
    if (cur != null) curMap[c] = cur;
    const t = lgSkuMinType(e);
    if (!t && ownN[c] == null) { if (cur != null) newMap[c] = cur; return; }   // פרזול / סוג לא ידוע — לא נוגעים
    const to = ownN[c] != null ? ownN[c] : (d[t] || 0);
    newMap[c] = to;
    const isOwn = ownN[c] != null;
    if (to !== cur) { upd['skuCatalog/' + c + '/minArea'] = to; changed.push({ code: c, name: e.name || '', from: cur, to }); }
    if (isOwn !== !!e.minAreaOwn) upd['skuCatalog/' + c + '/minAreaOwn'] = isOwn ? true : null;
  });
  let frozenOrders = 0;
  (orders || []).forEach(o => {
    if (!o || !o.id || o.pricesLockedAt) return;
    const items = Array.isArray(o.items) ? o.items : Object.values(o.items || {});
    const fz = o.frozenMinArea || {};
    let touched = false;
    const seen = {};
    items.forEach(it => {
      const c = String((it && it.sku) || '').toUpperCase();
      if (!c || seen[c] || fz[c] != null) return;
      seen[c] = 1;
      const before = lgItemMinArea(it, o, curMap);
      const after  = lgItemMinArea(it, o, newMap);
      if (before === after) return;
      upd['orders/' + o.id + '/frozenMinArea/' + c] = before;
      touched = true;
    });
    if (touched) frozenOrders++;
  });
  return { upd, changed, frozenOrders };
}
async function lgSaveMinArea(defaults, own, catalog, orders){
  const plan = lgPlanMinArea(defaults, own, catalog, orders);
  const u = (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) || null;
  const key = _lgDb.ref('prices/log').push().key;
  plan.upd['prices/log/' + key] = {
    at: Date.now(), by: (u && u.email ? String(u.email).replace('@luzglass.local', '') : ''),
    note: 'מינימום למ"ר · ' + plan.changed.length + ' מק"טים', frozenOrders: plan.frozenOrders,
  };
  await _lgDb.ref().update(plan.upd);
  return plan;
}

async function lgSavePriceChange(change, prices, orders){
  const plan = lgPlanPriceChange(change, prices, orders);
  if (!plan.log.length && !Object.keys(plan.upd).length) return plan;
  const u = (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) || null;
  const key = _lgDb.ref('prices/log').push().key;
  plan.upd['prices/log/' + key] = {
    at: Date.now(),
    by: (u && u.email) || '',
    note: String(change.note || '').slice(0, 200),
    count: plan.log.length,
    frozenOrders: plan.frozenOrders,
    // יומן מלא עד 300 שורות; שינוי גורף גדול יותר נרשם בתיאור ובספירה בלבד
    changes: plan.log.slice(0, 300),
  };
  await _lgDb.ref().update(plan.upd);
  return plan;
}

async function savePricesGlobal(prices){
  await _lgDb.ref('prices/global').set(prices||{});
}

// שם הלקוח לחיפוש מחירון: הזמנה ידנית על כרטיס מזדמן נושאת priceClient (שם הכרטיס),
// ו-orderClient הוא שם הלקוח הפרטי. תאומה ב-api/hashavshevet-order.js — אם אחד משתנה, גם השני.
function lgPriceClientName(order) {
  return (order && (order.priceClient || order.orderClient)) || '';
}

function _buildClientP(rawClients, keyMap){
  const clientP = {};
  // לקוחות עם מחירים שמורים
  for(const [key, prices] of Object.entries(rawClients||{})){
    const name = keyMap[key]||key;
    clientP[name] = prices||{};
  }
  // לקוחות שנרשמו ב-clientKeys אך אין להם מחירים עדיין — מופיעים עם {} ריק
  for(const [key, name] of Object.entries(keyMap||{})){
    if(!clientP[name]) clientP[name] = {};
  }
  return clientP;
}

function listenAllPrices(callback){
  _lgDb.ref('prices').on('value', snap=>{
    const data = snap.val()||{};
    callback(data.global||{}, _buildClientP(data.clients, data.clientKeys));
  });
}

// לפורטל בלבד — קורא רק prices/global, לא את כל prices (שכולל היום גם
// צמתים אדמין-בלבד ב-Firebase Rules). אין יותר מחירי-לקוח מיוחדים, אז cp
// תמיד ריק — אותה התנהגות בפועל, בלי שהלקוח יזדקק להרשאת קריאה רחבה יותר.
function listenGlobalPrices(callback){
  _lgDb.ref('prices/global').on('value', snap => callback(snap.val()||{}, {}));
}

async function getAllPrices(){
  const snap = await _lgDb.ref('prices').once('value');
  const data  = snap.val()||{};
  return { globalP: data.global||{}, clientP: _buildClientP(data.clients, data.clientKeys) };
}

// ─── כלי מידות — חוק הפירוש המאושר ─────────────────────────────────────────
//
//  חוק הפירוש (מאושר):
//  • קלט עם נקודה  → מטרים × 1000   (.885 → 885,   1.95 → 1950, 3.5 → 3500)
//  • שלם ≤ 5       → מטרים × 1000   (2    → 2000,  5    → 5000)  — כמו בחשבשבת (4/11)
//  • שלם 6–300     → ס"מ × 10        (195  → 1950,  44   → 440,  300 → 3000)
//  • שלם > 300     → מ"מ ישיר        (445  → 445,   885  → 885,  1957 → 1957)
//
//  הגבול 300 הוא לפירוש הקלט בלבד, לא גבול עסקי.
//  ולידציה עסקית כברירת מחדל: 1–5000 מ"מ.
//  שדות ספציפיים (ידית, ציר, recess) מגדירים גבולות משלהם בנפרד.

function lgParseDimensionInput(rawStr) {
  const s = String(rawStr ?? '').trim().replace(',', '.');
  if (!s) return { ok: false, error: 'יש להזין מידה' };

  const hasDecimal = s.includes('.');
  const n = parseFloat(s);

  if (isNaN(n) || !isFinite(n)) return { ok: false, error: 'יש להזין מספר תקין' };
  if (n <= 0) return { ok: false, error: 'יש להזין מידה חיובית' };

  //  יחידה שנכתבה גוברת על הניחוש (בן, 3/11: "30 ממ" יצא 300):
  //  30 ממ / מ"מ / mm → 30 · 30 ס"מ / cm → 300 · 3 מ' / מטר / m → 3000
  const u = s.match(/^(\d*\.?\d+)\s*(?:(מ["'״׳]?מ|mm)|(ס["'״׳]?מ|cm)|(מטר|מ['׳]|m))$/i);
  let mm;
  if (u) {
    mm = Math.round(n * (u[2] ? 1 : u[3] ? 10 : 1000));
  } else if (hasDecimal) {
    mm = Math.round(n * 1000);
  } else {
    //  שלם עד 5 = מטרים, כמו בחשבשבת (בן, 4/11): התור מציג 2000 מ"מ כ-"2"
    const intVal = Math.trunc(n);
    mm = intVal <= 5 ? intVal * 1000 : intVal <= 300 ? intVal * 10 : intVal;
  }

  if (mm < 1)    return { ok: false, error: `מידה קטנה מדי (${mm} מ"מ)` };
  if (mm > 5000) return { ok: false, error: `מידה גדולה מדי — ${mm} מ"מ (מקסימום 5000 מ"מ)` };

  return { ok: true, mm };
}

// 885 → "0.885" / 1900 → "1.9" / 2000 → "2"  (לשדות עריכה — ללא trailing zeros)
function lgMmToMeterStr(mm) {
  if (mm == null || mm === '') return '';
  return (mm / 1000).toString();
}

// חישוב שטח — הפונקציה היחידה בכל המערכת (קלט: מ"מ שלמים, פלט: מ"ר ל-3 ספרות)
// lgCalcAreaM2(1900, 800) → 1.52    lgCalcAreaM2(885, 1200) → 1.062
function lgCalcAreaM2(widthMm, heightMm) {
  return Math.round((widthMm || 0) * (heightMm || 0) / 1000) / 1000;
}

// מינימום חיוב במ"ר ללקוח (בן, 28/10/2026) — אביבי: מלוטש 0.20, מחוסם 0.30, לכל חתיכה.
// לפי customerId (מפתח החשבון בחשבשבת). ⚠️ זהה ל-LG_MIN_AREA ב-api/hashavshevet-order.js —
// כך המחיר על המסך והכמות שנשלחת לחשבשבת אומרים אותו דבר.
const LG_MIN_AREA = {
  '450': { litush: 0.2, chisum: 0.3 },   // אביבי (כרטיס 450 בחשבשבת)
};
//
// מינימום לכל מק"ט (בן, 7/12: "לכל מק"ט אוכל להגדיר מינימום, ולכל סוג עיבוד —
// חיסום 0.30, מלוטש 0.20, צורתי 0.50", על כל הלקוחות). נקבע בדף המחירונים:
// ברירת מחדל לסוג ב-prices/minArea, ולכל מק"ט המינימום שחל עליו נכתב ב-
// skuCatalog/<קוד>/minArea (minAreaOwn = נקבע ידנית למק"ט). שינוי — רק להזמנות
// חדשות: הזמנה פתוחה מקבלת frozenMinArea/<קוד> = מה שחל עליה לפני השינוי.
// סדר: frozenMinArea → skuCatalog.minArea → LG_MIN_AREA (הכלל הישן) → בלי מינימום.
// ⚠️ זהה ל-itemMinArea ב-api/hashavshevet-order.js.
let LG_SKU_MIN = {};                     // קוד → minArea, מתמלא מ-listenSkuCatalog
function lgSkuMinType(e) {
  if (!e || e.kind === 'hardware') return '';
  if (/צורת/.test(String(e.name || ''))) return 'shaped';
  return ({ chisum: 'chisum', litush: 'litush', cut: 'cut' })[e.proc] || '';
}
function lgSetSkuMins(list) {
  const m = {};
  (Array.isArray(list) ? list : Object.values(list || {})).forEach(e => {
    if (e && e.code && e.minArea != null && e.minArea !== '' && isFinite(Number(e.minArea))) m[String(e.code).toUpperCase()] = Number(e.minArea);
  });
  LG_SKU_MIN = m;
}
function lgItemMinArea(item, order, skuMin) {
  const sku = String((item && item.sku) || '').toUpperCase();
  const fz = (order && order.frozenMinArea) || {};
  if (sku && fz[sku] != null && isFinite(Number(fz[sku]))) return Number(fz[sku]);
  const map = skuMin || LG_SKU_MIN || {};
  if (sku && map[sku] != null) return Number(map[sku]);
  const acc = order && typeof order === 'object' ? order.customerId : order;
  const rule = LG_MIN_AREA[String(acc || '')];
  if (!rule) return 0;
  return (item.chisum ? rule.chisum : (item.litush ? rule.litush : 0)) || 0;
}
function lgBillAreaM2(item, order, skuMin) {
  const area = lgCalcAreaM2(item.w || 0, item.h || 0);
  if (!area) return area;
  return Math.max(area, lgItemMinArea(item, order, skuMin));
}

// עיצוב מ"מ לתצוגה בכרטיסים (ללא יחידה — הקורא מוסיף " מ"מ")
function lgFormatMm(mm) { return String(mm || 0); }

// "195" → "195 → 1950 מ"מ"  /  "abc" → הודעת שגיאה  /  "" → ""
function lgDimPreviewText(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const r = lgParseDimensionInput(s);
  return r.ok ? s + ' → ' + r.mm + ' מ"מ' : r.error;
}

// ─── כמות — יצירה וקיבוץ ────────────────────────────────────────────

// יוצר מערך של qty פריטים מ-baseItem עם quantityGroupId משותף.
// קרא רק בזמן יצירת פריטים חדשים — אל תקרא לפונקציה זו בעת עדכון/שינוי סטטוס/עריכה.
function lgMakeQuantityGroup(baseItem, qty) {
  const n = Math.max(1, Math.min(500, Math.round(Number(qty) || 1)));
  const groupId = 'grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const result = [];
  for (let i = 1; i <= n; i++) {
    result.push({ ...baseItem, quantityGroupId: groupId, originalQuantity: n, groupIndex: i });
  }
  return result;
}

// מקבל מערך פריטים, מחזיר מערך קבוצות לתצוגה בלבד — לא משנה את המקור.
// כל קבוצה: { quantityGroupId, items, rep } כאשר rep הוא הפריט הראשון.
// פריטים ללא quantityGroupId (ישן/ידני) מוצגים כקבוצה של יחידה אחת.
function lgGroupByQuantityId(items) {
  const groups = [];
  const seen = Object.create(null); // groupId → index in groups
  (items || []).forEach((item, rawIdx) => {
    const gid = item.quantityGroupId || ('__solo_' + rawIdx);
    if (gid in seen) {
      groups[seen[gid]].items.push(item);
    } else {
      seen[gid] = groups.length;
      groups.push({ quantityGroupId: item.quantityGroupId || null, items: [item], rep: item });
    }
  });
  return groups;
}

// ─── ספריית הצורות ───────────────────────────────────────────────────
//
// שתי ספריות, ובכוונה:
//
//   factory   ספריית המפעל. אדמין כותב, כולם רואים. כאן נכנסות הצורות
//             שבן בונה פעם אחת ומשרת בהן את כל הלקוחות.
//   personal  הספרייה של הלקוח, לפי הטלפון שלו. לקוח שומר לעצמו צורה
//             שהוא מזמין שוב ושוב.
//
// מה שנשמר הוא **ערך קטלוג**, לא ציור: שם, ומה להוסיף. הצורה עצמה
// נבנית מהמנוע בכל פעם מחדש, ולכן צורה שנשמרה לפני חצי שנה מציירת את
// עצמה לפי הכללים של היום ולא לפי אלה שהיו אז.

const LG_SHAPE_LIB = 'shapeLibrary';

function _lgShapePath(scope, phone) {
  if (scope === 'factory') return LG_SHAPE_LIB + '/factory';
  const p = _lgNormalizePhone(phone);
  if (!p) throw new Error('ספרייה אישית דורשת טלפון');
  return LG_SHAPE_LIB + '/personal/' + p;
}

// מזהה יציב ובטוח לנתיב. שם בעברית אינו יכול להיות מפתח ב-RTDB, ושתי
// צורות באותו שם היו דורסות זו את זו.
function lgShapeId(name) {
  const slug = String(name || '').trim().replace(/[.#$/\[\]]/g, '').slice(0, 40);
  return 'sh_' + Date.now().toString(36) + '_' + (slug ? encodeURIComponent(slug) : 'x');
}

async function lgSaveShape(entry, scope, phone) {
  if (!entry || !entry.name) throw new Error('לצורה אין שם');
  // ‏**המזהה נוצר לפני הבדיקה.** הבדיקה דורשת מזהה, והמזהה
  // נוצר כאן — כך שכל שמירה נפלה על "לצורה אין מזהה" לפני שהגיעה
  // לשורה שיוצרת אותו. שתי השורות היו בסדר ההפוך.
  const id = entry.id || lgShapeId(entry.name);
  if (typeof lgCatalogValidate === 'function') {
    const errs = lgCatalogValidate(Object.assign({}, entry, { id: id }));
    if (errs.length) throw new Error(errs.join(' · '));
  }
  const rec = { id, name: entry.name, add: entry.add,
                origin: scope === 'factory' ? 'factory' : 'personal',
                createdAt: entry.createdAt || Date.now(), updatedAt: Date.now() };
  await _lgDb.ref(_lgShapePath(scope, phone) + '/' + id).set(_lgClean(rec));
  return rec;
}

async function lgLoadShapes(scope, phone) {
  try {
    const snap = await _lgDb.ref(_lgShapePath(scope, phone)).once('value');
    const v = snap.val() || {};
    // ערך פגום בספרייה לא יפיל את הגלריה — הוא פשוט לא ייכנס אליה
    return Object.keys(v).map(k => v[k]).filter(e =>
      e && e.name && e.add &&
      (typeof lgCatalogValidate !== 'function' || !lgCatalogValidate(e).length))
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  } catch (e) {
    console.warn('[LuzGlass] ספריית הצורות לא נטענה:', e && e.message);
    return [];
  }
}

async function lgDeleteShape(id, scope, phone) {
  if (!id) return;
  await _lgDb.ref(_lgShapePath(scope, phone) + '/' + id).remove();
}

// ─── הודעת טעינה ─────────────────────────────────────────────────────
console.log('%c[LuzGlass] firebase-db.js v2.11 ✓', 'color:#b8922a;font-weight:bold');
console.log('  לבדיקת חיבור: lgTest()');
