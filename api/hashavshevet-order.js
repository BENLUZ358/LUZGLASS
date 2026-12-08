// ═══════════════════════════════════════════════════════════════════
//  /api/hashavshevet-order — Vercel Serverless Function (Node runtime)
//
//  פותח הזמנה בחשבשבת דרך WizGround, plugin `imovein`.
//  נקרא מתור הסקיצות ב-admin.html בלחיצה על "הועבר לחשבשבת".
//
//  המעטפת והחתימה זהות ל-hashavshevet-items.js / -accounts.js. ההבדל
//  היחיד: ב-`reports` ה-pluginData הוא אובייקט, וב-`imovein` הוא מערך —
//  שורה אחת לכל פריט בהזמנה.
//
//  ── למה הנתונים נקראים מהשרת ולא מגיעים מהדפדפן ──
//  זה מסמך חשבונאי. הלקוח שולח orderId בלבד; כל מפתח חשבון, מק"ט, כמות
//  ומחיר נקראים כאן מ-Firebase דרך Admin SDK. דפדפן לא יכול להזריק מחיר.
//
//  משתני סביבה נדרשים (Vercel Dashboard → Project Settings):
//    WIZGROUND_SECRET               הסוד לחתימת MD5
//    HASHAVSHEVET_STATION           מזהה תחנה (GUID)
//    HASHAVSHEVET_COMPANY           קוד חברה
//    HASHAVSHEVET_NET_PASSPORT_ID   מזהה הדרכון
//    FIREBASE_SERVICE_ACCOUNT       ר' api/_verifyAdmin.js
//
//  אופציונלי — רק אם חשבשבת יגידו שהערכים שונים ל-imovein:
//    HASHAVSHEVET_IMOVEIN_NET_PASSPORT_ID   דורס את הדרכון לפלאגין הזה
// ═══════════════════════════════════════════════════════════════════

const crypto = require('crypto');
const { verifyAdmin } = require('./_verifyAdmin');
const { lgExternal, lgDatabaseUrl } = require('./_env');
const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const { lgEmailOrderAccount } = require('./_email-recipient');
const { lgManualRecFor } = require('./_manual-order');

const ENDPOINT     = 'https://ws.wizground.com/api';
// נגזרת ממפתח השירות — ר' lgDatabaseUrl ב-_env.js. הייתה קשיחה כאן, וזה
// נשבר בשקט בכל סביבה שאינה הייצור.
const DATABASE_URL = lgDatabaseUrl();

// סוגי המסמכים הרלוונטיים מתוך הטבלה בתיעוד:
//   30 = הזמנה        31 = הזמ' סוכן        34 = הזמ' רכש
//
// בהתחלה נאמר לנו "תמיד 30", ושלחנו 30. חשבשבת החזירו status:ok אבל שום
// מסמך לא נוצר, ואז התברר שההזמנות אצלנו נפתחות דרך "הזמנת סוכן" — כלומר
// 31, ולא 30. לכן זה לא מקודד קשיח יותר.
const DOCUMENT_TYPES = { '30': 'הזמנה', '31': "הזמ' סוכן", '34': "הזמ' רכש" };
const DEFAULT_DOCUMENT_ID = process.env.HASHAVSHEVET_DOCUMENT_ID || '31';

// ── מה נשלח בפועל ────────────────────────────────────────────────────────
//
//     accountKey · documentid · Reference · itemkey · Quantity · Agent
//
// המחיר לא נשלח — חשבשבת מושכים אותו מכרטיס הפריט. וכך גם warehouse
// ו-copies, שהוספתי קודם על סמך טבלת השדות והתבררו כמיותרים.
//
// Agent חזר אחרי שיומן הקליטה הראה "ERROR קוד עובד לא קיים" חמש פעמים,
// אחת לכל שורה. בשיחה נאמר שמספיקים חמישה שדות, אז הסרתי אותו — אבל
// דוגמת ה-JSON הרשמית שולחת "Agent": "999", וכלל 2 ב"בדיקות מיוחדות
// והערות" דורש שהסוכן יהיה חיובי ושונה מאפס. כשהשדה חסר הקליטה מציבה 0,
// וסוכן 0 לא קיים — ולכן כל שורה נפסלה.
//
// הערך ניתן לשינוי מהבקשה, כדי שאפשר יהיה לנסות קודים בלי פריסה מחדש.
const DEFAULT_AGENT = process.env.HASHAVSHEVET_AGENT || '1';
//
// ההשלכה החשובה של אי-שליחת מחיר: אסור לדלג על פריט רק בגלל שאין לו מחיר
// אצלנו. הגרסה הקודמת דילגה, ולכן שורות היו נשמטות מהמסמך בשקט.

function _adminApp() {
  if (getApps().length) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('missing FIREBASE_SERVICE_ACCOUNT env var');
  return initializeApp({ credential: cert(JSON.parse(raw)), databaseURL: DATABASE_URL });
}

function sign(pluginDataJson, secret) {
  return crypto.createHash('md5').update(pluginDataJson + secret, 'utf8').digest('hex');
}

