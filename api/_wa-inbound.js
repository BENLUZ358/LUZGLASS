// ═══════════════════════════════════════════════════════════════════
//  api/_wa-inbound.js — סקיצה שהגיעה ב-WhatsApp → התור הקיים.
//
//  עוזר משותף, לא route (קידומת _ מונעת מ-Vercel להפוך אותו לנתיב).
//  אפיון: docs/superpowers/specs/2026-10-04-whatsapp-sketch-intake-design.md
//
//  ─── הזרימה ───────────────────────────────────────────────────────
//
//    webhook  → lgWaInboundParse → lgWaInboundRecord  (create-once) → 200
//    בנפרד    → lgWaInboundProcess: תפיסה → הורדה → זיהוי → כתיבה אטומית
//
//  ה-webhook לא מוריד ולא כותב הזמנות (D6). מה שמחבר בין השניים הוא
//  waInbound/<id> — ולכן גם אם העיבוד מת באמצע, ההודעה לא אובדת.
//
//  ─── שלושה כללים שלא רואים בקוד ────────────────────────────────────
//
//  1. **הכל או כלום.** ההזמנה, התמונה וה-state:'done' נכתבים בעדכון רב-
//     נתיבי אחד. אין מצב שבו יש הזמנה בלי תמונה, או תמונה שנקלטה פעמיים.
//  2. **מספר הזמנה פעם אחת.** refNum נשמר ברשומה לפני הכתיבה, ו-retry
//     משתמש בו שוב — אחרת כל ניסיון היה שורף מספר (אותו לקח כמו
//     lgUploadBatch בפורטל).
//  3. **סקיצת WhatsApp נשמרת ב-sketches/ בלבד** (§14). ברשומת ההזמנה רק
//     hasSketch:true — שכבת הסקיצה בדפדפן יודעת לטעון משם.
// ═══════════════════════════════════════════════════════════════════

const crypto = require('crypto');
const { sniffImage, stripJpegMeta } = require('./_wa-image');
const { waChatToLocal, lgClientFromWaSender, lgClientFromWaGroup } = require('./_wa-recipient');
const { lgWaTextIsOrder, lgWaTextParse, lgWaTextItems, lgWaTextSvg } = require('./_wa-text-order');
const { lgWaFreeTextIsOrder, lgWaFreeTextParse, lgWaFreeTextResolve } = require('./_wa-free-text');
const { lgWaCaptionNotOrder, WA_NOT_ORDER_NOTE } = require('./_wa-caption');
const { lgWaTplMedia } = require('./_wa-tpl-image');
const { lgInboxStillMine, lgInboxRefNum, lgInboxAudit, lgInboxDropNulls } = require('./_inbox-common');

const INBOX = 'waInbound';

// ארוך מ-maxDuration של הפונקציה (60 שניות), כדי שתפיסה חיה לא תיגנב
const CLAIM_TTL_MS = 2 * 60 * 1000;
const MAX_ATTEMPTS = 3;
// GREEN API שומרת את הקובץ 24 שעות. אחרי זה אין מה להוריד.
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

// תקרה קשיחה: מעבר לה הקובץ לא נקרא בכלל. base64 מנפח פי 4/3, ו-RTDB
// מגבילה כתיבה בודדת ל-16MB — 10MB משאירים מרווח.
const WA_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

// החלטת בן (§13.3): מעל הסף הזה התמונה **נשמרת כמו שהיא** ומסומנת לבדיקה
// בפאנל הקליטות. ערך זמני עד שתיבדק דוגמת HD / "כמסמך" אמיתית, ולכן הוא
// קונפיגורציה אחת ולא מספר קסם.
const WA_IMAGE_FLAG_BYTES = () => Number(process.env.WA_IMAGE_FLAG_BYTES) || 800 * 1024;

