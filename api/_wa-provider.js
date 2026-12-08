// ═══════════════════════════════════════════════════════════════════
//  api/_wa-provider.js — מי שולח את ה-WhatsApp, ובאיזה קצב.
//
//  עוזר משותף, לא route (קידומת _ מונעת מ-Vercel להפוך אותו לנתיב).
//
//  ─── למה זה קיים ───────────────────────────────────────────────────
//
//  הלוגיקה העסקית יודעת **עובדות**: למי, על מה, ובאיזה הקשר. היא לא
//  יודעת מה זו תבנית מאושרת, מה זה chatId, ואיפה יושב הטוקן. ברגע שהיא
//  יודעת את זה, החלפת ספק הופכת לשינוי בכל מקום שמזכיר WhatsApp.
//
//  לכן הספק מקבל { to, kind, clientName, orderNums } ומרנדר בעצמו:
//  Meta הופכת את זה לפרמטרים של תבנית, GREEN API למשפט.
//
//  ─── ולמה גם הקצב יושב כאן ─────────────────────────────────────────
//
//  ⚠️ זה לא פרט טכני אלא ההבדל המרכזי בין שני הספקים.
//
//  Meta Cloud API הוא הערוץ הרשמי. 250ms בין הודעות בסדר גמור שם, ואין
//  סיכון שהמספר ייחסם.
//
//  GREEN API מריצה **מספר WhatsApp אמיתי של העסק**. התקרה הטכנית שלהם
//  היא 50 בקשות לשנייה, אבל היא אינה האילוץ — היא רחוקה פי אלף מהרלוונטי.
//  האילוץ הוא WhatsApp עצמה: GREEN API מגדירים ש**פחות מ-500ms בין צ'אטים
//  שונים נחשב "דיוור אוטומטי"**, וממליצים על 10-15 שניות בדיוור. 40 הודעות
//  ב-10 שניות ל-40 נמענים שונים הן בדיוק החתימה שבגללה מספרים נחסמים.
//
//  ולכן הקצב הוא **מאפיין של הספק** ולא קבוע בקובץ: Meta מקבלת את ערכי
//  היום בדיוק, GREEN API מקבלת 10 שניות וניתן לכוון אותן ממשתנה סביבה
//  בלי פריסה מחדש.
//
//  jitter הוא לא קוסמטיקה: מרווח קבוע מושלם הוא בעצמו חתימת בוט.
//
//  ─── בחירת הספק ────────────────────────────────────────────────────
//
//  WA_PROVIDER. **ברירת המחדל היא meta**, והפרודקשן אינו מגדיר אותו —
//  ולכן התנהגות הייצור אינה משתנה עד שמישהו מחליט אחרת במפורש.
//
//  משתני סביבה — GREEN API, בפרויקט ה-Vercel של TEST בלבד:
//    GREENAPI_ID_INSTANCE    מזהה המופע
//    GREENAPI_TOKEN          ⚠️ סוד. לא ללוג, לא לתשובה, לא למאגר
//    GREENAPI_TEST_ENABLED   חייב להיות בדיוק "1"
//    GREENAPI_TEST_TO        ⚠️ בפורמט מקומי (05XXXXXXXX) — ר' gate() למטה
//    GREENAPI_GAP_MS         ברירת מחדל 10000
//    GREENAPI_MAX_PER_RUN    ברירת מחדל 10
// ═══════════════════════════════════════════════════════════════════

const { lgExternal, lgGreenApiGate, lgGreenApiEnvReady } = require('./_env');
const { toWaNumber } = require('./_wa-recipient');

//  ⚠️ המלכודת כאן אמיתית ועלתה בבדיקה: Number('') הוא 0, ו-0 הוא מספר
//  תקין. הגרסה הראשונה בדקה n >= 0, ולכן משתנה סביבה ריק או חסר החזיר
//  **קצב אפס** — כלומר שליחה בלי שום האטה, בדיוק המצב שבגללו מספר WhatsApp
//  נחסם. ריק נחשב חסר, ורק ערך חיובי ממש נחשב הגדרה.
const num = (v, dflt) => {
  const s = String(v == null ? '' : v).trim();
  if (!s) return dflt;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : dflt;
};