// זהה ל-lgCalcAreaM2 ב-firebase-db.js. משוכפל בכוונה: אותו חישוב חייב
// לרוץ כאן בשרת, ואי אפשר לייבא קובץ דפדפן. אם אחד משתנה — שנה את שניהם.
function areaM2(widthMm, heightMm) {
  return Math.round((widthMm || 0) * (heightMm || 0) / 1000) / 1000;
}

// ── מינימום חיוב במ"ר ללקוח (בן, 28/10/2026) ─────────────────────────
//  אביבי: חתיכה מלוטשת נמכרת לפחות 0.20 מ"ר, מחוסמת לפחות 0.30 — לכל חתיכה,
//  כך ש-2 חתיכות מלוטשות קטנות הן לפחות 0.40. לפי מפתח החשבון בחשבשבת.
//  ⚠️ זהה ל-LG_MIN_AREA ב-firebase-db.js (המחיר על המסך) — אם אחד משתנה, גם השני.
const LG_MIN_AREA = {
  '450': { litush: 0.2, chisum: 0.3 },   // אביבי (כרטיס 450 בחשבשבת)
};
// מינימום לכל מק"ט (בן, 7/12) — skuCatalog/<קוד>/minArea, נקבע בדף המחירונים.
// סדר: frozenMinArea של ההזמנה → המק"ט → LG_MIN_AREA (הכלל הישן) → בלי מינימום.
// ⚠️ זהה ל-lgItemMinArea ב-firebase-db.js.
function itemMinArea(item, order, accountKey, skuMin) {
  const sku = String((item && item.sku) || '').toUpperCase();
  const fz = (order && order.frozenMinArea) || {};
  if (sku && fz[sku] != null && isFinite(Number(fz[sku]))) return Number(fz[sku]);
  const map = skuMin || {};
  if (sku && map[sku] != null) return Number(map[sku]);
  const rule = LG_MIN_AREA[String(accountKey || '')];
  if (!rule) return 0;
  return (item.chisum ? rule.chisum : (item.litush ? rule.litush : 0)) || 0;
}
function billAreaM2(item, accountKey, order, skuMin) {
  const area = areaM2(item.w || 0, item.h || 0);
  if (!area) return area;
  return Math.max(area, itemMinArea(item, order, accountKey, skuMin));
}
// skuCatalog → { קוד: minArea }
function skuMinMap(catalog) {
  const m = {};
  Object.values(catalog || {}).forEach(e => {
    if (e && e.code && e.minArea != null && e.minArea !== '' && isFinite(Number(e.minArea))) m[String(e.code).toUpperCase()] = Number(e.minArea);
  });
  return m;
}

// "L1000" → "1000"  ·  "2026-54321" → "202654321"
// Reference בחשבשבת הוא מספרי עד 9 ספרות; מספרי ההזמנה שלנו אינם מספריים.
function toReference(orderNum) {
  const digits = String(orderNum || '').replace(/\D/g, '');
  if (!digits)             return { ok: false, error: `מספר ההזמנה "${orderNum}" לא מכיל ספרות` };
  if (digits.length > 9)   return { ok: false, error: `מספר ההזמנה "${orderNum}" נותן ${digits.length} ספרות, והמקסימום הוא 9` };
  if (Number(digits) <= 0) return { ok: false, error: `מספר ההזמנה "${orderNum}" מתורגם ל-0, וחשבשבת דורשים חיובי` };
  return { ok: true, reference: String(Number(digits)) };
}

// מחירוני הלקוח שמורים תחת מפתח החשבון בחשבשבת (prices/clients/14201),
// ואילו החיפוש נעשה לפי שם הלקוח שעל ההזמנה. prices/clientKeys מחזיק את
// התרגום. זו בדיוק המרה ש-_buildClientP עושה ב-firebase-db.js לדפדפן —
// משוכפלת כאן כי זה קובץ Node ולא סקריפט דפדפן. אם אחד מהם משתנה, גם השני.
function clientPricesByName(prices) {
  const out    = {};
  const keyMap = (prices && prices.clientKeys) || {};
  for (const [key, list] of Object.entries((prices && prices.clients) || {})) {
    out[keyMap[key] || key] = list || {};
  }
  return out;
}

// שם הלקוח לחיפוש מחירון: הזמנה ידנית על כרטיס מזדמן (99) נושאת priceClient = שם הכרטיס,
// ו-orderClient = שם הלקוח הפרטי. זו תאומה של lgPriceClientName ב-firebase-db.js —
// אם אחד מהם משתנה, גם השני.
function lgPriceClientName(order) {
  return (order && (order.priceClient || order.orderClient)) || '';
}