//  ⚠️ הסיבה הישנה (עד 29/11 PDF נדחה). נשארת כדי ש"נסה שוב" יזהה PDF שנדחה אז.
const PDF_REASON = 'PDF עדיין לא נתמך — לטפל ידנית ב-WhatsApp';
//  PDF (בן, 29/11): עמוד = סקיצה, כמו במייל. תקציב הציור אם הקורא לא נתן דדליין.
const WA_PDF_BUDGET_MS = 40000;
//  שם הקובץ בלי ".pdf" ובלי סימני הכיוון שוואטסאפ מוסיף — זה שם הסקיצה
const _pdfName = s => String(s || '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\.pdf$/i, '').trim().slice(0, 80);

//  RTDB אוסרת . # $ [ ] / במפתח. מזהי GREEN API הם hex, אבל לא סומכים.
const lgWaInboundKey = id => String(id || '').replace(/[.#$[\]/]/g, '_');

//  כיווץ רווחים, עד 80 תווים (§2.7)
const _caption = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 80);

//  מספר ההזמנה של הלקוח בהודעה עסקית (PHR#26134, BTR#26129, MGN#00026)
function lgWaTplImageRef(t) { const m = /([A-Z]{2,4}#[0-9]{3,})/.exec(String(t || '')); return m ? m[1] : ''; }

// ─── סינון ──────────────────────────────────────────────────────────
//  מחזיר { action:'record'|'ignore', reason, entry }.
function lgWaInboundParse(body) {
  const ignore = reason => ({ action: 'ignore', reason, entry: null });
  const b = body || {};
  if (b.typeWebhook !== 'incomingMessageReceived') return ignore('type');
  if (!b.idMessage) return ignore('no id');
  const sd = b.senderData || {};
  const chatId = String(sd.chatId || '');
  // קבוצה (בן, 06/10): הקבוצה היא שמזהה את הלקוח, לא מי שכתב בה. החבר
  // נשמר לתיעוד בלבד — וגם אם הוא lid מוסתר, ההודעה עדיין נקלטת.
  const groupId = /^\d+(-\d+)?@g\.us$/.test(chatId) ? chatId : '';
  const sender = groupId ? waChatToLocal(String(sd.sender || '')) : waChatToLocal(chatId);
  if (!groupId && !sender) return ignore('not a private chat or group');

  const md = b.messageData || {};
  const f  = md.fileMessageData || {};
  const mime = String(f.mimeType || '').toLowerCase();
  let kind = '';
  if (md.typeMessage === 'imageMessage') kind = 'image';
  else if (md.typeMessage === 'documentMessage') {
    if (mime.startsWith('image/')) kind = 'image';                 // נשלחה "כמסמך"
    else if (mime === 'application/pdf' || /\.pdf$/i.test(f.fileName || '')) kind = 'pdf';
  }
  // הזמנת מראות בהודעת טקסט (בן, 20/10 — אגן ברזל): רק בצ'אט פרטי, ורק כשיש בה מספר
  // הזמנה וגם שורת מידה. כל טקסט אחר — כמו היום, לא נקרא. ר' _wa-text-order.js.
  let text = '', textMode = '', tplUrls = null;
  if (!kind) {
    const t = md.typeMessage === 'textMessage' ? (md.textMessageData || {}).textMessage
      : (md.typeMessage === 'extendedTextMessage' || md.typeMessage === 'quotedMessage') ? (md.extendedTextMessageData || {}).text
      //  הודעה עסקית (בן, 1/12): אגן שולחים את הזמנת הבוקר כ-templateMessage — הטקסט ב-contentText
      : md.typeMessage === 'templateMessage' ? (md.templateMessage || md.templateMessageData || {}).contentText
      : '';
    //  בקבוצה (בן, 10/12 — ערן מנאור חזקיה): רק טקסט חופשי, ורק אצל לקוח שהוגדר (נבדק ב-webhook)
    if (groupId) { if (t && lgWaFreeTextIsOrder(t)) { kind = 'text'; textMode = 'free'; text = String(t).slice(0, 4000); } }
    else if (t && lgWaTextIsOrder(t)) { kind = 'text'; text = String(t).slice(0, 4000); }
    //  אגן (בן, 3/12): "הפירוט מצורף בתמונה" — הודעה עסקית עם תמונה שוואטסאפ לא מעביר בהודעה.
    //  נרשמת: בעיבוד מנסים למשוך את התמונה; לא הצליח → כרטיס "חסרה תמונה" בתור.
    else if (t && md.typeMessage === 'templateMessage' && lgWaTplImageRef(t) && /בתמונה|מצורף/.test(t)) {
      kind = 'tplimg'; text = String(t).slice(0, 4000);
      //  בן 6/12: כל קישור שנמצא בתוך ההודעה עצמה — הדרך הראשונה למשוך (ר' _wa-tpl-image.js)
      tplUrls = lgWaTplMedia(md).urls;
    }
    // טקסט חופשי (בן, 26/10) — נרשם רק אם הלקוח הוגדר; זה נבדק ב-webhook, כי כאן אין גישה למסד
    else if (t && lgWaFreeTextIsOrder(t)) { kind = 'text'; textMode = 'free'; text = String(t).slice(0, 4000); }
  }
  if (!kind) return ignore('not a sketch');

  return { action: 'record', reason: '', entry: {
    idMessage:   String(b.idMessage),
    chatId,
    sender,
    typeMessage: String(md.typeMessage),
    kind,
    caption:     kind === 'tplimg' ? lgWaTplImageRef(text) : _caption(f.caption),
    fileName:    String(f.fileName || ''),
    mimeType:    mime,
    downloadUrl: String(f.downloadUrl || ''),
    timestamp:   (Number(b.timestamp) || 0) * 1000,
    ...(kind === 'text' || kind === 'tplimg' ? { text } : {}),
    ...(textMode ? { textMode } : {}),
    ...(tplUrls && tplUrls.length ? { tplUrls } : {}),
    // רק בקבוצה — רשומה פרטית נשארת בדיוק בצורה שהייתה
    ...(groupId ? { groupId, groupName: String(sd.chatName || '').slice(0, 120) } : {}),
  } };
}

// ─── רישום — create-once ────────────────────────────────────────────
//  מחזיר { key, created }. GREEN API שולחת שוב כשלא קיבלה 200, ולכן
//  אותה הודעה יכולה להגיע כמה פעמים. רק הראשונה נרשמת.
async function lgWaInboundRecord(db, entry, now) {
  const key = lgWaInboundKey(entry.idMessage);
  const t = now || Date.now();
  const rec = { ...entry, state: 'received', attempts: 0, createdAt: t, updatedAt: t };
  // PDF נקלט כמו תמונה (בן, 29/11) — עד אז נדחה כאן מיד

  const r = await db.ref(INBOX + '/' + key).transaction(cur => {
    // ⚠️ null-first — ר' lgWaClaim ב-_wa-outbox.js. כאן ההיפך: null הוא
    // בדיוק המקרה שבו כותבים, וכל ערך קיים פירושו "כבר נרשם".
    if (cur === null) return rec;
    return;   // abort — כבר קיים
  });
  return { key, created: !!r.committed };
}

// ─── תפיסה ──────────────────────────────────────────────────────────
//  מחזיר { claimed, entry, reason }. אותו דפוס כמו lgWaClaim.
async function lgWaInboundClaim(db, key, by, now) {
  const t = now || Date.now();
  const token = crypto.randomBytes(8).toString('hex');
  const r = await db.ref(INBOX + '/' + key).transaction(cur => {
    if (cur === null) return null;                                  // null-first
    if (!['received', 'failed', 'processing'].includes(cur.state)) return;   // סופי
    if (cur.state === 'processing' && cur.claimedAt && (t - cur.claimedAt) < CLAIM_TTL_MS) return;
    if ((cur.attempts || 0) >= MAX_ATTEMPTS) {
      return { ...cur, state: 'dead', claimedAt: null, updatedAt: t,
               reason: MAX_ATTEMPTS + ' ניסיונות נכשלו — ' + (cur.lastError || '') };
    }
    if (t - (cur.createdAt || t) > MAX_AGE_MS) {
      return { ...cur, state: 'dead', claimedAt: null, updatedAt: t,
               reason: 'עברו 24 שעות — הקובץ כבר לא זמין להורדה' };
    }
    // claimToken — מזהה **התפיסה הזו**, לא של התהליך. ר' _stillMine.
    return { ...cur, state: 'processing', claimedAt: t, claimedBy: String(by || ''),
             claimToken: token, attempts: (cur.attempts || 0) + 1, updatedAt: t };
  });
  if (!r.committed) { const cur = r.snapshot.val() || {}; return { claimed: false, entry: cur, reason: cur.state || 'לא נתפסה' }; }
  const entry = r.snapshot.val();
  if (!entry) return { claimed: false, entry: {}, reason: 'נעלמה' };
  if (entry.state === 'dead') return { claimed: false, entry, reason: 'dead' };
  return { claimed: true, entry, reason: '' };
}

// ─── הורדה ──────────────────────────────────────────────────────────
class Permanent extends Error {}

//  ⚠️ "התפיסה עדיין שלי?" — ההסבר המלא ב-_inbox-common.js.
const _stillMine = (db, key, token, now, touch) => lgInboxStillMine(db, INBOX, key, token, now, touch);

//  ⚠️ ב-GREEN API הטוקן בתוך ה-URL. כל הודעת שגיאה עוברת כאן לפני שהיא
//  נשמרת, וה-URL עצמו לעולם לא נרשם.
const _redact = s => {
  const tok = process.env.GREENAPI_TOKEN;
  return tok ? String(s).split(tok).join('***') : String(s);
};

async function _freshUrl(entry, fetchImpl) {
  const id = process.env.GREENAPI_ID_INSTANCE, tok = process.env.GREENAPI_TOKEN;
  if (!id || !tok) throw new Error('אין קישור הורדה, וחסרים אישורי GREEN API לבקש חדש');
  const r = await fetchImpl('https://api.green-api.com/waInstance' + id + '/downloadFile/' + tok, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId: entry.chatId, idMessage: entry.idMessage }),
  });
  if (!r.ok) throw new Error('downloadFile החזיר HTTP ' + r.status);
  const j = await r.json();
  if (!j || !j.downloadUrl) throw new Error('downloadFile לא החזיר קישור');
  return j.downloadUrl;
}

async function _download(entry, fetchImpl) {
  let url = entry.downloadUrl || await _freshUrl(entry, fetchImpl);
  let r = await fetchImpl(url);
  // קישור שפג (4xx) — מבקשים חדש פעם אחת
  if (!r.ok && r.status >= 400 && r.status < 500 && entry.downloadUrl) {
    url = await _freshUrl(entry, fetchImpl);
    r = await fetchImpl(url);
  }
  if (!r.ok) throw new Error('הורדת הקובץ נכשלה — HTTP ' + r.status);
  const declared = Number(r.headers && r.headers.get && r.headers.get('content-length')) || 0;
  if (declared > WA_IMAGE_MAX_BYTES) throw new Permanent('הקובץ גדול מדי (' + Math.round(declared / 1048576) + 'MB)');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > WA_IMAGE_MAX_BYTES) throw new Permanent('הקובץ גדול מדי (' + Math.round(buf.length / 1048576) + 'MB)');
  if (!buf.length) throw new Error('התקבל קובץ ריק');
  return buf;
}

