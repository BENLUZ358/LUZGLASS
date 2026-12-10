// ═══════════════════════════════════════════════════════════════════
//  POST /api/wa-inbound — ה-webhook של GREEN API להודעות נכנסות.
//
//  ⚠️ ה-endpoint הראשון בפרויקט שאינו דורש התחברות אדמין. ההגנה כולה כאן:
//
//    1. Authorization: Bearer <GREENAPI_WEBHOOK_TOKEN>, השוואה constant-time.
//       לא הוגדר טוקן → אף אחד לא נכנס. אחרת 401, בלי כתיבה.
//    2. idInstance בגוף = GREENAPI_ID_INSTANCE של הסביבה. אחרת 403.
//    3. סינון — רק תמונה / PDF בצ'אט פרטי. כל השאר: 200 בלי רשומה.
//    4. GREENAPI_INBOUND_ALLOWED — שולח שאינו ברשימה: 200 בלי רשומה, וממשיך
//       לטיפול ידני ב-WhatsApp כמו היום.
//    5. create-once ב-waInbound/<idMessage>. נכשל → 500, ו-GREEN API שולחת
//       שוב (עד 24 שעות). הצליח → 200 מיד.
//    6. העיבוד (הורדה, זיהוי, כתיבה לתור) רץ ב-waitUntil **אחרי** התשובה.
//       זו אופטימיזציה של זמן ההגעה, לא ערובה — אם הוא מת, הרשומה נשארת
//       ו-drain מהאדמין (שלב 3) משלים.
//
//  לעולם לא נרשמים ללוג: הטוקן, downloadUrl, או גוף הבקשה.
//  אפיון: docs/superpowers/specs/2026-10-04-whatsapp-sketch-intake-design.md §2.1
// ═══════════════════════════════════════════════════════════════════

const { lgWaInboundAllowed } = require('./_env');
const { lgWaSenderLink, lgWaSenderKey, lgClientFromWaSender } = require('./_wa-recipient');
const { lgHookTokenOk } = require('./_hook-token');
const { lgWaInboundParse, lgWaInboundRecord, lgWaInboundProcess, lgWaInboundKey } = require('./_wa-inbound');

// תיקון סופי 1: שרשרת הסוכן להודעה אחת (צל → act → שליחה) נגמרת עד 50ש׳
// מתחילת ה-webhook — מתחת ל-maxDuration 60 גם כש-waitUntil ממשיך אחרי התשובה.
const AGENT_WEBHOOK_CHAIN_MS = 50 * 1000;
// מרכזן (סקירה 10/11): סיווג הצרופה מוסיף לבקשה לכל היותר ~8ש׳; פחות מ-3ש׳ פנויות → לא מסווגים
const WA_WEBHOOK_ATTACH_MS = 8 * 1000;
// PDF (בן, 29/11): לא מתחילים עמוד חדש אחרי 30ש׳ מתחילת ה-webhook — נשאר מקום לכתיבות
// בתוך ה-60. מה שלא הספיק → failed, וה-drain (קליטות) ממשיך עם תקציב משלו.
const WA_WEBHOOK_PDF_MS = 30 * 1000;

//  הסוד נבדק ב-_hook-token.js — משותף עם email-inbound. שם גם ההסבר למה
//  "Bearer ", רווחים וסימני כיוון בלתי נראים לא נחשבים חלק מהסוד (15/10).

//  הליבה, בלי Vercel ובלי Firebase — כדי שאפשר לבדוק אותה.
//  deps: { db, waitUntil, fetchImpl?, now? }. מחזיר { status, body }.
async function handleInbound(req, deps) {
  // תחילת ה-webhook — לפני כל await (הדדליין של הסוכן נמדד מכאן)
  deps = { ...deps, startedAt: (typeof deps.clock === 'function' ? deps.clock : Date.now)() };
  if (req.method !== 'POST') return { status: 405, body: { error: 'method not allowed' } };
  const headers = req.headers || {};
  if (!lgHookTokenOk(headers.authorization || headers.Authorization, process.env.GREENAPI_WEBHOOK_TOKEN, 'wa-inbound')) return { status: 401, body: { error: 'unauthorized' } };

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { body = null; } }
  const inst = String(((body || {}).instanceData || {}).idInstance || '');
  const mine = String(process.env.GREENAPI_ID_INSTANCE || '');
  if (!mine || inst !== mine) return { status: 403, body: { error: 'wrong instance' } };

  const captured = await require('./_devbrain-relay').maybeCaptureOwner(body, { ...deps, rawBodyBytes: typeof req.body === 'string' ? Buffer.byteLength(req.body) : undefined });
  if (captured) return captured;
  return handleCustomerInbound(body, deps);
}