// מפתח החשבון. הזמנה ידנית: הכרטיס שבן בחר (רק אם יש רשומה מהימנה והכרטיס קיים בחשבשבת);
// כל השאר — כמו תמיד: משתמש הפורטל, ואז הכרטיס שנבחר בקליטות.
async function pickAccountKey(db, order) {
  if (order && order.source === 'manual') {
    //  רשומה של כרטיס אחר = כאילו אין רשומה (הגנה כפולה)
    const rec = await lgManualRecFor(db, order);
    if (rec) {
      const acc = (await db.ref('hashavshevetAccounts/' + order.customerId).once('value')).val();
      if (acc) return String(order.customerId);
    }
    return null;
  }
  //  הזמנה מקבוצת וואטסאפ מקושרת: הכרטיס של הקבוצה, לא של מי ששלח.
  //  הר מקלחונים (1358) נשלחת מהטלפון של המקום לאמבט, ו-7 הזמנות נכנסו
  //  לכרטיס 14201 (בן, 29/11). לקוח לא יכול ליצור הזמנה עם waGroup /
  //  waMessageId (חוקי ה-DB), כך שה-customerId כאן נכתב רק בשרת.
  if (order && order.source === 'whatsapp' && order.waGroup && order.waMessageId && order.customerId) {
    const acc = (await db.ref('hashavshevetAccounts/' + order.customerId).once('value')).val();
    if (acc) return String(order.customerId);
  }
  const phone = String((order && (order.clientPhone || order.phone)) || '').replace(/[-\s]/g, '');
  const user  = phone ? (await db.ref('users/' + phone).once('value')).val() : null;
  return (user && user.customerId) || await lgEmailOrderAccount(db, order);
}

// הזמנה ידנית בלי מפתח חשבון — הסבר אמיתי במקום "אין טלפון לקוח"
async function manualAccountError(db, order) {
  return (await lgManualRecFor(db, order))
    ? { error: 'כרטיס הלקוח של ההזמנה הידנית לא נמצא — סנכרן לקוחות', code: 'manual-unknown-card' }
    : { error: 'הטלפון של ההזמנה הידנית לא נשמר — שמור אותו בשורה האדומה בתור הסקיצות', code: 'manual-missing' };
}

// ── המידה על השורה: SM_Extratext1 ─────────────────────────────────────
//
//  "3) 550x1885" — מספר השורה ורוחב×גובה במ"מ. 50 תווים מותרים.
//
//  גורמי המכפלה עצמם לא ניתנים לכתיבה דרך ה-API — שני סיבובי ניסוי, שבעה
//  שדות, אפס. אבל הטקסט נקלט (נבדק), ומה שחשוב באמת הוא שהמידה תופיע על
//  השורה בחשבשבת, ליד המק"ט, כדי שאפשר יהיה להשוות אותה מול הסקיצה.
//
//  ⚠️ המספר הוא של השורה שנשלחה, לא של הפריט. buildLines מדלג על פריטים
//  בלי מק"ט, מידות או מחיר — וספירה לפי מיקום הפריט הייתה מתפצלת מהמספור
//  בחשבשבת בשקט: הפריט הרביעי שלנו היה השורה השלישית שלהם. לכן המונה רץ
//  על השורות שנכנסות למערך, והמספר נרשם חזרה על הפריט (hsLine). כך שני
//  הצדדים מסכימים בהגדרה, ולא משנה באיזה סדר חשבשבת מציגים את השורות.
//
//  ובתיקון: "בטל יתרה" על השורה הישנה ושורה חדשה עם אותו מספר — ר'
//  INVOICE_STATION_BUILD.md חלק ב.
//  כמות: הזמנה של 5 יחידות מאותה מידה היא 5 פריטים אצלנו ו-5 שורות אצלם,
//  כל אחת עם השטח של חתיכה אחת — הסה"כ נכון, אבל 5 שורות זהות נראות כמו
//  כפילות. seq/total מוסיף "(2/5)" כדי שיהיה כתוב על השורה שהיא אחת מתוך
//  קבוצה. רק כשיש יותר מאחת: על שורה בודדת זה רעש.
//
//  ⚠️ הספירה היא של השורות שנשלחו, לא של הכמות שהוזמנה (originalQuantity).
//  אם חתיכה אחת מתוך החמש דולגה — אין לה מחיר, למשל — יש 4 שורות, ו-"2/5"
//  היה מכריז במסמך על חתיכה חמישית שאיננה בו.
const LG_LINE_TEXT_MAX = 50;
// "שם פריט" (itemname) — זכוכית + רווח + שם הסקיצה. נבדק מול חשבשבת על L1098 (21/10). ר' buildLines.
const LG_HS_SEND_ITEMNAME = true;
function lineText(n, w, h, seq, total) {
  const mm = v => String(Math.round(Number(v) || 0));
  const qty = total > 1 ? ' (' + seq + '/' + total + ')' : '';
  return (n + ') ' + mm(w) + 'x' + mm(h) + qty).slice(0, LG_LINE_TEXT_MAX);
}