// ─── PDF → עמודים (בן, 29/11) ────────────────────────────────────────
//  [{ bytes }] — אותו ממיר כמו במייל (_pdf-pages). נטען רק כשמגיע PDF.
//  פגום / מוגן / יותר מ-30 עמודים → Permanent עם הסיבה. נגמר הזמן → ניסיון חוזר.
async function _pdfPages(raw, o) {
  //  בדיקות מחליפות את הממיר — ואז לא טוענים את @napi-rs/canvas בכלל
  const pdf = o.pdfToJpegs ? { lgPdfToJpegs: o.pdfToJpegs, PDF_MAX_PAGES: 30 } : require('./_pdf-pages');
  const toJpegs = pdf.lgPdfToJpegs;
  const clock = o.clock || Date.now;
  const deadline = o.deadline != null ? o.deadline : clock() + WA_PDF_BUDGET_MS;
  let pages;
  try { pages = await toJpegs(raw, { maxPages: pdf.PDF_MAX_PAGES, deadline, clock }); }
  catch (e) {
    if (!(e && e.name === 'PdfError')) throw e;
    if (e.timedOut) throw new Error(e.reason || 'עיבוד ה-PDF לקח יותר מדי זמן');
    throw new Permanent(e.reason || 'קובץ ה-PDF לא נפתח');
  }
  if (!pages || !pages.length) throw new Permanent('ב-PDF אין עמודים');
  return pages;
}