// ── הטקסט. במקום אחד, כדי שנוסח סופי יהיה שינוי של שורה ───────────────
//
//  ⚠️ הנוסח עדיין לא סופי — בן ביקש במפורש לא לקבוע אותו עכשיו.
//
//  ושימו לב לכלל של GREEN API: "אל תשלח את אותה הודעה לאנשים שונים."
//  מכיוון שהספק מקבל עובדות ולא טקסט מוכן, כל הודעה ממילא נושאת שם לקוח
//  ומספרי הזמנה אחרים. זה יצא לטובה ולא בכוונה.
const BUSINESS = 'לוז זגגות ומראות האחים בע"מ';

//  chatId של GREEN API. קבוצה (נמען של "הסקיצות טופלו" מקבוצה מקושרת —
//  resolveRecipient) עוברת כמו שהיא, אבל רק בצורה התקנית; כל דבר אחר
//  שנגמר ב-@g.us נדחה. טלפון → 972…@c.us, כמו תמיד.
const _GROUP_ID = /^\d+(-\d+)?@g\.us$/;
function lgWaChatId(to) {
  const t = String(to || '');
  if (t.includes('@')) return _GROUP_ID.test(t) ? t : '';
  const n = toWaNumber(t);
  return n ? n + '@c.us' : '';
}

