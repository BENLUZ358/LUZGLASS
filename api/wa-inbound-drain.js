// ═══════════════════════════════════════════════════════════════════
//  POST /api/wa-inbound-drain — צד האדמין של קליטות WhatsApp.
//
//    { action:'drain' }               עיבוד מה שממתין (רשת ביטחון)
//    { action:'retry', key }          "נסה שוב" על קליטה קיימת
//    { action:'close', key, note }    "טופל ידנית" — סימון + audit
//
//    { action:'agent-verdict', key, ok, note }  סימון נכון/לא נכון על רשומת צל
//                                     של סוכני הלקוחות (30/10; ללא channel — לא שייך לערוץ)
//    { action:'agent-pilot', customerId, on }  הדלקה/כיבוי של פיילוט הסוכנים ללקוח
//                                     (waMeta/agentPilot/<customerId> === true; 31/10)
//    { action:'agent-cancel-done', key }  "בוצע בחשבשבת" על ביטול מהסוכן
//                                     (waMeta/agentCancels/<key>; דף תיקון הזמנות, 31/10)
//    { action:'agent-status' }        לוח הבקרה: אילו מתגים / משתנים מוגדרים — בוליאנים בלבד
//    { action:'agent-config-set', agent, mode } | { escalatePhone }  מתגי הסוכנים במסך
//                                     (waMeta/agentConfig; בן, 10/11 — בלי Vercel)
//    { action:'agent-room-answer', key, text }  בן עונה בחדר הסוכנים על שאלה צהובה
//    { action:'agent-room-close', key }  "סגור" על שאלה פנימית צהובה (בדיקות הדופק; 10/11)
//    { action:'agent-lesson-approve', key } | { action:'agent-lesson-correct', key, text }
//                                     אשר / תקן על "אני מציע לענות" (למידה, 11/11)
//    { action:'agent-lesson-fix', key, text }  "תקן" על תשובה שהסוכן נתן לבד לפי כלל
//    { action:'agent-lesson-delete', id }  מחיקת כלל (waMeta/agentLessons)
//    { action:'agent-lesson-general', id, on }  "כללי" — מותר לענות לבד גם ללקוחות אחרים
//    { action:'agent-dismiss', kind, key, ver }  "טופל" על כרטיס בלוח הבקרה
//                                     (waMeta/agentDash/dismissed/<kind>_<key>; agents.html, 31/10)
//
//  'drain' משלים גם רשומות צל תקועות (waMeta/agentShadow) — רק כש-
//  AGENT_SHADOW_ENABLED === 'true', עד BATCH, בתוך אותו תקציב. התוצאה בשדה נפרד
//  agentShadow:{processed,failed}; כשל שם לא משנה את שאר התשובה.
//
//  channel:'email' (20/10) — אותן שלוש פעולות על התור של המייל
//  (emailInbound, api/_email-inbound.js). בלי channel — WhatsApp, כמו תמיד.
//  קישור קבוצות נשאר של WhatsApp בלבד.
//
//  ─── למה זו רשת ביטחון ולא מנגנון שני ──────────────────────────────
//
//  ה-webhook מעבד ב-waitUntil, וזה בדרך כלל מספיק. אבל waitUntil אינו
//  ערובה: פונקציה שמתה באמצע משאירה רשומה ב-received / processing. כשאדמין
//  פתוח, הדף קורא לכאן, וזה עובר על **אותו תור** (waInbound) דרך **אותה
//  פונקציה** (lgWaInboundProcess) ו**אותה תפיסה** בטרנזקציה. אין כאן שום
//  לוגיקת עיבוד משלו — ולכן webhook + שתי לשוניות + retry במקביל מתנגשים
//  בטרנזקציה, ורק אחד מהם עובד על כל קליטה.
//
//  פונקציה אחת לשלוש הפעולות בכוונה: Vercel Hobby מגביל ל-12 פונקציות.
//  אפיון: docs/superpowers/specs/2026-10-04-whatsapp-sketch-intake-design.md §2.2, §2.5
// ═══════════════════════════════════════════════════════════════════

const { lgWaInboundKey, lgWaInboundPending, lgWaInboundProcess,
        lgWaInboundRetry, lgWaInboundClose } = require('./_wa-inbound');
const { lgAgentShadowPending, lgAgentShadowProcess, lgAgentShadowVerdict } = require('./_agent-shadow');
const { AGENT_CANCELS } = require('./_agent-act');
const { lgEmailKey } = require('./_email-recipient');
const { lgEmailInboundKey, lgEmailInboundPending, lgEmailInboundProcess,
        lgEmailInboundRetry, lgEmailInboundClose } = require('./_email-inbound');

// כמה קליטות בקריאה אחת, ותקציב זמן — מתחת ל-maxDuration (60) עם מרווח
const BATCH = 5;
const BUDGET_MS = 40 * 1000;
// R14: נמדד מול מגבלת 60ש׳ של הפונקציה מתחילת ה-drain. רשומת צל (סיווג 20ש׳ + הצעה 20ש׳ +
// שליחה) מתחילה רק אם עברו ≤10ש׳; שליחה מתחילה רק אם נשארו ≥35ש׳. הגבול עצמו — הדדליין
// המוחלט למטה (תיקון סופי 1), לא "מה שנשאר פחות 30ש׳".
const FN_LIMIT_MS = 60 * 1000;
const AGENT_SHADOW_MAX_ELAPSED_MS = 10 * 1000;
const AGENT_SEND_MIN_LEFT_MS = 35 * 1000;
// תיקון סופי 1: דדליין מוחלט אחד לכל עבודת הסוכן ב-drain (צל → act → שליחה),
// 50ש׳ מתחילת ה-drain — מתחת ל-60 עם מרווח. R14 נשאר: הוא מתי *מתחילים*.
const AGENT_CHAIN_MS = 50 * 1000;