// ─── מספר הזמנה — פעם אחת להודעה ────────────────────────────────────
//  ר' lgInboxRefNum ב-_inbox-common.js
const _refNum = (db, key, entry) => lgInboxRefNum(db, INBOX, key, entry);

const _fmtLocal = p => (p.length === 10 ? p.slice(0, 3) + '-' + p.slice(3) : p);

// ─── מרכזן — אחרי שההזמנה נכתבה ─────────────────────────────────────
//  ר' api/_intake-ack.js (אישור קליטה) ו-api/_attach-suggest.js (הצעת צרופה).
async function _markazan(db, order, entry, now, o) {
  try { await require('./_intake-ack').lgIntakeAckNote(db, order, now); }
  catch (e) { console.warn('wa-inbound: intake ack note failed', e && e.name); }
  //  הסיווג לוקח כמה שניות — אחרי האישור (שנרשם מיד), ולא כשנגמר הזמן של ה-drain
  try {
    const a = o.attach || {};
    //  o.attachMs (webhook): הסיווג לא מוסיף יותר מזה לבקשה — הדדליין הקרוב מבין השניים
    const deadline = o.attachMs != null ? Math.min(o.deadline != null ? o.deadline : Infinity, Date.now() + Number(o.attachMs)) : o.deadline;
    await require('./_attach-suggest').lgAttachSuggestFor(db, order, { now, caption: entry.caption || '', fetcher: a.fetcher,
                                                                       shrink: a.shrink, deadline });
  } catch (e) { console.warn('wa-inbound: attach suggest failed', e && e.name); }
  //  קריאה אוטומטית (בן, 10/12) — רק לכרטיסים ב-LG_AUTO_READ (נאור). לא זורק
  try {
    const deadline = Math.min(o.deadline != null ? o.deadline : Infinity, Date.now() + 40000);
    await require('./_auto-read').lgAutoReadFor(db, order, { now, deadline, fetcher: (o.attach || {}).fetcher, dispatch: o.autoReadDispatch });
  } catch (e) { console.warn('wa-inbound: auto read failed', e && e.name); }
}