//  הנוסח (בן, 19/10/2026): "מבחינת הלקוח מספרי ההזמנה של המערכת לא מעניינים".
//  ההודעה אומרת **כמה סקיצות**, ומתחת — שמות הסקיצות שנרשמו בתור, רק אלה
//  שנרשמו. שורת "לפרטים נוספים ניתן להיכנס למשתמש שלך" הוסרה ב-19/10 (לחלק מהלקוחות
//  אין משתמש) — ובן החזיר אותה ב-16/11 כקישור ישיר לטאב "מוכן" בהודעת "מוכן" בלבד.
//  orderNums עדיין מגיע, כי הוא הספירה, והתבנית של Meta (params) נשענת עליו.
function renderText({ kind, clientName, orderNums, sketchNames, docNumber, deliveryTomorrow, variant, missingSketchNums, extraLines }) {
  const who  = String(clientName || 'לקוח');
  const n    = (orderNums || []).filter(Boolean).length;
  const one  = n === 1;
  const count = one ? 'סקיצה אחת' : n + ' סקיצות';

  //  ⚠️ סקיצה בלי שם נספרת אבל לא נרשמת — בלי נקודה ריקה ובלי מקף תלוי.
  //  ⚠️ רשימה ולא שרשור בפסיקים: שלושה שמות בשורה אחת הם משפט שאי אפשר לקרוא בטלפון.
  const all   = (sketchNames || []).slice(0, n).map(s => String(s || '').trim()).filter(Boolean);
  //  הזמנת רכש: כמה עמודים באותו PDF = אותו מספר הזמנה — נרשם פעם אחת
  const po    = kind === 'sketches-handled' && variant === 'po' && all.length > 0;
  const names = po ? [...new Set(all)] : all;
  const list  = names.length ? '\n' + names.map(s => '• ' + s).join('\n') : '';
  const wrap  = (body, tail) => `שלום ${who},\n\n${body}${list}${tail ? '\n\n' + tail : ''}\n\n${BUSINESS}`;

  //  "הסקיצות טופלו" (אפיון §16). ⚠️ חייב להיות לפני ברירת המחדל למטה —
  //  אחרת סוג לא מוכר נופל ל"מוכן לאיסוף".
  //  הזמנת רכש של אביבי (בן, 4/11) — "ההזמנה", לא "סקיצה". ר' _email-auto-handled.js
  if (po) {
    return wrap(names.length === 1 ? 'ההזמנה שלכם התקבלה ואושרה, אנחנו מטפלים בה.'
                                   : 'ההזמנות שלכם התקבלו ואושרו, אנחנו מטפלים בהן.');
  }
  //  מרכזן — אישור קליטה (בן, 10/11): המספר בלבד, בלי רשימת שמות (הסקיצות עוד לא נקראו).
  //  ר' api/_intake-ack.js
  if (kind === 'sketches-received') {
    return `שלום ${who},

${one ? 'סקיצה אחת נקלטה.' : n + ' סקיצות נקלטו.'}

${BUSINESS}`;
  }
  if (kind === 'sketches-handled') {
    return wrap(one ? 'סקיצה אחת אושרה, מתחילים לעבוד עליה.'
                    : count + ' אושרו, מתחילים לעבוד עליהן.');
  }
  //  שבר בחיסום (בן, 10/11): השורות מוכנות מ-api/_broken.js
  const extra = (extraLines || []).map(s => String(s || '').trim()).filter(Boolean);
  //  בן, 27/11: כל הודעה על סחורה מוכנה / שיצאה — אם יש שבר, הוא נאמר
  const brokenTail = extra.length ? 'שימו לב:\n' + extra.join('\n') + '\n' + (extra.length === 1 ? 'הפריט יגיע בהמשך.' : 'הפריטים יגיעו בהמשך.') : '';
  if (kind === 'dispatched') return wrap('ההובלה יצאה אליך עם ' + count + '.', brokenTail);
  //  משלוח לשרטט (בן, 10/11) — מייל פנימי, השורות מוכנות ב-_drafter-batch.js
  if (kind === 'drafter-batch') return extra.join('\n');
  //  התראת תקלה לבן (_agent-ben.js) — מייל פנימי, הטקסט קבוע של המערכת
  if (kind === 'agent-alarm') return extra.join('\n');
  //  הודעה כללית ללקוח פורטל (בן, 24/11) — השורות כמו שהן, כולל שורות ריקות בין פסקאות
  //  Mirala (בן, 8/12): הנוסח כולו מוכן ב-_mirala-msg.js
  if (kind === 'mirala') return (extraLines || []).map(s => String(s == null ? '' : s)).join('\n').trim();
  if (kind === 'notice') return (extraLines || []).map(s => String(s == null ? '' : s)).join('\n').trim();
  //  סקיצות בלי חשבונית (בן, 27/11): הרשימה — שם הסקיצה, או מספר ההזמנה כשאין שם.
  //  לקוח הובלות → "בהובלה הבאה"; שבר בחיסום → "שימו לב" (extraLines מ-_broken.js);
  //  ותמיד שהחשבונית עוד לא יצאה ותישלח בקרוב.
  if (kind === 'sketches-only') {
    const items = (orderNums || []).map((x, i) => String((sketchNames || [])[i] || '').trim() || String(x || '')).filter(Boolean);
    const single = items.length === 1;
    const head = deliveryTomorrow
      ? (single ? 'ההזמנה שאמורה להגיע אליך בהובלה הבאה:' : 'ההזמנות שאמורות להגיע אליך בהובלה הבאה:')
      : (single ? 'הסקיצה של ההזמנה שסופקה לך:' : 'הסקיצות של ההזמנות שסופקו לך:');
    const broken = extra.length ? '\n\nשימו לב:\n' + extra.join('\n') : '';
    return `שלום ${who},\n\n${head}\n` + items.map((s, i) => (i + 1) + '. ' + s).join('\n') + broken +
           `\n\nהחשבונית עוד לא יצאה, והיא תישלח בקרוב.\n\n${BUSINESS}`;
  }
  if (kind === 'broken-returned') {
    const doc = docNumber ? ' (חשבונית ' + String(docNumber) + ')' : '';
    return `שלום ${who},\n\n${extra.join('\n')}\nהחשבונית כבר יצאה על כל ההזמנה${doc}.\n\n${BUSINESS}`;
  }
  //  חשבונית (DB-00004, בן 29/10): קובץ החשבונית והסקיצות מצורפים להודעה.
  if (kind === 'invoice') {
    //  בן, 10/11: לקוח הובלות — זו ההודעה היחידה שלו, ובה "ההובלה תצא אליך בקרוב"
    //  בן, 4/11: סקיצה חסרה לא עוצרת את החשבונית — יוצאות הסקיצות שיש, ונאמר על מה אין
    const miss = (missingSketchNums || []).filter(Boolean).map(String);
    const sk = !miss.length ? ', והסקיצות שלהן.'
      : miss.length >= n ? '.'
      : ', והסקיצות שלהן (בלי סקיצה ל' + miss.join(', ') + ').';
    const tails = [];
    if (extra.length) tails.push('שימו לב:\n' + extra.join('\n') + '\nהחשבונית יוצאת על כל ההזמנה, והפריט יגיע בהמשך.');
    if (deliveryTomorrow) tails.push('ההובלה תצא אליך בקרוב.');
    return wrap('מצורפת חשבונית מס ' + String(docNumber || '') + ' עבור ' + count + sk, tails.join('\n\n'));
  }
  const readyBroken = extra.length ? 'שימו לב:\n' + extra.join('\n') + '\n' + (extra.length === 1 ? 'הפריט יהיה מוכן בהמשך, ונעדכן.' : 'הפריטים יהיו מוכנים בהמשך, ונעדכן.') + '\n\n' : '';
  return wrap(count + (one ? ' מוכנה לאיסוף.' : ' מוכנות לאיסוף.'), readyBroken + 'לפרטים נוספים בפורטל:\n' + lgPortalReadyUrl());
}