const _keyOk = k => typeof k === 'string' && k.length > 0 && k.length <= 200 && lgWaInboundKey(k) === k;
//  סוגי הכרטיסים ב"דורש טיפול" שאפשר להסתיר — כמו lgAdExceptions ב-agents-dash.js.
//  ביטול (cancel) לא ברשימה: הוא נסגר רק ב-agent-cancel-done, אחרי שבוטל בחשבשבת.
const AGENT_DISMISS_KINDS = ['quote', 'send', 'dead', 'unclear', 'wrong'];

//  ⚠️ lgEmailInboundProcess מחזיר { state, reason? } ולא { ok, claimed } —
//  מתורגם כאן לצורה של WhatsApp, כדי שהדף לא יצטרך לדעת מאיזה ערוץ הגיע.
//  לא נתפס = מצב שאינו סופי ואינו failed (מישהו אחר מעבד, או ממתין).
//  ⚠️ הסיבה מגיעה לבן כמו שהיא ("נסה שוב" מציג אותה) — מצב לא סופי מתורגם
//  למשפט בעברית ולא יוצא כ-"processing". סיבה ישנה על רשומה כזו לא רלוונטית.
const _EM_WAIT = {
  processing: 'בעיבוד ממש עכשיו — לנסות שוב בעוד דקה',
  received:   'ממתין לעיבוד',
  missing:    'הקליטה לא נמצאה',
};
const _emResult = r => {
  const ok = r.state === 'done';
  const wait = Object.prototype.hasOwnProperty.call(_EM_WAIT, r.state) ? _EM_WAIT[r.state] : '';
  return { ok, claimed: !wait,
           reason: ok ? '' : (wait || r.reason || 'העיבוד נכשל'), orderIds: r.orderIds };
};
const _emProcess = async (db, key, opts) => _emResult(await lgEmailInboundProcess(db, key, opts));

//  הפונקציות של כל ערוץ — אותו חוזה בדיוק
const CHANNELS = {
  whatsapp: { keyOf: lgWaInboundKey, pending: lgWaInboundPending, process: lgWaInboundProcess,
              retry: lgWaInboundRetry, close: lgWaInboundClose },
  email:    { keyOf: lgEmailInboundKey, pending: lgEmailInboundPending, process: _emProcess,
              retry: lgEmailInboundRetry, close: lgEmailInboundClose },
};