// ─── עיבוד ──────────────────────────────────────────────────────────
//  מחזיר { ok, reason, orderIds }.
async function lgWaInboundProcess(db, key, opts) {
  const o = opts || {};
  const now = o.now || Date.now();
  const fetchImpl = o.fetchImpl || fetch;

  const c = await lgWaInboundClaim(db, key, o.by, now);
  if (!c.claimed) return { ok: false, reason: c.reason, orderIds: [], claimed: false };
  const entry = c.entry;
  const base = INBOX + '/' + key + '/';

  try {
    if (!['image', 'text', 'pdf', 'tplimg'].includes(entry.kind)) throw new Permanent('סוג קובץ לא נתמך');

    //  בן, 5/11: תמונה עם כיתוב על מחיר/זיכוי ("אני קונה ב-114, תזכו אותי") — לא הזמנה.
    //  נסגרת בלי הזמנה (נשארת בקליטות כ'טופל'); הסוכנים מטפלים בה כטענת מחיר.
    if (entry.kind === 'image' && lgWaCaptionNotOrder(entry.caption)) {
      const mine = await _stillMine(db, key, entry.claimToken, now, { state: 'closed', closedFrom: 'received', closedBy: 'auto',
        closedAt: now, closedNote: WA_NOT_ORDER_NOTE, claimedAt: null, claimToken: null, downloadUrl: null });
      return mine ? { ok: true, reason: 'not-order', orderIds: [] } : { ok: false, reason: 'lost-claim', orderIds: [] };
    }

    // טקסט: אין מה להוריד — הפריטים מההודעה, והסקיצה היא תמונה של ההודעה (נבנית למטה)
    const isPdf = entry.kind === 'pdf';
    let isText = entry.kind === 'text', missingImg = false;
    let mime = 'image/svg+xml', bytes = null, pages = null;
    if (entry.kind === 'tplimg') {
      //  ניסיון אחד למשוך את התמונה של ההודעה העסקית. כל כשל → כרטיס "חסרה תמונה" (בלי ניסיונות חוזרים)
      //  בן 6/12: שלוש דרכים (קישור בהודעה → downloadFile → getMessage); כל ניסיון נרשם ב-waMeta/tplProbe
      const T = require('./_wa-tpl-image');
      const f = await T.lgWaTplFetch(entry, fetchImpl);
      await T.lgWaTplProbeSave(db, key, { idMessage: entry.idMessage, tries: f.tries, got: f.got ? f.got.how : '',
        ...(f.gm ? { getMessage: f.gm } : {}) });
      if (f.got) { mime = f.got.mime; bytes = f.got.bytes; }
      else { isText = true; missingImg = true; }
    } else if (isPdf) {
      pages = await _pdfPages(await _download(entry, fetchImpl), o);
      mime = 'image/jpeg';
    } else if (!isText) {
      const raw = await _download(entry, fetchImpl);
      mime = sniffImage(raw);
      if (!mime) throw new Permanent('הקובץ שהתקבל אינו תמונה');
      bytes = mime === 'image/jpeg' ? stripJpegMeta(raw) : raw;
    }

    // קבוצה מקושרת מזהה את הלקוח; אחרת — לפי מספר השולח, כמו קודם
    const who = entry.groupId
      ? await lgClientFromWaGroup(db, entry.groupId, entry.sender)
      : await lgClientFromWaSender(db, entry.chatId);
    const refNum = await _refNum(db, key, entry);

    const id = 'wa_' + key + '_1';
    const when = new Date(entry.timestamp || now);
    const tz = { timeZone: 'Asia/Jerusalem' };
    // משתמש רשום בלי שם — המספר שלו, ולא שורה ריקה בתור
    const name = who.matched ? (who.name || _fmtLocal(who.phone)) : 'לא מזוהה · ' + _fmtLocal(who.phone);
    const order = {
      id, refNum, orderNum: refNum,
      orderClient: name, client: name,
      phone: who.loginPhone || who.phone,
      clientPhone: who.loginPhone || who.phone,
      sketchName: entry.caption || '',
      notes: '', read: false,
      fileName: entry.fileName || '',
      files: { f0: { name: entry.fileName || '', type: mime } },
      hasSketch: true,
      stage: '', status: 'ממתין לאישור',
      paymentStatus: 'unpaid',
      source: 'whatsapp',
      waMessageId: entry.idMessage, waPage: 1, waPages: 1,
      // בקבוצה — מי מבין החברים שלח; בפרטי — השולח עצמו
      waSender: entry.groupId ? (entry.sender || '') : who.phone, waReceivedAt: entry.timestamp || now,
      date: when.toLocaleDateString('he-IL', tz),
      time: when.toLocaleTimeString('he-IL', { ...tz, hour: '2-digit', minute: '2-digit' }),
      createdAt: now, updatedAt: now,
    };
    order.customerId = who.customerId || '';
    if (who.matched && who.name) order.businessName = who.name;
    if (!who.matched) order.waUnassigned = true;
    // העדכון "הסקיצות טופלו" יוצא לקבוצה — ר' resolveRecipient
    if (entry.groupId) { order.waGroup = entry.groupId; order.waGroupName = entry.groupName || ''; }
    // מספר פרטי מקושר — ההודעות על ההזמנה חוזרות אליו, כמו לקבוצה (resolveRecipient)
    if (!entry.groupId && who.via === 'link') order.waChat = who.phone;

    let sketchData;
    if (entry.kind === 'tplimg') order.sketchName = entry.caption || '';
    if (missingImg) {
      order.sketchName = entry.caption || 'הודעה עסקית';
      order.waMissingImage = true;
      order.waText = true;
      order.notes = 'חסרה תמונה: הלקוח שלח "הפירוט מצורף בתמונה" ווואטסאפ לא העביר את התמונה. לבקש צילום מסך של ההודעה.';
      order.fileName = ''; order.files = { f0: { name: 'הודעת וואטסאפ — חסרה תמונה', type: mime } };
      sketchData = lgWaTextSvg('⚠️ חסרה תמונה — לבקש מהלקוח צילום מסך\n\n' + entry.text, { client: name, when: order.date + ' ' + order.time });
    } else if (isText) {
      // מספר ההזמנה של הלקוח = שם הסקיצה; הפריטים מוזנים; "סקיצה" = תמונת ההודעה
      const free = entry.textMode === 'free';
      let parsed, cat = {};
      if (free) {
        // טקסט חופשי — המק"ט נבחר מכל הקטלוג החי, רק כשבדיוק אחד מתאים
        cat = (await db.ref('skuCatalog').once('value')).val() || {};
        parsed = lgWaFreeTextResolve(lgWaFreeTextParse(entry.text), cat);
      } else {
        parsed = lgWaTextParse(entry.text);
        const skus = [...new Set(parsed.groups.map(g => g.sku).filter(Boolean))];
        await Promise.all(skus.map(async s => { cat[s] = (await db.ref('skuCatalog/' + s).once('value')).val(); }));
      }
      order.sketchName = free ? 'הודעת טקסט' : (parsed.orderRef || '');
      if (free && parsed.unparsed.length) order.notes = parsed.unparsed.map(l => 'לא פוענח: ' + l).join('\n');
      order.items = lgWaTextItems(parsed, cat);
      order.waText = true;
      order.fileName = ''; order.files = { f0: { name: 'הודעת וואטסאפ', type: mime } };
      // אותו מספר הזמנה כבר אצל אותו לקוח — מסמנים "כפולה?", לא מוחקים ולא מחליפים
      if (!free && order.sketchName) {
        // לפי clientPhone (יש עליו אינדקס) — רק ההזמנות של הלקוח הזה, לא כל ההזמנות
        const mine = (await db.ref('orders').orderByChild('clientPhone').equalTo(order.clientPhone).once('value')).val() || {};
        const prev = Object.values(mine).find(x => x && x.id && x.id !== id && x.sketchName === order.sketchName);
        if (prev) order.waDuplicateOf = prev.orderNum || prev.id;
      }
      sketchData = lgWaTextSvg(entry.text, { client: name, when: order.date + ' ' + order.time });
    } else if (!isPdf) {
      sketchData = 'data:' + mime + ';base64,' + bytes.toString('base64');
    }

    //  [id, הזמנה, סקיצה] — תמונה/טקסט: אחת. PDF: אחת לכל עמוד, ממוספרות כמו במייל (L1042-1, L1042-2)
    let list = [[id, order, sketchData]];
    if (isPdf) {
      const total = pages.length, fname = _pdfName(entry.fileName || entry.caption);
      list = pages.map((pg, i) => {
        const n = i + 1, pid = 'wa_' + key + '_' + n, num = refNum + (total > 1 ? '-' + n : '');
        return [pid, { ...order, id: pid, refNum: num, orderNum: num, waPage: n, waPages: total,
                       sketchName: fname, fileName: fname + '.pdf',
                       files: { f0: { name: fname + '.pdf' + (total > 1 ? ' · עמוד ' + n + '/' + total : ''), type: 'image/jpeg' } } },
                'data:image/jpeg;base64,' + pg.bytes.toString('base64')];
      });
      bytes = Buffer.concat(pages.map(p => p.bytes));
    }

    if (!await _stillMine(db, key, c.entry.claimToken, now)) return { ok: false, reason: 'lost-claim', orderIds: [] };

    const upd = {};
    if (isPdf) {
      //  ⚠️ כמו במייל: כל סקיצה בכתיבה משלה (RTDB מגבילה כתיבה ל-16MB), וההזמנות + done
      //  בעדכון אחד אחריהן. נפל באמצע → אין הזמנה, וניסיון חוזר כותב את אותן סקיצות שוב.
      for (const [pid, , data] of list) {
        if (!await _stillMine(db, key, c.entry.claimToken, now)) return { ok: false, reason: 'lost-claim', orderIds: [] };
        await db.ref('sketches/' + pid).set(data);
      }
      if (!await _stillMine(db, key, c.entry.claimToken, now)) return { ok: false, reason: 'lost-claim', orderIds: [] };
    } else {
      upd['sketches/' + id] = sketchData;
    }
    // ⚠️ הכל או כלום — עדכון רב-נתיבי אחד
    for (const [pid, ord] of list) upd['orders/' + pid] = ord;
    upd[base + 'state'] = 'done';
    upd[base + 'orderIds'] = list.map(x => x[0]);
    upd[base + 'refNum'] = refNum;
    upd[base + 'clientMatch'] = { via: who.via, customerId: who.customerId || '', name: who.name || '',
                                  ...(who.candidates ? { candidates: who.candidates } : {}) };
    upd[base + 'sizeBytes'] = isText ? sketchData.length : bytes.length;
    upd[base + 'oversize'] = !isText && !isPdf && bytes.length > WA_IMAGE_FLAG_BYTES() ? true : null;
    upd[base + 'reason'] = null;
    upd[base + 'downloadUrl'] = null;
    upd[base + 'claimedAt'] = null;
    upd[base + 'claimToken'] = null;
    upd[base + 'lastError'] = null;
    upd[base + 'doneAt'] = now;
    upd[base + 'updatedAt'] = now;
    await db.ref().update(upd);
    //  מרכזן — תמונה לדוגמה (שיפור 1): "כזאת" שהגיע בזמן העיבוד / כיתוב כזה → התג בתור. לא זורק
    if (isPdf) {
      //  PDF = סקיצות: רק "N סקיצות נקלטו" (בלי הצעת צרופה ובלי "תמונה לדוגמה")
      for (const [, ord] of list) {
        try { await require('./_intake-ack').lgIntakeAckNote(db, ord, now); }
        catch (e) { console.warn('wa-inbound: intake ack note failed', e && e.name); }
      }
      return { ok: true, reason: '', orderIds: list.map(x => x[0]) };
    }
    if (!isText) await require('./_sample-suspect').lgSampleAfterOrder(db, key, entry, id, now);
    //  מרכזן (10/11): "N סקיצות נקלטו" + הצעת צרופה. מתגים כבויים → כלום; כשל → לא מפיל את הקליטה
    if (!isText) await _markazan(db, order, entry, now, o);
    return { ok: true, reason: '', orderIds: [id] };
  } catch (e) {
    const permanent = e instanceof Permanent;
    const msg = _redact((e && e.message) || 'עיבוד נכשל').slice(0, 300);
    const touch = { state: permanent ? 'rejected' : 'failed', claimedAt: null, claimToken: null, lastError: msg };
    if (permanent) { touch.reason = msg; touch.downloadUrl = null; }
    // הניסיון האחרון — נעצר כאן, ולא נשאר "failed" שאף אחד לא ייקח שוב
    else if ((c.entry.attempts || 0) >= MAX_ATTEMPTS) {
      touch.state = 'dead'; touch.reason = MAX_ATTEMPTS + ' ניסיונות נכשלו — ' + msg;
    }
    let mine = false;
    try { mine = await _stillMine(db, key, c.entry.claimToken, now, touch); }
    catch (e2) { console.warn('wa-inbound: could not record failure', e2 && e2.name); }
    // לא שלי עוד — מישהו אחר כבר סיים או נכשל בעצמו. לא דורסים את מה שכתב.
    if (!mine) return { ok: false, reason: 'lost-claim', orderIds: [] };
    return { ok: false, reason: msg, orderIds: [] };
  }
}