//  בן, 16/11: בכל הודעת "מוכן" — קישור לפורטל הלקוח, ישר לטאב "מוכן" (portal.html?tab=ready).
//  הכתובת לפי האתר שהקוד רץ בו: Vercel נותן לכל פרויקט את הכתובת הקבועה שלו, כך שאתר
//  הבדיקה שולח לפורטל של הבדיקה. LG_PORTAL_HOST גובר (אם יחליפו דומיין).
function lgPortalReadyUrl() {
  const host = String(process.env.LG_PORTAL_HOST || process.env.VERCEL_PROJECT_PRODUCTION_URL || 'luzglass.vercel.app')
    .replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return 'https://' + host + '/portal.html?tab=ready';
}

//  ─── סיווג כשל ──────────────────────────────────────────────────────
//
//  ⚠️ GREEN API מחזירה **400 גם על ניתוק וגם על בקשה שגויה**. הקוד לבדו
//  אינו מבדיל, ולכן הטקסט בגוף הוא המבדיל היחיד.
//
//  ⚠️⚠️ וחשוב מזה: כשהמכשיר מנותק, GREEN API לרוב **אינה מחזירה שגיאה
//  בכלל** — היא מכניסה את ההודעה לתור שלה ל-24 שעות ומוסרת אותה אחרי
//  החיבור מחדש. כלומר סיווג-לפי-שגיאה הוא **רשת ביטחון, לא מנגנון**:
//  אפשר שלא נראה שום כשל ועדיין נרשום "נשלח" על הודעה שלא נמסרה.
//  המנגנון האמיתי הוא getState() לפני השליחה — ר' שם.
//  (ההמלצה הרשמית שלהם: "stop requesting sending methods to the API".)
const FAIL = {
  DISCONNECTED: 'disconnected',  // המכשיר אינו מקושר — ממתינים לחיבור
  QUOTA:        'quota',         // 466 — המכסה נוצלה
  RATE:         'rate',          // 429 — יותר מדי בקשות
  RECIPIENT:    'recipient',     // מספר שאינו תקין או אינו ב-WhatsApp
  NETWORK:      'network',       // לא הגענו אליהם בכלל
  OTHER:        'other',
};

//  מקבל קוד HTTP והודעה שכבר עברה redact. לעולם לא רואה טוקן.
function classifyFailure(httpStatus, message) {
  const m = String(message || '').toLowerCase();
  if (httpStatus === 466) return FAIL.QUOTA;
  if (httpStatus === 429) return FAIL.RATE;
  // ⚠️ הניסוחים שלהם: "instance is starting or not authorized",
  // "instance account not authorized". שניהם 400.
  if (/not authorized|notauthorized|scan the qr|qr code/.test(m)) return FAIL.DISCONNECTED;
  if (/chatid|not exist|wa number|recipient|phone/.test(m))       return FAIL.RECIPIENT;
  if (httpStatus === 0) return FAIL.NETWORK;
  return FAIL.OTHER;
}

/* ═══ Meta Cloud API — מסלול הייצור. לא משתנה ═══════════════════════ */