// בונה שורה אחת לכל פריט. Quantity = שטח במ"ר, כי הפריטים בחשבשבת הם
// מסוג "מכפלה" והמחיר שם הוא למ"ר.
//
// המחיר נשלח. פעם הוא לא נשלח, מתוך הנחה שחשבשבת יתמחרו לפי כרטיס הפריט —
// ההזמנה האמיתית הראשונה (1058) הוכיחה שזה לא קורה: השורה נכנסה עם מחיר
// 0.000 וסה"כ 0, בעוד שאותו מק"ט שהוקלד ביד בממשק שלהם קיבל 171. התמחור
// האוטומטי הוא של מסך ההקלדה, לא של הקליטה דרך ה-API.
//
// hsLines ממפה מפתח פריט (אינדקס במערך, או המפתח ב-Firebase) למספר השורה
// שלו בחשבשבת, ו-null לפריט שדולג — כדי ששליחה חוזרת תנקה מספר ישן.
//  בדיקת מחיר מדף המחירונים (בן, 2/12): "לוודא שזה באמת שולח עם המחיר ששינינו".
//  אותה הזמנה אמיתית של הלקוח (אותו שם → אותו מחירון, אותו כרטיס), אבל שורה אחת של
//  מ"ר אחד מהמק"ט הנבדק ובלי frozenPrices — כלומר: במה תצא ההזמנה **הבאה**. רק ב-dryRun.
function lgPriceTestOrder(order, sku) {
  const o = Object.assign({}, order || {});
  o.items = [{ sku: String(sku), name: String(sku), w: 1000, h: 1000, quantity: 1 }];
  o.frozenPrices = null;
  o.frozenMinArea = null;
  delete o.hashavshevet;
  return o;
}