// Internal replay entry: the caller supplies only the stored, validated relay event.
async function handleCustomerInbound(body, deps) {
  // רשומת צל לסוכני הלקוחות — מאחורי דגל, אחרי devbrain. כשל כאן לא משנה
  // שום דבר בתשובה; שום return למטה לא תלוי בזה. לא נרשם אלא שם השגיאה.
  // ⚠️ הכול (רישום + עיבוד) בתוך waitUntil — דרך התשובה לא מחכה לשום קריאת DB
  //    של הסוכן. רק בדיקת הדגל נשארת כאן, סינכרונית.
  if (process.env.AGENT_SHADOW_ENABLED === 'true') {
    try {
      // סינכרוני: בלי await חדש בדרך התשובה
      const clock = typeof deps.clock === 'function' ? deps.clock : Date.now;
      const deadline = (deps.startedAt != null ? deps.startedAt : clock()) + AGENT_WEBHOOK_CHAIN_MS;
      deps.waitUntil(Promise.resolve().then(async () => {
        const sh = require('./_agent-shadow');
        const rec = await sh.lgAgentShadowRecord(deps.db, body, deps.now);
        if (rec && rec.created) await sh.lgAgentShadowProcess(deps.db, rec.key, { now: deps.now, fetchImpl: deps.fetchImpl, deadline, clock });
      }).catch(e => console.warn('wa-inbound: agent shadow', e && e.name)));
    } catch (e) { console.warn('wa-inbound: agent shadow', e && e.name); }
  }
  //  מרכזן — תמונה לדוגמה (שיפור 1, 11/11): "כזאת" / "דוגמה" אחרי תמונה באותו צ'אט → התמונה
  //  מסומנת "אולי דוגמה" בתור (לא נמחקת). רק עם הגדרות במסך והמרכזן לא כבוי (שחרור 11/11);
  //  השאלה בחדר — לפי המתג. ב-waitUntil, רק להודעה כזו — דרך התשובה לא משתנה.
  try {
    const SS = require('./_sample-suspect');
    const sm = SS.lgSampleFromBody(body);
    if (sm) deps.waitUntil(SS.lgSampleSuspectMark(deps.db, { ...sm, now: deps.now || Date.now(), env: process.env })
      .catch(e => console.warn('wa-inbound: sample', e && e.name)));
  } catch (e) { console.warn('wa-inbound: sample', e && e.name); }
  const p = lgWaInboundParse(body);
  if (p.action !== 'record') return { status: 200, body: { ok: true, ignored: p.reason } };
  let groupLink = null;
  if (p.entry.groupId) {
    // קבוצה: הקישור ללקוח הוא ההרשאה (waGroups, נכתב רק מ-endpoint אדמיני).
    // לא מקושרת → נשמר שם הקבוצה בלבד — בלי תמונה, קישור או כיתוב — כדי
    // שאפשר יהיה לקשר אותה מהפאנל. ההודעה עצמה לא נקלטת.
    const gk = lgWaInboundKey(p.entry.groupId);
    let link = null;
    try { link = groupLink = (await deps.db.ref('waGroups/' + gk).once('value')).val(); }
    catch (e) { console.error('wa-inbound: group lookup failed', e && e.name); return { status: 500, body: { error: 'lookup failed' } }; }
    if (!link) {
      try {
        await deps.db.ref('waMeta/groupsSeen/' + gk).transaction(cur => ({
          chatId: p.entry.groupId, name: p.entry.groupName || (cur && cur.name) || '',
          count: ((cur && cur.count) || 0) + 1, lastAt: deps.now || Date.now(),
        }));
      } catch (e) { console.warn('wa-inbound: groupsSeen', e && e.name); }
      return { status: 200, body: { ok: true, ignored: 'group not linked' } };
    }
  } else if (!lgWaInboundAllowed(p.entry.sender).allowed) {
    // פרטי: מספר שמנהל קישר מהקליטות מורשה בדיוק כמו מספר ברשימה (בן, 26/10).
    // לא מקושר → נשמר המספר בלבד (בלי תוכן) כדי שאפשר יהיה לקשר אותו.
    let link = null;
    try { link = await lgWaSenderLink(deps.db, p.entry.sender); }
    catch (e) { console.error('wa-inbound: sender lookup failed', e && e.name); return { status: 500, body: { error: 'lookup failed' } }; }
    if (!link) {
      const sk = lgWaSenderKey(p.entry.sender);
      // טקסט חופשי ממספר זר הוא בדרך כלל שיחה ("כמה עולה מראה 80 על 120") — לא מעלים בגללו את מונה הקליטות
      if (sk && p.entry.textMode !== 'free') {
        try {
          await deps.db.ref('waMeta/sendersSeen/' + sk).transaction(cur => ({
            ...(cur || {}), phone: sk, count: ((cur && cur.count) || 0) + 1, lastAt: deps.now || Date.now(),
          }));
        } catch (e) { console.warn('wa-inbound: sendersSeen', e && e.name); }
      }
      return { status: 200, body: { ok: true, ignored: 'sender' } };
    }
  }

  // טקסט חופשי — רק אצל לקוח שבן הגדיר (waMeta/textCustomers, נכתב רק מה-endpoint האדמיני)
  if (p.entry.textMode === 'free') {
    let on = false;
    try {
      //  קבוצה: הלקוח הוא מי שהקבוצה מקושרת אליו (בן, 10/12)
      const who = groupLink ? { customerId: groupLink.customerId || '' } : await lgClientFromWaSender(deps.db, p.entry.chatId);
      on = !!who.customerId && !!(await deps.db.ref('waMeta/textCustomers/' + who.customerId).once('value')).val();
    } catch (e) { console.error('wa-inbound: text flag lookup failed', e && e.name); return { status: 500, body: { error: 'lookup failed' } }; }
    if (!on) return { status: 200, body: { ok: true, ignored: 'text not enabled' } };
  }

  let rec;
  try {
    rec = await lgWaInboundRecord(deps.db, p.entry, deps.now);
    //  בן 6/12: הודעה עסקית "מצורף בתמונה" — ההודעה המלאה כמו שהגיעה, כדי לראות אם התמונה מסתתרת בה
    if (rec.created && p.entry.kind === 'tplimg') {
      const T = require('./_wa-tpl-image');
      await T.lgWaTplProbeSave(deps.db, rec.key, { raw: JSON.stringify(body.messageData || {}).slice(0, T.RAW_MAX),
        thumb: T.lgWaTplMedia(body.messageData || {}).thumb ? 'yes' : '' });
    }
  } catch (e) {
    console.error('wa-inbound: record failed', e && e.name);
    return { status: 500, body: { error: 'record failed' } };
  }

  if (rec.created && ['image', 'text', 'pdf', 'tplimg'].includes(p.entry.kind)) {
    const pdfDeadline = p.entry.kind === 'pdf' ? { deadline: deps.startedAt + WA_WEBHOOK_PDF_MS } : {};
    deps.waitUntil(
      lgWaInboundProcess(deps.db, rec.key, { by: 'webhook', fetchImpl: deps.fetchImpl, now: deps.now, attachMs: WA_WEBHOOK_ATTACH_MS, ...pdfDeadline })
        .catch(e => console.error('wa-inbound: process crashed', e && e.name)));
  }
  return { status: 200, body: { ok: true, recorded: rec.created } };
}