function metaProvider() {
  const PHONE_ID = process.env.WA_PHONE_NUMBER_ID;
  const TOKEN    = process.env.WA_ACCESS_TOKEN;
  const TEMPLATE = process.env.WA_TEMPLATE_NAME;
  const LANG     = process.env.WA_TEMPLATE_LANG || 'he';
  const GRAPH    = process.env.WA_GRAPH_VERSION || 'v21.0';

  return {
    name:       'meta',
    configured: !!(PHONE_ID && TOKEN && TEMPLATE),
    // ⚠️ לא דרך תור. זו התנהגות הייצור של היום, ושינוי שלה היה משנה את
    // הייצור — בדיוק מה שנאסר. התור נדרש בגלל הקצב של GREEN API, לא כאן.
    queued:     false,
    //  ⚠️ Meta היא הערוץ הרשמי ואין בה סיכון חסימה של המספר. הקצב נשאר
    //  sleep בתוך הבקשה, בדיוק כפי שהיה — בלי צומת חדש ובלי טרנזקציה.
    globalSlot: false,
    gapMs:      250,
    maxPerRun:  60,
    template:   TEMPLATE,
    nextGap() { return 250; },

    // אותה חסימה גלובלית שהייתה כאן תמיד — ר' _env.js.
    // ⚠️ ctx מתעלם: אצל Meta ההחלטה אינה תלויה בנמען, והיא לא השתנתה.
    gate(_ctx) { const e = lgExternal(); return { allowed: e.allowed, reason: e.reason }; },
    ready()    { const e = lgExternal(); return { allowed: e.allowed, reason: e.reason }; },
    //  ⚠️ ל-Meta אין מכשיר מקושר שיכול להתנתק — הערוץ רשמי ועובד מול
    //  שרת. הוא מדווח "מחובר" תמיד, כדי שה-drain לא יחסום אותו בטעות.
    checksState: false,
    async getState() { return { ok: true, state: 'authorized', reason: '' }; },

    // התבנית מקבלת שני משתנים: שם הלקוח ומספר ההזמנה. עבור kind='ready'
    // עם הזמנה אחת זו **אותה מחרוזת בדיוק** שנשלחה עד היום.
    params({ clientName, orderNums }) {
      return [String(clientName || 'לקוח'), (orderNums || []).filter(Boolean).join(', ')];
    },

    async send({ to, kind, clientName, orderNums }) {
      const params  = this.params({ clientName, orderNums });
      const payload = {
        messaging_product: 'whatsapp',
        to:   toWaNumber(to),
        type: 'template',
        template: {
          name: TEMPLATE || '(לא מוגדר)',
          language: { code: LANG },
          components: [{ type: 'body', parameters: params.map(t => ({ type: 'text', text: t })) }],
        },
      };

      let httpStatus = 0, text = '', parsed = null;
      try {
        const r = await fetch(`https://graph.facebook.com/${GRAPH}/${PHONE_ID}/messages`, {
          method:  'POST',
          headers: { 'Authorization': 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
          body:    JSON.stringify(payload),
        });
        httpStatus = r.status;
        text = await r.text();
        try { parsed = JSON.parse(text); } catch (_) { /* לא JSON — נשמר גולמי */ }
      } catch (e) {
        text = String(e && e.message || e);
      }

      // ⚠️ 200 אינו "הלקוח קיבל" — הוא "Meta קיבלה ממני". מסירה אמיתית
      // מגיעה ב-webhook נפרד.
      const ok = httpStatus >= 200 && httpStatus < 300;
      const reason = ok ? null : (parsed && parsed.error && parsed.error.message) || String(text).slice(0, 300);
      return {
        ok, httpStatus, params,
        failureKind: ok ? null : classifyFailure(httpStatus, reason),
        messageId: (parsed && parsed.messages && parsed.messages[0] && parsed.messages[0].id) || null,
        detail:    String(text).slice(0, 2000),
        reason,
      };
    },
  };
}

/* ═══ GREEN API — TEST ═══════════════════════════════════════════════ */

function greenProvider() {
  const idInstance = String(process.env.GREENAPI_ID_INSTANCE || '').trim();
  const token      = String(process.env.GREENAPI_TOKEN || '').trim();
  const gapMs      = num(process.env.GREENAPI_GAP_MS,     10000);
  const maxPerRun  = num(process.env.GREENAPI_MAX_PER_RUN,    10);
  //  שרת המדיה (העלאת קבצים) הוא לפי המופע: 4 הספרות הראשונות שלו (מסוף GREEN API,
  //  30/10: mediaUrl = https://7107.api.greenapi.com). השרת הכללי media.green-api.com
  //  לא מטפל במופע הזה — הבקשה נתקעה עד הזמן הקצוב (L1143).
  const mediaUrl   = String(process.env.GREENAPI_MEDIA_URL ||
                            (/^\d{4}/.test(idInstance) ? 'https://' + idInstance.slice(0, 4) + '.api.greenapi.com'
                                                       : 'https://media.green-api.com')).trim().replace(/\/+$/, '');

  return {
    name:       'green',
    configured: !!(idInstance && token),
    // ⚠️ חייב תור. 40 הודעות × 10 שניות = מעל 6 דקות, ואי אפשר להחזיק
    // request HTTP פתוח כל כך. הפעולה העסקית נסגרת מיד, ההודעות יוצאות
    // בהדרגה מ-waOutbox.
    queued:     true,
    //  ⚠️ הקצב נאכף גלובלית דרך waMeta/sendSlot. sleep מקומי לא מספיק:
    //  WhatsApp סופרת את הקצב של המספר, לא של התהליך ששלח.
    globalSlot: true,
    gapMs,
    maxPerRun,
    template:   null,

    // מרווח קבוע מושלם הוא חתימת בוט. ±30%, ולעולם לא מתחת לרצפה שהם
    // עצמם מגדירים (500ms).
    nextGap() {
      const jittered = Math.round(gapMs * (0.7 + Math.random() * 0.6));
      return Math.max(500, jittered);
    },

    //  ⚠️ מקבל את מה ש-resolvePhone החזיר: accountKey וטלפון **בפורמט
    //  המקומי**, לפני ההמרה ל-972. GREENAPI_ONLY_TO מוגדר בפורמט מקומי,
    //  והעברת 972... לכאן הייתה מכשילה כל שליחה ב-TEST.
    //
    //  ⚠️ ההרשאה נשענת על accountKey ולא על הטלפון: טלפון אפשר להחליף
    //  בהזמנה, מפתח כרטיס לא.
    gate(ctx) {
      const g = lgGreenApiGate(ctx || {});
      return { allowed: g.allowed, reason: g.reason };
    },
    //  נעילות הסביבה בלבד, בלי נמען — כדי שתשובת ה-API תוכל לומר "הסביבה
    //  מוכנה" מבלי להמציא לקוח. אותן נעילות, לא עותק שלהן.
    ready() {
      const e = lgGreenApiEnvReady();
      return { allowed: e.allowed, reason: e.reason };
    },

    //  ⚠️ **זה המנגנון, לא הגיבוי.**
    //
    //  כשהמכשיר מנותק GREEN API לרוב אינה מחזירה שגיאה — היא מכניסה את
    //  ההודעה לתור שלה ל-24 שעות. אם נשלח בכל זאת, נקבל idMessage ונרשום
    //  "נשלח" על הודעה שהלקוח לא קיבל, ואולי לא יקבל לעולם. לכן שואלים
    //  **לפני** ששולחים. זו גם ההמלצה הרשמית שלהם.
    //
    //  המצבים: authorized · notAuthorized · blocked · starting · sleepMode
    //  · suspended. רק authorized מתיר שליחה — כל השאר אומר להמתין.
    //
    //  ⚠️ לא מחזיר טוקן ולא מזהה מופע, כמו כל דבר אחר שיוצא מכאן.
    checksState: true,
    async getState() {
      const redact = s => String(s == null ? '' : s).split(token).join('***');
      const url = 'https://api.green-api.com/waInstance' + idInstance +
                  '/getStateInstance/' + token;
      try {
        //  ⚠️ תקרה: בדיקת המצב היא חלק מהדדליין של השליחה (תיקון סופי 1)
        const r = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(10000) });
        const raw = await r.text();
        let parsed = null;
        try { parsed = JSON.parse(raw); } catch (_) { /* לא JSON */ }
        if (r.status < 200 || r.status >= 300) {
          return { ok: false, state: 'unknown',
                   reason: redact((parsed && (parsed.message || parsed.error)) || ('HTTP ' + r.status)).slice(0, 200) };
        }
        const state = String((parsed && parsed.stateInstance) || '').trim() || 'unknown';
        return { ok: true, state, reason: '' };
      } catch (e) {
        // ⚠️ e.message של fetch עלול להכיל את ה-URL, ובו הטוקן
        return { ok: false, state: 'unknown', reason: 'שגיאת רשת (' + (e && e.name) + ')' };
      }
    },

    params(facts) { return [renderText(facts || {})]; },

    //  הודעה עם קבצים (חשבונית + סקיצות, DB-00004). הטקסט יוצא ככיתוב של
    //  הקובץ הראשון; כל קובץ הוא sendFileByUpload נפרד לאותו צ'אט.
    //  files: [{ name, mime, buf }]. ⚠️ כשל באמצע = ok:false — ניסיון חוזר
    //  ישלח שוב את כל הקבצים (עדיף כפול על חסר).
    async sendFiles(facts) {
      const { to, files } = facts || {};
      //  caption — כיתוב חופשי (תור הסוכנים); בלעדיו הנוסח הקבוע של renderText, כמו תמיד
      const text   = typeof (facts && facts.caption) === 'string' ? facts.caption : renderText(facts || {});
      const chatId = lgWaChatId(to);
      if (!chatId) return { ok: false, reason: 'נמען לא תקין', failureKind: FAIL.RECIPIENT };
      if (!Array.isArray(files) || !files.length) return { ok: false, reason: 'אין קבצים', failureKind: FAIL.OTHER };
      const redact = s => String(s == null ? '' : s).split(token).join('***');
      const url = mediaUrl + '/waInstance' + idInstance + '/sendFileByUpload/' + token;
      const ids = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const form = new FormData();
        form.append('chatId', chatId);
        form.append('fileName', f.name);
        if (i === 0 && text) form.append('caption', text);
        form.append('file', new Blob([f.buf], { type: f.mime }), f.name);
        let httpStatus = 0, parsed = null;
        try {
          //  ⚠️ תקרה לכל קובץ: הבקשה כולה (העלאת החשבונית) חייבת להיגמר לפני 60 השניות של Vercel
          const r = await fetch(url, { method: 'POST', body: form, signal: AbortSignal.timeout(15000) });
          httpStatus = r.status;
          try { parsed = JSON.parse(await r.text()); } catch (_) { /* לא JSON */ }
        } catch (e) {
          const code = e && e.cause && e.cause.code ? ' ' + e.cause.code : '';
          return { ok: false, httpStatus: 0, messageId: ids[0] || null, params: [text], failureKind: FAIL.NETWORK,
                   detail: 'network', reason: 'שגיאת רשת מול GREEN API (' + (e && e.name) + code + ') בקובץ ' + (i + 1) };
        }
        const ok = httpStatus >= 200 && httpStatus < 300 && !!(parsed && parsed.idMessage);
        if (!ok) {
          const why = redact((parsed && (parsed.message || parsed.error)) || 'HTTP ' + httpStatus).slice(0, 300);
          return { ok: false, httpStatus, messageId: ids[0] || null, params: [text],
                   failureKind: classifyFailure(httpStatus, why), detail: why,
                   reason: why + ' (קובץ ' + (i + 1) + ' מתוך ' + files.length + ')' };
        }
        ids.push(parsed.idMessage);
        //  כמה קבצים לאותו צ'אט — מרווח קצר, לא חלון של 10 שניות (זה צ'אט אחד)
        if (i < files.length - 1) await new Promise(r => setTimeout(r, 1200));
      }
      return { ok: true, httpStatus: 200, messageId: ids[0], params: [text], failureKind: null,
               detail: 'sent ' + ids.length + ' files', reason: null };
    },

    //  ─── תור הסוכנים (waMeta/agentOutbox) ─────────────────────────────
    //
    //  טקסט חופשי והעברת הודעה. אותו בסיס, אותו redact, אותו סיווג כשלים
    //  כמו send — רק בלי renderText: הסוכן כבר כתב את המשפט.
    //  ⚠️ השער (gate) והחלון לא כאן — הקורא עובר בהם לפני כל קריאה, כמו ב-send.
    async _postJson(method, body, idOf) {
      const redact = s => String(s == null ? '' : s).split(token).join('***');
      const url = 'https://api.green-api.com/waInstance' + idInstance + '/' + method + '/' + token;
      let httpStatus = 0, parsed = null;
      try {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
                                     body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
        httpStatus = r.status;
        try { parsed = JSON.parse(await r.text()); } catch (_) { /* לא JSON */ }
      } catch (e) {
        // ⚠️ e.message של fetch עלול להכיל את ה-URL, ועם זה את הטוקן
        return { ok: false, httpStatus: 0, messageId: null, failureKind: FAIL.NETWORK,
                 detail: 'network', reason: 'שגיאת רשת מול GREEN API (' + (e && e.name) + ')' };
      }
      const id = parsed ? idOf(parsed) : null;
      const ok = httpStatus >= 200 && httpStatus < 300 && !!id;
      const why = redact((parsed && (parsed.message || parsed.error)) || 'HTTP ' + httpStatus).slice(0, 300);
      return { ok, httpStatus, messageId: id || null,
               failureKind: ok ? null : classifyFailure(httpStatus, why),
               detail: ok ? 'sent' : why, reason: ok ? null : why };
    },

    //  { to, text } — to: טלפון מקומי או קבוצה (…@g.us)
    async sendText(facts) {
      const { to, text } = facts || {};
      const chatId = lgWaChatId(to);
      if (!chatId) return { ok: false, reason: 'נמען לא תקין', failureKind: FAIL.RECIPIENT };
      if (!String(text || '').trim()) return { ok: false, reason: 'אין טקסט', failureKind: FAIL.OTHER };
      return this._postJson('sendMessage', { chatId, message: String(text) }, p => p.idMessage);
    },

    //  { to, fromChat, idMessages } — העברת הודעות קיימות (סקיצה של לקוח לשאול).
    //  GREEN API forwardMessages מחזירה { messages: [id…] }.
    async forward(facts) {
      const { to, fromChat, idMessages } = facts || {};
      const chatId = lgWaChatId(to);
      const from   = String(fromChat || '');
      if (!chatId) return { ok: false, reason: 'נמען לא תקין', failureKind: FAIL.RECIPIENT };
      if (!/@(c|g)\.us$/.test(from) || !Array.isArray(idMessages) || !idMessages.length)
        return { ok: false, reason: 'אין הודעה להעביר', failureKind: FAIL.OTHER };
      return this._postJson('forwardMessages', { chatId, chatIdFrom: from, messages: idMessages.map(String) },
                            p => (Array.isArray(p.messages) && p.messages[0]) || null);
    },

    async send(facts) {
      const { to }  = facts || {};
      const text    = renderText(facts || {});
      const chatId = lgWaChatId(to);
      if (!chatId) return { ok: false, reason: 'נמען לא תקין', failureKind: FAIL.RECIPIENT };

      // ⚠️ נלמד בדרך הקשה, 2026-10-01: GREEN API מחזירה את ה-URL המלא
      // בתוך גוף השגיאה (שדה path), ובו הטוקן. ההנחה שהגוף נקי הייתה
      // שגויה והטוקן דלף. מכאן: כל מחרוזת שיוצאת מכאן עוברת redact.
      const redact = s => String(s == null ? '' : s).split(token).join('***');

      // ⚠️ הטוקן יושב בתוך ה-URL — זו הדרך ש-GREEN API עובדת. ולכן ה-URL
      // עצמו הוא סוד: לא ללוג, לא לתשובה, לא להודעת שגיאה.
      const url = 'https://api.green-api.com/waInstance' + idInstance + '/sendMessage/' + token;

      let httpStatus = 0, parsed = null, raw = '';
      try {
        const r = await fetch(url, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ chatId, message: text }),
        });
        httpStatus = r.status;
        raw = await r.text();
        try { parsed = JSON.parse(raw); } catch (_) { /* לא JSON */ }
      } catch (e) {
        // ⚠️ e.message של fetch עלול להכיל את ה-URL, ועם זה את הטוקן.
        return { ok: false, httpStatus: 0, messageId: null, params: [text],
                 failureKind: FAIL.NETWORK,
                 detail: 'network', reason: 'שגיאת רשת מול GREEN API (' + (e && e.name) + ')' };
      }

      const ok = httpStatus >= 200 && httpStatus < 300 && !!(parsed && parsed.idMessage);
      const why = redact((parsed && (parsed.message || parsed.error)) || '').slice(0, 300);
      return {
        ok, httpStatus,
        failureKind: ok ? null : classifyFailure(httpStatus, why),
        params:    [text],
        messageId: (parsed && parsed.idMessage) || null,
        // ⚠️ לא הגוף הגולמי — הוא מכיל path ובו הטוקן. רק מה שמסביר כישלון.
        detail:    ok ? 'sent' : redact((parsed && (parsed.message || parsed.error)) || '').slice(0, 300),
        reason:    ok ? null  : redact((parsed && (parsed.message || parsed.error)) || 'HTTP ' + httpStatus).slice(0, 300),
      };
    },
  };
}

/* ═══════════════════════════════════════════════════════════════════ */

//  ברירת המחדל היא meta — ולכן סביבה שאינה מגדירה WA_PROVIDER מתנהגת
//  בדיוק כמו היום. ערך לא מוכר נופל ל-meta ולא לשקט.
function lgWaProvider() {
  const want = String(process.env.WA_PROVIDER || '').trim().toLowerCase();
  return want === 'green' ? greenProvider() : metaProvider();
}

module.exports = { lgWaProvider, renderText, classifyFailure, FAIL, lgWaChatId };