// ─── מה ממתין לעיבוד ────────────────────────────────────────────────
//  received, failed שעוד יש לו ניסיונות, ו-processing שהתפיסה שלו פגה
//  (מעבד שמת באמצע). לפי state ולא לפי createdAt — אותו לקח כמו
//  lgWaPending: רשומות סופיות נשארות לנצח, וחיתוך לפני סינון היה מחזיר
//  תור ריק. includeExhausted: גם failed שנגמרו לו הניסיונות, כדי שהתפיסה
//  תסמן אותו dead במקום שיישאר תלוי.
async function lgWaInboundPending(db, limit, now, opts) {
  const t = now || Date.now();
  const all = !!(opts && opts.includeExhausted);
  const byState = st => db.ref(INBOX).orderByChild('state').equalTo(st).once('value');
  const snaps = await Promise.all(['received', 'failed', 'processing'].map(byState));
  const rows = [];
  snaps.forEach(sn => sn.forEach(ch => {
    const v = ch.val() || {};
    const ok = v.state === 'received'
      || (v.state === 'failed' && (all || (v.attempts || 0) < MAX_ATTEMPTS))
      || (v.state === 'processing' && (!v.claimedAt || t - v.claimedAt >= CLAIM_TTL_MS));
    if (ok) rows.push({ key: ch.key, at: v.createdAt || 0 });
  }));
  rows.sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return rows.slice(0, limit || 20).map(r => r.key);
}