function buildLines(order, accountKey, reference, documentId, agent, globalPrices, clientPrices, skuMin) {
  const cp    = (clientPrices || {})[lgPriceClientName(order)] || {};
  const gp    = globalPrices || {};
  // שם הסקיצה, כפי שנרשם בתור. בן, 19/10/2026: בחשבשבת "שם פריט" נושא אותו ליד
  // הזכוכית ("8 מ"מ שקוף מחוסם לימור") — כך מזהים בהזמנה לאיזו עבודה כל שורה שייכת.
  const sketchName = String(order.sketchName || '').trim();
  const lines = [];
  const preview = [];
  const skipped = [];
  const unpriced = [];
  const hsLines = {};

  const entries = Array.isArray(order.items) ? order.items.map((it, k) => [String(k), it])
                : (order.items && typeof order.items === 'object') ? Object.entries(order.items)
                : [];

  // מעבר ראשון: מי נכנס בכלל. המספור והספירה לפי קבוצה חייבים להיקבע על
  // הרשימה הזו ולא על entries, כי הדילוגים הם שמפרידים בין המספר שלנו לשלהם.
  const ok = [];
  entries.forEach(([key, item], i) => {
    if (!item || typeof item !== 'object') return;
    hsLines[key] = null;
    const name = item.glassFullName || item.name || `פריט ${i + 1}`;
    const sku  = item.sku;
    if (!sku) { skipped.push({ name, reason: 'אין מק"ט (sku) על הפריט' }); return; }

    // השטח לחיוב — עם המינימום של הלקוח, אם יש לו (LG_MIN_AREA)
    const qty = billAreaM2(item, accountKey, order, skuMin);
    if (!qty) { skipped.push({ name, sku, reason: 'שטח 0 — חסרות מידות' }); return; }

    // מחירון הלקוח קודם, ואחריו הגלובלי — אותו סדר בדיוק שבו lgCalcOrderTotal
    // מחשב את הסכום שעל המסך, כדי שהמסמך בחשבשבת והמסך לא יגידו שני דברים.
    // frozenPrices קודם: המחיר שנשמר להזמנה כשבן שינה מחירון אחריה
    // (lgOrderPpm2 ב-firebase-db.js — אותו סדר).
    const fz   = order.frozenPrices || {};
    const ppm2 = (fz[sku] != null && Number(fz[sku]) > 0) ? Number(fz[sku])
               : parseFloat(cp[sku] || gp[sku] || 0);
    // בלי מחיר — השורה **נשלחת ב-0**, ומסומנת (בן, 19/10/2026: "אפשר לעלות
    // אותו עם מחיר 0 אבל עם אזהרה שאין מחיר למק"ט, כי בחשבונית מתקנים מחיר;
    // עכשיו זה תוקע אותי"). קודם היא דולגה, כי שורת אפס נראית כמו מתנה;
    // את זה שומרת עכשיו האזהרה — כל שורה כזו נמנית בשמה בחלון, ואי אפשר
    // להתעלם ממנה (sqSendHashavshevet לא סוגר את החלון כשיש unpriced).

    ok.push({ key, item, name, sku, qty, ppm2 });
  });

  // כמה שורות יש בכל קבוצת כמות, מבין אלה שנשלחות. פריט בלי quantityGroupId
  // (ידני, ישן, או כזה שפוצל מהקבוצה בתיקון מידה) הוא קבוצה של עצמו.
  const groupTotal = Object.create(null);
  ok.forEach(o => {
    const g = o.item.quantityGroupId;
    if (g) groupTotal[g] = (groupTotal[g] || 0) + 1;
  });
  const groupSeen = Object.create(null);

  ok.forEach(({ key, item, name, sku, qty, ppm2 }) => {
    if (!ppm2) unpriced.push({ name, sku, hsLine: lines.length + 1 });
    // המספר נקבע כאן, אחרי כל הדילוגים — ר' lineText למעלה.
    const n     = lines.length + 1;
    const g     = item.quantityGroupId;
    const total = g ? groupTotal[g] : 1;
    const seq   = g ? (groupSeen[g] = (groupSeen[g] || 0) + 1) : 1;
    const text  = lineText(n, item.w, item.h, seq, total);

    // סדר המפתחות הוא חלק מחוזה החתימה — אין לשנות.
    // SM_Extratext1 בסוף: החתימה מחושבת על המחרוזת שנשלחת בפועל
    // (ר' pluginDataJson למטה), ולכן תוספת בסוף אינה שוברת אותה.
    const line = {
      accountKey: String(accountKey),
      documentid: documentId,
      Reference:  reference,
      itemkey:    String(sku),
      Quantity:   qty.toFixed(3),
      price:      ppm2.toFixed(3),
      Agent:      String(agent),
      SM_Extratext1: text,
    };
    // ‏itemname — "שם פריט" בחשבשבת. **רק כשיש שם לסקיצה**: בלעדיו השורה נשארת
    // בדיוק כפי שהייתה, וחשבשבת ממשיכים לתת לה את שם הפריט שלהם. ⚠️ שדה שלא
    // נוסה מול חשבשבת עד 19/10 — הניסיון הראשון נעשה על הזמנה אמיתית אחת מול בן.
    // בסוף, אחרי SM_Extratext1: החתימה מחושבת על המחרוזת שנשלחת, ולכן רק תוספת
    // בסוף אינה שוברת את סדר המפתחות.
    //
    // 20/10: "זכוכית — שם" הגיע לחשבשבת משובש: "—" הפך ל"ק" (קידוד עברית ישן) והעברית
    // התהפכה (L1079). 21/10: בלי הקו, על L1098 — "8 מ"מ שקוף מחוסם 3515" יצא נכון.
    // לכן: זכוכית + רווח + שם הסקיצה, ותווים שחשבשבת לא מציגים (—, –, ״, ׳) מוחלפים
    // ברגילים — גם כשהם בתוך שם הסקיצה ("שירה — התבור 6").
    const privateName = order.source === 'manual' ? String(order.privateName || '').trim() : '';
    if (LG_HS_SEND_ITEMNAME && (sketchName || privateName)) {
      const plain = s => String(s || '').replace(/[—–]/g, ' ').replace(/״/g, '"').replace(/׳/g, "'").replace(/\s+/g, ' ').trim();
      const glass = plain(item.glassFullName || item.name || '');
      const name  = plain(sketchName);
      const priv  = plain(privateName);
      if (priv) {
        // השם הפרטי לא נחתך לעולם: מקצרים קודם את שם הסקיצה, אחר כך (אם צריך) את הזכוכית
        const MAX = LG_LINE_TEXT_MAX;
        const base = [glass, priv].filter(Boolean).join(' ');
        let nm = name;
        if (nm) {
          const room = MAX - base.length - 1;
          nm = room >= 1 ? nm.slice(0, room).trim() : '';
        }
        let text2 = [glass, nm, priv].filter(Boolean).join(' ');
        if (text2.length > MAX) {
          const gRoom = MAX - priv.length - 1;
          text2 = (gRoom >= 1 ? glass.slice(0, gRoom).trim() + ' ' + priv : priv).slice(0, MAX);
        }
        line.itemname = text2;
      } else if (name) {
        line.itemname = (glass ? glass + ' ' + name : name).slice(0, LG_LINE_TEXT_MAX);
      }
    }
    lines.push(line);
    hsLines[key] = n;

    preview.push({ name, sku, qty: qty.toFixed(3), ppm2, hsLine: n, text, ...(ppm2 ? {} : { unpriced: true }),
                   ...(line.itemname ? { itemname: line.itemname } : {}) });
  });

  return { lines, preview, skipped, hsLines, unpriced };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'method not allowed' }); return; }

  const auth = await verifyAdmin(req);
  if (!auth.ok) { res.status(auth.status).json({ error: auth.error }); return; }

  const SECRET  = process.env.WIZGROUND_SECRET;
  const STATION = process.env.HASHAVSHEVET_STATION;
  const COMPANY = process.env.HASHAVSHEVET_COMPANY;
  const NET_ID  = process.env.HASHAVSHEVET_IMOVEIN_NET_PASSPORT_ID
               || process.env.HASHAVSHEVET_NET_PASSPORT_ID;

  if (!SECRET || !STATION || !COMPANY || !NET_ID) {
    console.error('hashavshevet-order: missing env vars', {
      hasSecret: !!SECRET, hasStation: !!STATION, hasCompany: !!COMPANY, hasNetId: !!NET_ID
    });
    res.status(500).json({ error: 'server not configured — missing environment variables' });
    return;
  }

  const body    = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const orderId = String(body.orderId || '').trim();
  const dryRun  = body.dryRun !== false;   // ברירת מחדל: לא שולחים. חייבים dryRun:false במפורש.
  const force   = body.force === true;
  //  בדיקת מחיר (דף המחירונים) — רק בהרצה בלי שליחה; ר' lgPriceTestOrder
  const priceTest = (body.priceTest && dryRun) ? String(body.priceTest.sku || '').trim() : '';

  if (!orderId) { res.status(400).json({ error: 'orderId חסר' }); return; }

  try {
    const db = getDatabase(_adminApp());

    const [orderSnap, pricesSnap, catSnap] = await Promise.all([
      db.ref('orders/' + orderId).once('value'),
      db.ref('prices').once('value'),
      db.ref('skuCatalog').once('value'),
    ]);
    const skuMin = skuMinMap(catSnap.val());

    const orderRaw = orderSnap.val();
    if (!orderRaw) { res.status(404).json({ error: 'הזמנה לא נמצאה' }); return; }
    const order = priceTest ? lgPriceTestOrder(orderRaw, priceTest) : orderRaw;

    // הזמנה פיקטיבית. התהליך כולו זהה — אותן בדיקות, אותה בקשה, אותו רישום
    // ואותה תשובה — רק שהקריאה לשרת של חשבשבת לא יוצאת. ר' _simulated למטה.
    const isTest = order.isTest === true;

    // ── אי-כפילות: לא פותחים את אותה הזמנה פעמיים בחשבשבת ──
    if (order.hashavshevet && order.hashavshevet.sentAt && !force && !priceTest) {
      res.status(409).json({
        error: 'ההזמנה כבר נשלחה לחשבשבת',
        sentAt:    order.hashavshevet.sentAt,
        reference: order.hashavshevet.reference,
        // התשובה השמורה חוזרת מכאן ולא מרשומת ההזמנה בדפדפן, כי היא לא
        // עוברת ב-lgNormalizeOrder בכוונה: 4000 תווים כפול כל הזמנה בצומת
        // שכל דף מוריד במלואו. כאן היא נטענת רק כשמבקשים אותה.
        response:  order.hashavshevet.response || null,
        httpOk:    order.hashavshevet.httpOk ?? null,
        simulated: order.hashavshevet.simulated || null,
        hint:      'שלח force:true כדי לשלוח שוב ביודעין',
      });
      return;
    }

    // ── Reference ──
    const ref = toReference(order.orderNum);
    if (!ref.ok) { res.status(422).json({ error: ref.error }); return; }

    // ── accountKey: מפתח החשבון של הלקוח ──
    const phone = String(order.clientPhone || order.phone || '').replace(/[-\s]/g, '');
    // הזמנה ממייל של לקוח בלי משתמש פורטל (אביבי, פלג) — לפי הכרטיס שבחרת בקליטות
    // הזמנה ידנית — לפי הכרטיס שבהזמנה. ר' pickAccountKey
    //  המזהה מהנתיב — הרשומה הידנית נמצאת לפיו, לא לפי שדה שנשמר בתוך ההזמנה
    //  Mirala (בן, 8/12; סקירה I7): הסכום בחשבשבת לא יוצא כמו מה שהלקוח שילם (משלוח, תוספות, מינימום),
    //  וגם חשבונית לעסק. עד שרואה החשבון מחליט — החשבונית של הזמנת אתר נעשית ביד.
    if (order.mirala) {
      res.status(422).json({ error: 'הזמנה מאתר Mirala — החשבונית נעשית ביד בחשבשבת לפי הסכום ששולם', code: 'mirala-manual' });
      return;
    }
    const accountKey = await pickAccountKey(db, { ...order, id: orderId });
    if (!accountKey && order.source === 'manual') {
      res.status(422).json(await manualAccountError(db, { ...order, id: orderId }));
      return;
    }
    if (!accountKey && !phone) { res.status(422).json({ error: 'להזמנה אין טלפון לקוח, ולכן אין דרך למצוא מפתח חשבון' }); return; }
    if (!accountKey) {
      res.status(422).json({
        error: `ללקוח ${order.orderClient || phone} אין מפתח חשבון (customerId) במערכת`,
        hint:  'סנכרן לקוחות מחשבשבת, או הגדר מפתח חשבון בניהול משתמשים',
      });
      return;
    }

    // ── שורה בלי מק"ט (הודעת טקסט, בן 20/10) — לא נשמטת בשקט: עוצרים ──
    const _its = Array.isArray(order.items) ? order.items : Object.values(order.items || {});
    const _missingSku = _its.filter(it => it && it.skuMissing && !it.sku).length;
    if (_missingSku) {
      res.status(422).json({ error: `יש ${_missingSku} שורות בלי מק"ט — בחר מק"ט בתור הסקיצות לפני השליחה`, code: 'missing-sku' });
      return;
    }

    // ── שורות ──
    const prices = pricesSnap.val() || {};
    const documentId = DOCUMENT_TYPES[String(body.documentId)] ? String(body.documentId) : DEFAULT_DOCUMENT_ID;
    const agent = String(body.agent != null && body.agent !== '' ? body.agent : DEFAULT_AGENT).replace(/\D/g, '');

    // כלל 2 בתיעוד: סוכן חייב להיות חיובי ושונה מאפס. אפס נקלט ונפסל בשקט —
    // עדיף להיעצר כאן מאשר לגלות את זה ביומן השגיאות של הקליטה.
    if (!(Number(agent) > 0)) {
      res.status(422).json({
        error: `קוד סוכן חייב להיות מספר חיובי ושונה מאפס. התקבל: "${agent || '(ריק)'}"`,
        hint:  'הקליטה בחשבשבת נכשלת עם "קוד עובד לא קיים" כשהסוכן הוא 0 או חסר',
      });
      return;
    }

    // prices.clients, לא prices.client — הצומת הוא ברבים. הטעות הזו הפכה את
    // מחירון הלקוח ל-undefined, וכל מחיר נפל לגלובלי: 190 במקום 171 ל"המקום
    // לאמבט". היא לא הזיקה כל עוד המחיר לא נשלח בכלל.
    const { lines, preview, skipped, hsLines, unpriced } = buildLines(order, accountKey, ref.reference,
      documentId, agent, prices.global, clientPricesByName(prices), skuMin);

    if (!lines.length) {
      res.status(422).json({ error: 'אין אף פריט לשליחה', skipped });
      return;
    }

    // ── מעטפת + חתימה. סדר המפתחות והמחרוזת היחידה — כמו בשאר הקבצים. ──
    const pluginDataJson = JSON.stringify(lines);
    const signature      = sign(pluginDataJson, SECRET);

    const payload =
      `{"station":${JSON.stringify(STATION)},` +
      `"plugin":"imovein",` +
      `"company":${JSON.stringify(COMPANY)},` +
      `"message":{"netPassportID":${JSON.stringify(NET_ID)},` +
      `"pluginData":${pluginDataJson}},` +
      `"signature":${JSON.stringify(signature)}}`;

    // ── מצב בדיקה: מראים בדיוק מה היה נשלח, בלי לשלוח ──
    if (dryRun) {
      res.status(200).json({
        ok: true, dryRun: true, isTest,
        reference: ref.reference, accountKey,
        documentId, documentName: DOCUMENT_TYPES[documentId] || '?', agent,
        lineCount: lines.length, lines, preview, skipped, unpriced,
        // המעטפת, לאבחון. בלי signature ובלי station — אלה סודות.
        // חייב שם משלו: קודם הוא נקרא preview גם הוא, דרס את מערך התצוגה,
        // ואז .map נפל על אובייקט.
        envelope: { plugin: 'imovein', company: COMPANY, netPassportID: NET_ID, pluginData: lines },
      });
      return;
    }

    // ── הזמנה פיקטיבית: כל השאר זהה, רק הקריאה החוצה לא יוצאת ──
    //
    // עד שהמערכת מאומתת במלואה צריך לפתוח הזמנות אמיתיות ולהריץ אותן דרך כל
    // התהליך, בלי שייווצר מסמך בהנהלת החשבונות — מסמך כזה דורש ביטול ידני
    // בחשבשבת ומזהם את הספרים.
    //
    // הכל עד כאן כבר רץ: מפתח החשבון נמצא, המק"טים נפתרו, השורות נבנו,
    // החתימה חושבה. מכאן והלאה גם הרישום ל-Firebase והתשובה זהים. ההבדל
    // היחיד הוא ש-fetch לא נקרא. כך שמה שנבדק הוא באמת אותו מסלול.
    //
    // הבדיקה על ההזמנה עצמה ולא על פרמטר מהדפדפן, כי פרמטר אפשר לזייף
    // ו-isTest נקבע פעם אחת בפתיחת ההזמנה.
    // ── חסימת סביבה ──
    // isTest הוא פר-הזמנה ובבחירה מפורשת. זו חסימה גלובלית: בסביבה שאינה
    // הייצור שום פנייה לא יוצאת, גם כשקוראים ל-endpoint ישירות. ר' _env.js.
    const env = lgExternal();
    let wgRes, text;
    if (!env.allowed) {
      wgRes = { status: 200, ok: true };
      text  = JSON.stringify({ simulated: true, blocked: true, environment: env.projectId,
                               note: env.reason });
    } else if (isTest) {
      wgRes = { status: 200, ok: true };
      text  = JSON.stringify({ simulated: true, note: 'הזמנה פיקטיבית — לא נשלחה לחשבשבת' });
    } else {
      wgRes = await fetch(ENDPOINT, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body:    payload,
      });
      text = await wgRes.text();
    }

    let parsed = null;
    try { parsed = JSON.parse(text); } catch (_) { /* לא JSON — נשמור גולמי */ }

    // ── רישום הניסיון תמיד, גם בכישלון ──
    //
    // בפעם הראשונה שמרנו רק חותמת בלי התשובה. WizGround החזירו HTTP 200,
    // ההזמנה סומנה כנשלחה — ובחשבשבת לא נוצר שום מסמך. בלי גוף התשובה לא
    // הייתה שום דרך לדעת למה. מכאן והלאה התשובה נשמרת תמיד.
    //
    // שים לב: httpOk הוא "הבקשה התקבלה", לא "המסמך נוצר". אלה שני דברים
    // שונים, וזה בדיוק מה שהכשיל אותנו.
    const attempt = {
      sentAt:     Date.now(),
      sentBy:     auth.phone,
      reference:  ref.reference,
      accountKey: String(accountKey),
      documentId: documentId,
      agent:      agent,
      lineCount:  lines.length,
      httpStatus: wgRes.status,
      httpOk:     wgRes.ok,
      response:   text.slice(0, 4000),
      requestSample: lines[0] || null,   // שורה אחת, לאימות שמות השדות
      skipped:    skipped.length ? skipped : null,
      // שורות שנשלחו ב-0 כי אין מחיר למק"ט (בן, 19/10) — לתיקון בחשבונית
      unpriced:   unpriced.length ? unpriced : null,
      // בלי זה אי אפשר יהיה להבדיל אחר כך בין הזמנה שנפתחה בחשבשבת לבין
      // הזמנת בדיקה שרק נראתה כך. נשמר על ההזמנה, לא רק בתשובה לדפדפן.
      simulated:  isTest || null,
    };
    await db.ref('orders/' + orderId + '/hashavshevet').set(attempt);

    if (!wgRes.ok) {
      console.error('hashavshevet-order: WizGround error', wgRes.status, text.slice(0, 500));
      res.status(502).json({
        error: 'חשבשבת דחו את הבקשה',
        status: wgRes.status,
        // קודי H-Connect: 5 = netPassportID חסר, 10 = אין רישיון למודול,
        // 13 = ולידציה נכשלה. זו הדרך היחידה לאבחן.
        response: parsed || text.slice(0, 4000),
        skipped,
      });
      return;
    }

    // ── מספר השורה חוזר אל הפריט ──
    // רק אחרי שהבקשה התקבלה: מספר על פריט אומר "זו השורה שלו בחשבשבת", ובלי
    // מסמך אין שורה. פריט שדולג מקבל null, כך ששליחה חוזרת (force) לא משאירה
    // עליו מספר של שורה שכבר לא קיימת.
    const numbering = {};
    for (const [key, n] of Object.entries(hsLines)) numbering['items/' + key + '/hsLine'] = n;
    if (Object.keys(numbering).length) await db.ref('orders/' + orderId).update(numbering);

    // ── מחירון (שיפור 5, חדר הסוכנים 11/11): המחיר שנשלח מול המחירון של הלקוח ──
    // קריאה בלבד; פער → שורה בחדר למחירון. לא מפיל ולא מעכב את התשובה בכשל.
    try {
      await require('./_agent-price-check').lgPriceCheckRun(db, { orderId, order, accountKey, preview, prices, now: Date.now() });
    } catch (e) { console.warn('hashavshevet-order: price check', e && e.name); }

    // ── מתי להטריד את מי שעובד על המסך ──
    //
    // המסך מראה הודעה רגילה כשהכל תקין ואזהרה כשלא, ולכן ההחלטה הזו חייבת
    // להתקבל כאן — לא בדפדפן, ולא על ידי מי שמזין הזמנות.
    //
    // HTTP 200 אינו "נוצר מסמך" — חשבשבת כבר החזירו 200 בלי שנוצר כלום.
    // מה שכן מבדיל הוא גוף התשובה. השליחה האמיתית הראשונה (הזמנה 1058)
    // החזירה:
    //
    //   {"apiRes":{"status":"ok"},"actionType":"imovein","messType":"apiReplay"}
    //
    // ולכן הבדיקה היא חיובית ולא שלילית: מחפשים את הסימן שידוע שמשמעותו
    // תקין, וכל דבר אחר מעורר אזהרה. הכיוון הזה חשוב — תשובה בצורה שלא
    // ראינו מעולם תעצור אותך במקום לחלוף כהצלחה. אזהרת שווא עולה לחיצה,
    // מסמך חסר עולה הרבה יותר.
    const apiStatus = parsed && parsed.apiRes && parsed.apiRes.status;
    const warn = isTest ? null
      : !text || !text.trim() ? 'חשבשבת החזירו תשובה ריקה — ייתכן שלא נוצר מסמך'
      : parsed === null       ? 'התשובה מחשבשבת אינה בפורמט צפוי'
      : String(apiStatus||'').toLowerCase() === 'ok' ? null
      : apiStatus             ? 'חשבשבת החזירו סטטוס "' + apiStatus + '" ולא "ok"'
      : 'התשובה מחשבשבת לא כללה סטטוס — לא ידוע אם נוצר מסמך';

    res.status(200).json({
      ok: true, dryRun: false,
      simulated: isTest,
      reference: ref.reference, accountKey,
      lineCount: lines.length, skipped, unpriced,
      warn,
      response: parsed || text.slice(0, 4000),
    });

  } catch (e) {
    console.error('hashavshevet-order: unexpected error', e);
    res.status(500).json({ error: 'internal error' });
  }
};

module.exports.pickAccountKey = pickAccountKey;
module.exports.manualAccountError = manualAccountError;
module.exports.buildLines = buildLines;
module.exports.lgPriceTestOrder = lgPriceTestOrder;
module.exports.clientPricesByName = clientPricesByName;
module.exports.lgPriceClientName = lgPriceClientName;