//  הליבה, בלי Vercel ובלי אימות — כדי שאפשר לבדוק אותה.
//  deps: { db, by, now?, fetchImpl? }
async function handleAdmin(body, deps) {
  const b = body || {};
  const action = b.action || 'drain';
  const chName = b.channel || 'whatsapp';
  // hasOwnProperty — 'constructor' / '__proto__' אינם ערוץ
  const ch = Object.prototype.hasOwnProperty.call(CHANNELS, chName) ? CHANNELS[chName] : null;
  if (!ch) return { ok: false, code: 'bad-channel', message: 'ערוץ לא מוכר' };
  const keyOk = k => typeof k === 'string' && k.length > 0 && k.length <= 200 && ch.keyOf(k) === k;
  const opts = { by: 'admin:' + (deps.by || ''), fetchImpl: deps.fetchImpl, now: deps.now };

  if (action === 'drain') {
    const started = Date.now();
    // ⚠️ דדליין מוחלט לכל ה-drain: מייל שמרנדר PDF בודק אותו לפני כל קובץ ועמוד,
    //    ולא פותח 40 שניות חדשות משלו (שהיו נערמות מעבר ל-maxDuration של 60)
    const deadline = started + BUDGET_MS;
    const keys = await ch.pending(deps.db, BATCH, deps.now, { includeExhausted: true });
    const results = [];
    for (const key of keys) {
      if (Date.now() > deadline) break;
      const r = await ch.process(deps.db, key, { ...opts, deadline });
      results.push({ key, ok: r.ok, claimed: r.claimed !== false, reason: r.ok ? '' : r.reason });
    }
    const remaining = (await ch.pending(deps.db, BATCH + 1, deps.now)).length;
    const out = { ok: true, processed: results.filter(r => r.claimed).length, results, remaining };
    // ─── רשומות צל של הסוכנים (30/10): אחרי הקליטות, אותו דדליין ───────────
    //  ⚠️ כשל כאן לעולם לא משנה את השדות הקיימים — רק agentShadow.failed.
    if (process.env.AGENT_SHADOW_ENABLED === 'true') {
      const ag = { processed: 0, failed: 0 };
      const agentDeadline = started + AGENT_CHAIN_MS;
      try {
        const sKeys = await lgAgentShadowPending(deps.db, BATCH, deps.now);
        for (const key of sKeys) {
          if (Date.now() - started > AGENT_SHADOW_MAX_ELAPSED_MS) break;
          try {
            const p = await lgAgentShadowProcess(deps.db, key, { now: deps.now, fetchImpl: deps.fetchImpl, provider: deps.provider, deadline: agentDeadline });
            if (p.ok) ag.processed++; else ag.failed++;
          } catch (_) { ag.failed++; }
        }
      } catch (_) { ag.failed++; }
      //  תור ההודעות של הסוכנים: רשומות pending שנתקעו (act שנקטע, חלון תפוס…).
      //  ⚠️ כשל כאן לא משנה את התגובה; הספירה תחת agentShadow.sent.
      const left = FN_LIMIT_MS - (Date.now() - started);
      if (left >= AGENT_SEND_MIN_LEFT_MS) {
        try {
          ag.sent = await require('./_agent-send').lgAgentSendPending(deps.db,
            { deadline: agentDeadline, provider: deps.provider });
        } catch (_) { ag.sendFailed = true; }
      }
      out.agentShadow = ag;
    }
    return out;
  }

  if (action === 'retry' || action === 'close') {
    if (!keyOk(b.key)) return { ok: false, code: 'bad-key', message: 'מזהה קליטה לא תקין' };
    if (action === 'close') return ch.close(deps.db, b.key, deps.by, b.note, deps.now);

    const rt = await ch.retry(deps.db, b.key, deps.by, deps.now);
    if (!rt.ok) return rt;
    const p = await ch.process(deps.db, b.key, opts);
    return p.ok ? { ok: true, code: '', message: '', orderIds: p.orderIds }
                : { ok: false, code: 'failed', message: p.reason };
  }

  // ─── סימון נכון/לא נכון על רשומת צל (30/10) ───────────────────────────
  //  לא תלוי בערוץ — המפתח נבדק כמו בשאר הפעולות.
  if (action === 'agent-verdict') {
    if (!_keyOk(b.key)) return { ok: false, code: 'bad-key', message: 'מזהה רשומה לא תקין' };
    return lgAgentShadowVerdict(deps.db, b.key, { ok: b.ok, note: b.note, by: String(deps.by || '') }, deps.now);
  }

  // ─── מרכזן: "צרף" / "לא" על הצעת צרופה בתור (10/11) ─────────────────────
  //  הלמידה ב-waMeta/attachLearn — הדפדפן לא כותב ל-waMeta. ר' api/_attach-suggest.js
  if (action === 'attach-answer') {
    if (!_keyOk(String(b.orderId || ''))) return { ok: false, code: 'bad-key', message: 'מזהה הזמנה לא תקין' };
    return require('./_attach-suggest').lgAttachAnswer(deps.db,
      { answer: b.answer, orderId: String(b.orderId), targetId: b.targetId == null ? '' : String(b.targetId), by: String(deps.by || ''),
        split: b.split === true }, deps.now);
  }

  // ─── מרכזן: "זו הזמנה" / "דוגמה — הוצא מהתור" על תמונה לדוגמה (שיפור 1, 11/11) ───
  //  כותב להזמנה ב-orders וסוגר את השאלה בחדר (waMeta — רק בשרת). api/_sample-suspect.js
  if (action === 'sample-decide') {
    return require('./_sample-suspect').lgSampleDecide(deps.db,
      { orderId: typeof b.orderId === 'string' ? b.orderId : '', decision: b.decision, by: String(deps.by || '') }, deps.now, deps.env);
  }

  // ─── קולט: בן צירף / הפריד צרופה בדפדפן → שורה בחדר (11/11) ─────────────
  //  הדפדפן לא כותב ל-waMeta; השרת מוודא שהאיחוד/ההפרדה באמת קרו. api/_order-attachments.js
  if (action === 'att-room') {
    return require('./_order-attachments').lgAttRoomEvent(deps.db,
      { op: b.op, orderId: typeof b.orderId === 'string' ? b.orderId : '', srcId: typeof b.srcId === 'string' ? b.srcId : '' },
      { env: deps.env || process.env, now: deps.now });
  }

  // ─── פיילוט הסוכנים ללקוח (31/10) ─────────────────────────────────────
  //  waMeta לא נכתב מהדפדפן — ולכן כאן. on:true → true; on:false → מוסר.
  if (action === 'agent-pilot') {
    const cid = typeof b.customerId === 'string' ? b.customerId.trim() : '';
    if (!cid || !_keyOk(cid)) return { ok: false, code: 'bad-key', message: 'מזהה לקוח לא תקין' };
    if (typeof b.on !== 'boolean') return { ok: false, code: 'bad-on', message: 'חסר ערך הדלקה/כיבוי' };
    await deps.db.ref('waMeta/agentPilot/' + cid).set(b.on ? true : null);
    return { ok: true, code: '' };
  }

  // ─── "סקיצה שנמחקה — פעיל" (בן, 3/11) ─────────────────────────────────
  //  מתג נפרד: רק הפעולה הזו פועלת, לכל לקוח מקושר, גם כשהתשובות כבויות.
  if (action === 'agent-delete-live') {
    if (typeof b.on !== 'boolean') return { ok: false, code: 'bad-on', message: 'חסר ערך הדלקה/כיבוי' };
    await deps.db.ref('waMeta/agentDeleteLive').set(b.on ? true : null);
    return { ok: true, code: '' };
  }

  // ─── לוח הבקרה לסוכנים (agents.html, 31/10) ────────────────────────────
  //  agent-status: אילו משתני סביבה מוגדרים — בוליאנים בלבד, אף ערך לא חוזר לדפדפן.
  // ─── משלוחים לשרטט (בן, 10/11) — api/_drafter-batch.js ───────────────
  //  הנמען קבוע בשרת; שום שדה מהבקשה מלבד action לא נקרא.
  if (['drafter-status', 'drafter-send', 'drafter-done', 'drafter-resend', 'drafter-hold', 'drafter-preview', 'drafter-file'].includes(action)) {
    const DB = require('./_drafter-batch');
    const who = { by: String(deps.by || ''), now: deps.now };
    const idx = Number(b.idx) || 0;
    //  חדר הסוכנים (שלב ב׳, 10/11): הקולט מדווח על שלח / סיים / שלח שוב — לפי המתג שלו
    //  (_agent-watch.lgAgentEvent). דיווח שנכשל לא נוגע בפעולה עצמה.
    const room = async (text, kind) => {
      try { await require('./_agent-watch').lgAgentEvent(deps.db, 'kolet', { kind: kind || 'info', text }, { env: deps.env || process.env, now: deps.now }); }
      catch (e) { console.warn('drafter: room', e && e.name); }
    };
    //  "השרטט סיים" (בן, 11/11): הקולט בודק כל משלוח מול הקובץ ומול בנה יום עבודה — שורה אחת
    //  למשלוח: הכל תואם → info ✓; פער (נמחקה / הוזזה / לא בקובץ / קובץ חסר) → ask (צהוב לפי lgAgentEvent)
    const roomDone = async r => {
      for (const n of r.batches || []) {
        try { const c = await DB.lgDrafterSyncCheck(deps.db, n); await room(c.text, c.kind); }
        catch (e) { console.warn('drafter: sync check', e && e.name); }
      }
      return r;
    };
    //  הטיוטה כקובץ (לא משנה כלום) / קובץ של משלוח שנשלח — חלק אחד בכל קריאה (≤3MB)
    if (action === 'drafter-preview') {
      const p = await DB.lgDrafterPreview(deps.db, who);
      if (!p.ok) return { ok: false, code: p.code, message: 'הטיוטה ריקה' };
      const f = p.files[idx];
      if (!f) return { ok: false, code: 'bad-idx', message: 'אין חלק כזה' };
      return { ok: true, code: '', parts: p.files.length, name: f.name, b64: f.buf.toString('base64') };
    }
    if (action === 'drafter-file') {
      const n = Number(b.n);
      if (!Number.isInteger(n) || n < 1) return { ok: false, code: 'bad-n', message: 'מספר משלוח לא תקין' };
      let f = await DB.lgDrafterStoredFile(deps.db, n, idx);
      if (!f.ok) {
        const p = await DB.lgDrafterPdf(deps.db, n);
        const one = p.ok && p.files[idx];
        if (!one) return { ok: false, code: p.code || 'bad-idx', message: 'הקובץ לא נמצא' };
        f = { ok: true, name: one.name, b64: one.buf.toString('base64') };
      }
      return { ok: true, code: '', name: f.name, b64: f.b64 };
    }
    if (action === 'drafter-done' && b.n != null) {
      const n = Number(b.n);
      if (!Number.isInteger(n) || n < 1) return { ok: false, code: 'bad-n', message: 'מספר משלוח לא תקין' };
      return { code: '', ...(await roomDone(await DB.lgDrafterDone(deps.db, { ...who, n }))) };
    }
    if (action === 'drafter-hold') {
      const r = await DB.lgDrafterHold(deps.db, b.id, b.hold === true);
      if (r.ok) {
        //  קולט (11/11): "לא לשלוח עכשיו" / "החזר" — שורה בחדר. כשל כאן לא הופך את ההחזקה לכישלון
        try {
          const o = (await deps.db.ref('orders/' + b.id).once('value')).val() || {};
          const what = 'הזמנה ' + String(o.orderNum || o.sketchName || b.id).slice(0, 40) + (o.orderClient ? ' · ' + String(o.orderClient).slice(0, 60) : '');
          await room(b.hold === true ? what + ' — לא לשלוח עכשיו לשרטט' : what + ' חזרה לטיוטה לשרטט');
        } catch (e) { console.warn('drafter: hold room', e && e.name); }
      }
      return r.ok ? { ok: true, code: '' } : { ok: false, code: r.code, message: 'ההזמנה כבר לא מחכה בטיוטה' };
    }
    if (action === 'drafter-resend') {
      const n = Number(b.n);
      if (!Number.isInteger(n) || n < 1) return { ok: false, code: 'bad-n', message: 'מספר משלוח לא תקין' };
      const r = await DB.lgDrafterResend(deps.db, n, who);
      if (r.ok) await room(`המייל למשלוח ${n} נשלח שוב לשרטט`);
      return r.ok ? { ok: true, code: '' } : { ok: false, code: r.code || 'failed', message: 'השליחה החוזרת נכשלה' };
    }
    if (action === 'drafter-status') return { ok: true, code: '', ...(await DB.lgDrafterStatus(deps.db)) };
    if (action === 'drafter-done') return { code: '', ...(await roomDone(await DB.lgDrafterDone(deps.db, who))) };
    const r = await DB.lgDrafterSend(deps.db, who);
    if (!r.ok) return { ok: false, code: r.code, message: 'הסל ריק' };
    await room(`משלוח ${r.n} נשלח לשרטט — ${r.orderIds.length} הזמנות`);
    const st = r.email && r.email.key ? ((await deps.db.ref('waMeta/emailOutbox/' + r.email.key + '/state').once('value')).val() || '') : '';
    return { ok: true, code: '', n: r.n, orderIds: r.orderIds, emailState: st };
  }
  if (action === 'agent-status') {
    const e = process.env;
    const AC = require('./_agent-config');
    //  config — המתגים שבמסך (בן, 10/11): המצב של כל סוכן (שמור, או מה שהוא עושה היום) + המספר של בן
    return { ok: true, code: '', status: {
      shadow: e.AGENT_SHADOW_ENABLED === 'true', reply: e.AGENT_REPLY_ENABLED === 'true',
      model: !!e.AGENT_MODEL, key: !!e.OPENAI_API_KEY, staff: !!e.AGENT_STAFF_PHONES,
      summary: !!e.AGENT_SUMMARY_TO, cron: !!e.CRON_SECRET },
      config: AC.lgAgentConfigView(await AC.lgAgentConfig(deps.db), e) };
  }
  // ─── חדר הסוכנים: בן עונה על שאלה צהובה (בן, 10/11) ─────────────────────
  //  התשובה יוצאת ללקוח דרך שכבת השליחה של הסוכנים (אותן הגנות). api/_agent-room.js
  //  למידה (שלב ג׳): כל תשובה שיצאה לתור נשמרת ככלל (גם "ענה אחרת" על צהוב עם הצעה)
  if (action === 'agent-room-answer') {
    //  lgLessonRoomAnswer = lgRoomAnswer + הלמידה ("ענה אחרת" → rejected על הכלל המוצע; "שלח שוב" — בלי כלל כפול)
    return require('./_agent-lessons').lgLessonRoomAnswer(deps.db, { key: b.key, text: b.text },
      { by: String(deps.by || ''), now: deps.now, provider: deps.provider, sendPending: deps.sendPending });
  }
  // ─── למידה (שלב ג׳, 11/11) — api/_agent-lessons.js ───────────────────────
  //  אשר / תקן על צהוב עם "אני מציע לענות"; "תקן" על תשובה שהסוכן נתן לבד; מחק כלל
  if (action === 'agent-lesson-approve' || action === 'agent-lesson-correct' || action === 'agent-lesson-fix') {
    const LS = require('./_agent-lessons');
    const fn = { 'agent-lesson-approve': LS.lgLessonApprove, 'agent-lesson-correct': LS.lgLessonCorrect, 'agent-lesson-fix': LS.lgLessonFix }[action];
    return fn(deps.db, { key: b.key, text: b.text },
      { by: String(deps.by || ''), now: deps.now, provider: deps.provider, sendPending: deps.sendPending });
  }
  //  קריאה אוטומטית — בדיקה בלבד, לא כותב (בן, 10/12): שתי קריאות על סקיצה קיימת
  if (action === 'auto-read-test') {
    const id = String(b.orderId || '');
    if (!_keyOk(id) && !/^[A-Za-z0-9_-]{1,200}$/.test(id)) return { ok: false, message: 'מזהה לא תקין' };
    const AR = require('./_auto-read');
    const ord = (await deps.db.ref('orders/' + id).once('value')).val();
    const cfg = ord && AR.LG_AUTO_READ[String(ord.customerId || '')];
    if (!cfg) return { ok: false, message: 'לקוח לא ברשימה' };
    const sk = (await deps.db.ref('sketches/' + id).once('value')).val();
    const r = await AR.lgAutoReadCheck(deps.db, sk, cfg, { now: deps.now, deadline: Date.now() + 50000 });
    return { ok: true, result: r };
  }
  if (action === 'agent-lesson-delete') return require('./_agent-lessons').lgLessonDelete(deps.db, { id: b.id });
  //  "כללי" — הכלל רשאי לענות לבד גם ללקוחות אחרים (בלי ספרה/מחיר/תאריך). מאחורי verifyAdmin כמו כל השאר
  if (action === 'agent-lesson-general') return require('./_agent-lessons').lgLessonGeneral(deps.db, { id: b.id, on: b.on === true });
  //  "סגור" על שאלה פנימית (בדיקות הדופק) — answeredBy 'ben', והבעיה לא עולה שוב לאותו מפתח
  if (action === 'agent-room-close') {
    return require('./_agent-watch').lgWatchDismiss(deps.db, b.key, { by: String(deps.by || ''), now: deps.now });
  }
  // ─── מתגי הסוכנים במסך (בן, 10/11) — waMeta/agentConfig ─────────────────
  //  { agent, mode } או { escalatePhone }. אימות קפדני ב-api/_agent-config.js
  if (action === 'agent-config-set') {
    const body2 = {};
    if (Object.prototype.hasOwnProperty.call(b, 'agent')) { body2.agent = b.agent; body2.mode = b.mode; }
    if (Object.prototype.hasOwnProperty.call(b, 'escalatePhone')) body2.escalatePhone = b.escalatePhone;
    if (Object.prototype.hasOwnProperty.call(b, 'allCustomers')) body2.allCustomers = b.allCustomers;
    if (Object.prototype.hasOwnProperty.call(b, 'escalateEmail')) body2.escalateEmail = b.escalateEmail;
    return require('./_agent-config').lgAgentConfigSet(deps.db, body2, { by: String(deps.by || ''), now: deps.now });
  }
  //  agent-dismiss: "טופל" על כרטיס ב"דורש טיפול" — הסתרה בלבד, הרשומה עצמה לא
  //  משתנה. ver = מתי הרשומה השתנתה; השתנתה שוב → הכרטיס חוזר (lgAdExceptions).
  if (action === 'agent-dismiss') {
    if (!AGENT_DISMISS_KINDS.includes(b.kind)) return { ok: false, code: 'bad-kind', message: 'סוג לא מוכר' };
    if (!_keyOk(b.key)) return { ok: false, code: 'bad-key', message: 'מזהה לא תקין' };
    if (typeof b.ver !== 'number' || !Number.isFinite(b.ver)) return { ok: false, code: 'bad-ver', message: 'חסר זמן עדכון' };
    await deps.db.ref('waMeta/agentDash/dismissed/' + b.kind + '_' + b.key)
      .set({ ver: b.ver, at: deps.now || Date.now(), by: String(deps.by || '') });
    return { ok: true, code: '' };
  }

  // ─── "בוצע בחשבשבת" על ביטול מהסוכן (31/10) ───────────────────────────
  //  waMeta לא נכתב מהדפדפן (rules) — ולכן דרך כאן, מאחורי verifyAdmin.
  if (action === 'agent-cancel-done') {
    if (!_keyOk(b.key)) return { ok: false, code: 'bad-key', message: 'מזהה ביטול לא תקין' };
    const t = deps.now || Date.now(), by = String(deps.by || '');
    // null-first: null → null (לא כותבים כלום); אין רשומה אמיתית → 'missing'.
    // כבר סומן → ok, ומי/מתי הראשונים נשארים (לחיצה כפולה / שתי לשוניות)
    let already = false;
    const tx = await deps.db.ref(AGENT_CANCELS + '/' + b.key).transaction(cur => {
      already = false;
      if (cur === null) return null;
      if (cur.done) { already = true; return; }
      return { ...cur, done: true, doneAt: t, doneBy: by };
    });
    if (already) return { ok: true, code: '' };
    const v = tx.committed && tx.snapshot && tx.snapshot.val();
    if (!v) return { ok: false, code: 'missing', message: 'הביטול לא נמצא' };
    return { ok: true, code: '' };
  }

  // ─── קבוצות (בן, 06/10): קישור קבוצת WhatsApp ללקוח ───────────────────
  //  רק קבוצה שכבר נראתה (waMeta/groupsSeen — נכתב ב-webhook) ורק לכרטיס
  //  חשבשבת קיים. הקישור הוא ההרשאה של הקבוצה, ולכן נכתב רק מכאן.
  if (chName === 'whatsapp' && (action === 'link-group' || action === 'unlink-group')) {
    if (!_keyOk(b.key)) return { ok: false, code: 'bad-key', message: 'מזהה קבוצה לא תקין' };
    const db = deps.db, t = deps.now || Date.now(), by = String(deps.by || '');
    const seen = (await db.ref('waMeta/groupsSeen/' + b.key).once('value')).val();
    if (!seen || !seen.chatId) return { ok: false, code: 'unknown-group', message: 'הקבוצה עוד לא שלחה תמונה — אין מה לקשר' };

    if (action === 'unlink-group') {
      const cur = (await db.ref('waGroups/' + b.key).once('value')).val();
      if (!cur) return { ok: false, code: 'not-linked', message: 'הקבוצה לא מקושרת' };
      const upd = {};
      upd['waGroups/' + b.key] = null;
      upd['waMeta/groupsSeen/' + b.key + '/unlinked'] = { at: t, by, customerId: String(cur.customerId || '') };
      await db.ref().update(upd);
      return { ok: true, code: '', message: '' };
    }

    const cid = String(b.customerId || '').trim();
    const acc = cid && _keyOk(cid) ? (await db.ref('hashavshevetAccounts/' + cid).once('value')).val() : null;
    if (!acc) return { ok: false, code: 'unknown-customer', message: 'כרטיס הלקוח לא נמצא' };
    await db.ref('waGroups/' + b.key).transaction(cur => {
      const prev = cur || {};
      return {
        chatId: seen.chatId, name: seen.name || '', customerId: cid, customerName: String(acc.name || ''),
        linkedAt: t, linkedBy: by,
        audit: { ...(prev.audit || {}), [t + '_link']: { at: t, by, action: 'link', customerId: cid, from: prev.customerId || '' } },
      };
    });
    return { ok: true, code: '', message: '' };
  }

  // ─── מספרים פרטיים (בן, 26/10): אותו דבר כמו קבוצה, למספר בודד ─────────
  //  רק מספר שכבר שלח (waMeta/sendersSeen — נכתב ב-webhook) ורק לכרטיס קיים.
  //  הוספה ידנית (בן, 3/11): link-sender עם manual:true — בן מקליד מספר/כתובת
  //  שעוד לא שלחו, כדי שגם ההודעה הראשונה תיכנס. נרשמת שורת "נראה" עם count 0
  //  ו-manual {at, by}, כדי שניתוק / הסתרה יעבדו אחר כך כמו לכל שולח.
  //  הקישור הוא ההרשאה של המספר — לקליטה וגם להודעות שחוזרות אליו.
  //  כתובות מייל (בן, 26/10): אותו דבר בדיוק, בנתיבים של המייל — המפתח הוא
  //  הכתובת עם פסיק במקום נקודה, ונשמרת הכתובת המפוענחת.
  const SENDER_ACTS = ['link-sender', 'unlink-sender', 'ignore-sender', 'unignore-sender'];
  const SENDER_CFG = {
    whatsapp: {
      valid: k => /^0\d{7,11}$/.test(k), decode: k => k, field: 'phone',
      seen: 'waMeta/sendersSeen/', link: 'waSenders/',
      msg: { badKey: 'מספר לא תקין', unknown: 'המספר עוד לא שלח הודעה — אין מה לקשר',
             notLinked: 'המספר לא מקושר', linked: 'המספר מקושר — נתק קודם' },
    },
    email: {
      valid: k => lgEmailKey(k.replace(/,/g, '.')) === k, decode: k => k.replace(/,/g, '.'), field: 'email',
      seen: 'waMeta/emailSendersSeen/', link: 'waMeta/emailSenders/',
      msg: { badKey: 'כתובת לא תקינה', unknown: 'הכתובת עוד לא שלחה מייל — אין מה לקשר',
             notLinked: 'הכתובת לא מקושרת', linked: 'הכתובת מקושרת — נתק קודם' },
    },
  };
  if (SENDER_CFG[chName] && SENDER_ACTS.includes(action)) {
    const cfg = SENDER_CFG[chName];
    if (typeof b.key !== 'string' || !b.key || b.key.length > 200 || !cfg.valid(b.key)) return { ok: false, code: 'bad-key', message: cfg.msg.badKey };
    const db = deps.db, t = deps.now || Date.now(), by = String(deps.by || '');
    const seenRef = cfg.seen + b.key, linkRef = cfg.link + b.key;
    let seen = (await db.ref(seenRef).once('value')).val();
    const manual = !seen && action === 'link-sender' && b.manual === true;
    if (!seen && !manual) return { ok: false, code: 'unknown-sender', message: cfg.msg.unknown };
    const cur = (await db.ref(linkRef).once('value')).val();
    //  הוספה ידנית של מה שכבר מקושר — לא מעבירים בשקט ללקוח אחר (נתק קודם)
    if (action === 'link-sender' && b.manual === true && cur && cur.customerId) return { ok: false, code: 'linked', message: cfg.msg.linked };

    if (action === 'unlink-sender') {
      if (!cur) return { ok: false, code: 'not-linked', message: cfg.msg.notLinked };
      await db.ref().update({ [linkRef]: null, [seenRef + '/unlinked']: { at: t, by, customerId: String(cur.customerId || '') } });
      return { ok: true, code: '', message: '' };
    }
    if (action === 'ignore-sender' || action === 'unignore-sender') {
      if (cur) return { ok: false, code: 'linked', message: cfg.msg.linked };
      await db.ref(seenRef + '/ignored').set(action === 'ignore-sender' ? { at: t, by } : null);
      return { ok: true, code: '', message: '' };
    }

    const cid = String(b.customerId || '').trim();
    const acc = cid && _keyOk(cid) ? (await db.ref('hashavshevetAccounts/' + cid).once('value')).val() : null;
    if (!acc) return { ok: false, code: 'unknown-customer', message: 'כרטיס הלקוח לא נמצא' };
    //  ⚠️ רק אחרי שהכרטיס נמצא — הוספה שנדחתה לא משאירה שורה
    if (manual) await db.ref(seenRef).transaction(cur => cur || { [cfg.field]: cfg.decode(b.key), count: 0, manual: { at: t, by } });
    await db.ref(linkRef).transaction(prevRaw => {
      const prev = prevRaw || {};
      return {
        [cfg.field]: cfg.decode(b.key), customerId: cid, customerName: String(acc.name || ''), linkedAt: t, linkedBy: by,
        audit: { ...(prev.audit || {}), [t + '_link']: { at: t, by, action: 'link', customerId: cid, from: prev.customerId || '' } },
      };
    });
    await db.ref(seenRef + '/ignored').set(null);
    return { ok: true, code: '', message: '' };
  }

  // ─── הזמנות מטקסט חופשי (בן, 26/10): אילו לקוחות מורשים ─────────────────
  //  לפי מפתח כרטיס. ההודעה נבדקת מול הרשימה ב-webhook; נכתב רק מכאן.
  if (chName === 'whatsapp' && (action === 'text-customer-add' || action === 'text-customer-remove')) {
    const db = deps.db, t = deps.now || Date.now(), by = String(deps.by || '');
    const cid = String(b.customerId || '').trim();
    const ref = 'waMeta/textCustomers/' + cid;
    if (action === 'text-customer-remove') {
      if (!cid || !_keyOk(cid) || !(await db.ref(ref).once('value')).val()) return { ok: false, code: 'not-enabled', message: 'הלקוח לא מוגדר' };
      await db.ref(ref).set(null);
      return { ok: true, code: '', message: '' };
    }
    const acc = cid && _keyOk(cid) ? (await db.ref('hashavshevetAccounts/' + cid).once('value')).val() : null;
    if (!acc) return { ok: false, code: 'unknown-customer', message: 'כרטיס הלקוח לא נמצא' };
    await db.ref(ref).set({ customerName: String(acc.name || ''), addedAt: t, addedBy: by });
    return { ok: true, code: '', message: '' };
  }

  // ─── חשבוניות לפרטי (בן, 2/11): החשבונית יוצאת למספר שבכרטיס, לא לקבוצה ───
  //  נקרא ב-resolveRecipientWa (רק חשבונית). כרטיס בלי טלפון — לא מאפשרים לסמן.
  if (chName === 'whatsapp' && (action === 'invoice-private-add' || action === 'invoice-private-remove')) {
    const db = deps.db, t = deps.now || Date.now(), by = String(deps.by || '');
    const cid = String(b.customerId || '').trim();
    const ref = 'waMeta/invoiceToPrivate/' + cid;
    if (action === 'invoice-private-remove') {
      if (!cid || !_keyOk(cid) || !(await db.ref(ref).once('value')).val()) return { ok: false, code: 'not-enabled', message: 'הלקוח לא מוגדר' };
      await db.ref(ref).set(null);
      return { ok: true, code: '', message: '' };
    }
    const acc = cid && _keyOk(cid) ? (await db.ref('hashavshevetAccounts/' + cid).once('value')).val() : null;
    if (!acc) return { ok: false, code: 'unknown-customer', message: 'כרטיס הלקוח לא נמצא' };
    if (!String(acc.phone || '').replace(/\D/g, '')) return { ok: false, code: 'no-phone', message: 'אין מספר טלפון בכרטיס הלקוח' };
    await db.ref(ref).set({ customerName: String(acc.name || ''), addedAt: t, addedBy: by });
    return { ok: true, code: '', message: '' };
  }

  // ─── הזמנה ידנית עם טלפון לעדכונים: רשומה מהימנה בצד השרת ───
  // ─── "חסרה תמונה" (הודעה עסקית של אגן, בן 6/12): נסה למשוך שוב / צרף תמונה ───
  //  רק על הזמנה שמסומנת waMissingImage. מחליף את הסקיצה בתמונה. api/_wa-tpl-image.js
  if (chName === 'whatsapp' && (action === 'tpl-retry' || action === 'tpl-attach')) {
    const db = deps.db, by = String(deps.by || '');
    const T = require('./_wa-tpl-image');
    const oid = String(b.orderId || '');
    const order = _keyOk(oid) ? (await db.ref('orders/' + oid).once('value')).val() : null;
    if (!order || !order.waMissingImage) return { ok: false, code: 'bad-order', message: 'ההזמנה לא נמצאה, או שכבר יש לה תמונה' };
    if (action === 'tpl-attach') {
      const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.dataUrl || ''));
      if (!m) return { ok: false, code: 'bad-image', message: 'הקובץ אינו תמונה' };
      const buf = Buffer.from(m[2], 'base64');
      const { sniffImage } = require('./_wa-image');
      const mime = sniffImage(buf);
      if (!mime || buf.length > T.IMG_MAX) return { ok: false, code: 'bad-image', message: 'הקובץ אינו תמונה או גדול מדי' };
      await T.lgWaTplApply(db, oid, buf, mime, 'attach', by, deps.now);
      return { ok: true, code: '', message: '' };
    }
    const key = lgWaInboundKey(String(order.waMessageId || ''));
    const entry = key ? (await db.ref('waInbound/' + key).once('value')).val() : null;
    if (!entry || !entry.chatId) return { ok: false, code: 'no-entry', message: 'ההודעה המקורית לא נמצאה' };
    const f = await T.lgWaTplFetch(entry, deps.fetchImpl || fetch);
    await T.lgWaTplProbeSave(db, key, { retry: { by, tries: f.tries, got: f.got ? f.got.how : '' },
      ...(f.gm ? { getMessage: f.gm } : {}) });
    if (!f.got) return { ok: false, code: 'not-found', message: 'וואטסאפ לא מסר את התמונה — צרף צילום מסך' };
    await T.lgWaTplApply(db, oid, f.got.bytes, f.got.mime, f.got.how, by, deps.now);
    return { ok: true, code: '', message: '' };
  }

  if (chName === 'whatsapp' && action === 'manual-order-set') {
    const db = deps.db, t = deps.now || Date.now(), by = String(deps.by || '');
    const M = require('./_manual-order');
    const oid = String(b.orderId || '');
    const order = _keyOk(oid) ? (await db.ref('orders/' + oid).once('value')).val() : null;
    if (!order || order.source !== 'manual') return { ok: false, code: 'bad-order', message: 'ההזמנה לא נמצאה או שאינה הזמנה ידנית' };
    const phone = M.lgManualPhone(b.phone);
    if (!phone) return { ok: false, code: 'bad-phone', message: 'מספר הטלפון לא תקין — צריך נייד שמתחיל ב-05' };
    const original = b.original == null || b.original === '' ? 'send' : b.original;
    if (original !== 'send' && original !== 'paper') return { ok: false, code: 'bad-original', message: 'צריך לבחור: לשלוח את המקור או נייר' };
    const cid = String(order.customerId || '');
    const acc = cid && _keyOk(cid) ? (await db.ref('hashavshevetAccounts/' + cid).once('value')).val() : null;
    if (!acc) return { ok: false, code: 'unknown-customer', message: 'כרטיס הלקוח לא נמצא' };
    const privateName = String(b.privateName || '').trim().slice(0, 80);
    if (cid === '99' && !privateName) return { ok: false, code: 'need-name', message: 'ללקוח מזדמן צריך לכתוב שם' };
    await db.ref('waMeta/manualOrders/' + oid).set({ phone, original, customerId: cid, privateName, at: t, by });
    return { ok: true, code: '', message: '' };
  }

  return { ok: false, code: 'bad-action', message: 'פעולה לא מוכרת' };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'method not allowed' }); return; }
  try {
    const { verifyAdmin } = require('./_verifyAdmin');
    const auth = await verifyAdmin(req);
    if (!auth.ok) { res.status(auth.status).json({ error: auth.error }); return; }

    const { getApps } = require('firebase-admin/app');
    const { getDatabase } = require('firebase-admin/database');
    // verifyAdmin כבר אתחל את האפליקציה עם הכתובת של הסביבה
    const db = getDatabase(getApps()[0]);

    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { body = {}; } }
    const r = await handleAdmin(body, { db, by: auth.phone });
    res.status(200).json(r);
  } catch (e) {
    console.error('wa-inbound-drain: unexpected', e && e.name);
    res.status(500).json({ error: 'internal error' });
  }
};
module.exports.handleAdmin = handleAdmin;
module.exports._emResult = _emResult;   // לבדיקות
module.exports._CHANNELS = CHANNELS;    // לבדיקות — להחליף process בכפיל