// ─── פעולות אדמין: "נסה שוב" ו"טופל ידנית" ──────────────────────────
//
//  שתיהן טרנזקציה על **אותה רשומה**. אין כאן יצירה של שום דבר: "נסה שוב"
//  מחזיר את הרשומה ל-received ומאפס ניסיונות, והעיבוד עצמו עובר דרך
//  lgWaInboundProcess — אותה תפיסה כמו ה-webhook. ולכן retry לעולם לא
//  יוצר הזמנה כשכבר יש (done נדחה), ושתי לחיצות מקבילות מתנגשות בטרנזקציה.

const _NOTE_MAX = 300;
const _fresh = (cur, t) => cur.state === 'processing' && cur.claimedAt && (t - cur.claimedAt) < CLAIM_TTL_MS;
const _audit = lgInboxAudit;
const _dropNulls = lgInboxDropNulls;

//  למה אי אפשר לנסות שוב. '' = אפשר.
function _retryBlock(cur, t) {
  if (!cur) return { code: 'missing', message: 'הקליטה לא נמצאה' };
  if (cur.state === 'done') return { code: 'done', message: 'כבר נוצרה הזמנה ' + (cur.refNum || '') + ' מהקליטה הזו — לא נוצרת הזמנה נוספת' };
  if (cur.state === 'closed') return { code: 'closed', message: 'הקליטה סומנה כטופלה ידנית' };
  //  PDF שנדחה לפני 29/11 ("עדיין לא נתמך") — עכשיו יש קליטה, אז אפשר
  if (cur.state === 'rejected' && !(cur.kind === 'pdf' && cur.reason === PDF_REASON)) return { code: 'rejected', message: 'לא יעזור לנסות שוב: ' + (cur.reason || 'הקובץ נדחה') };
  if (cur.state === 'received') return { code: 'queued', message: 'כבר ממתינה לעיבוד' };
  if (_fresh(cur, t)) return { code: 'processing', message: 'בעיבוד ממש עכשיו' };
  if (t - (cur.createdAt || t) > MAX_AGE_MS) return { code: 'expired', message: 'עברו 24 שעות — GREEN API כבר לא מחזיקה את הקובץ. לבקש מהלקוח לשלוח שוב.' };
  return null;
}