// ─── Vercel ─────────────────────────────────────────────────────────
//  Firebase ו-@vercel/functions נטענים רק כאן, כדי שהבדיקות לא יצטרכו אותם.
function _db() {
  const { lgDatabaseUrl } = require('./_env');
  const { initializeApp, cert, getApps } = require('firebase-admin/app');
  const { getDatabase } = require('firebase-admin/database');
  const app = getApps().length ? getApps()[0] : initializeApp({
    credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
    databaseURL: lgDatabaseUrl(),
  });
  return getDatabase(app);
}

module.exports = async function handler(req, res) {
  // Rewrite selects a protected route, never an authentication bypass.
  // Only this exact server query value selects the relay's own token/project gate.
  // Mirala (בן, 8/12): אתר הלקוחות הפרטיים — קטלוג/קופה/תשלום/מעקב. ציבורי, מאומת בתוך _mirala
  if (req.query && req.query.mirala === '1') return require('./_mirala')(req, res);
  if (req.query && req.query.devbrain === 'relay') return require('./_devbrain-route')(req, res);
  if (req.query && req.query.invoice === 'upload') return require('./_invoice-upload')(req, res);
  if (req.query && req.query.invoice === 'ctl') return require('./_invoice-ctl')(req, res);
  // מרכז הדפסות (בן, 3/11): עבודות הדפסה — מאומת בתוך _print-jobs (אדמין / טוקן הכלי)
  if (req.query && req.query.print === '1') return require('./_print-route')(req, res);
  // ברקוד לכל זכוכית (בן, 17/11): חתימה — מנהל בלבד; צפייה בסקיצה — ציבורית, מוגנת בחתימה (_glass-qr)
  if (req.query && req.query.glass === '1') return require('./_glass-route')(req, res);
  // מנהל הסוכנים: cron יומי (GET + CRON_SECRET) — מאומת בתוך _agent-daily
  if (req.query && req.query.agent === 'daily') return require('./_agent-daily')(req, res);
  // זגאגי (בן, 1/11): קליטה / שלבים / ביטול — מאומת בתוך _zgagi-route (ZGAGI_LINK_TOKEN)
  if (req.query && req.query.zgagi === '1') return require('./_zgagi-route')(req, res);
  // איפוס סיסמה ללקוח (בן, 30/11) — מנהל בלבד, מאומת בתוך _user-reset
  if (req.query && req.query.user === 'reset') return require('./_user-reset')(req, res);
  // לקוח שעוד לא שינה סיסמה מעולם (בן, 6/12) — כל משתמש מחובר, רק קריאה
  if (req.query && req.query.user === 'pwstate') return require('./_user-pwstate')(req, res);
  try {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT) { res.status(500).json({ error: 'server not configured' }); return; }
    const { waitUntil } = require('@vercel/functions');
    const r = await handleInbound(req, { db: _db(), waitUntil });
    res.status(r.status).json(r.body);
  } catch (e) {
    console.error('wa-inbound: unexpected', e && e.name);
    res.status(500).json({ error: 'internal error' });
  }
};
module.exports.handleInbound = handleInbound;
module.exports._db = _db;

module.exports.handleCustomerInbound = handleCustomerInbound;