async function lgWaInboundRetry(db, key, by, now) {
  const t = now || Date.now();
  const r = await db.ref(INBOX + '/' + key).transaction(cur => {
    if (cur === null) return null;                                  // null-first
    if (_retryBlock(cur, t)) return;                                // abort
    return _dropNulls({
      ...cur, state: 'received', attempts: 0, claimedAt: null, claimToken: null, reason: null,
      retryCount: (cur.retryCount || 0) + 1, retriedAt: t, retriedBy: String(by || ''), updatedAt: t,
      audit: _audit(cur, t, { action: 'retry', by: String(by || ''), from: cur.state, to: 'received' }),
    });
  });
  const cur = r.snapshot.val();
  if (!r.committed || !cur) return { ok: false, ...(_retryBlock(cur, t) || { code: 'busy', message: 'לא נתפסה' }) };
  return { ok: true, code: '', message: '' };
}

async function lgWaInboundClose(db, key, by, note, now) {
  const t = now || Date.now();
  const who = String(by || ''), why = String(note || '').trim().slice(0, _NOTE_MAX);
  const block = cur => {
    if (!cur) return { code: 'missing', message: 'הקליטה לא נמצאה' };
    if (cur.state === 'closed' || (cur.state === 'done' && cur.handled)) return { code: 'closed', message: 'כבר סומנה כטופלה' };
    if (_fresh(cur, t)) return { code: 'processing', message: 'בעיבוד ממש עכשיו — לנסות שוב בעוד דקה' };
    return null;
  };
  const r = await db.ref(INBOX + '/' + key).transaction(cur => {
    if (cur === null) return null;
    if (block(cur)) return;
    // הזמנה כבר נוצרה (למשל לקוח לא מזוהה) — סימון בלבד; done נשאר done
    if (cur.state === 'done') {
      return { ...cur, handled: { at: t, by: who, note: why }, updatedAt: t,
               audit: _audit(cur, t, { action: 'close', by: who, from: 'done', to: 'done', note: why }) };
    }
    return _dropNulls({
      ...cur, state: 'closed', closedFrom: cur.state, closedBy: who, closedAt: t, closedNote: why,
      claimedAt: null, claimToken: null, updatedAt: t,
      audit: _audit(cur, t, { action: 'close', by: who, from: cur.state, to: 'closed', note: why }),
    });
  });
  const cur = r.snapshot.val();
  if (!r.committed || !cur) return { ok: false, ...(block(cur) || { code: 'busy', message: 'לא נתפסה' }) };
  return { ok: true, code: '', message: '' };
}

module.exports = {
  lgWaInboundKey, lgWaInboundParse, lgWaInboundRecord, lgWaInboundClaim, lgWaInboundProcess,
  lgWaInboundPending, lgWaInboundRetry, lgWaInboundClose,
  INBOX, CLAIM_TTL_MS, MAX_ATTEMPTS, MAX_AGE_MS, WA_IMAGE_MAX_BYTES, WA_IMAGE_FLAG_BYTES, PDF_REASON,
};
