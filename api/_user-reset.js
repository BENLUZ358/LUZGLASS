// ═══════════════════════════════════════════════════════════════════
//  /api/user-reset — איפוס סיסמה של לקוח למספר הטלפון שלו (בן, 30/11).
//  rewrite אל wa-inbound?user=reset (מגבלת 12 הפונקציות).
//  מנהל בלבד. רק משתמש עם role 'client' — לא מנהל ולא צוות.
//  הסיסמה החדשה = הטלפון (כמו ברירת המחדל ב"צור התחברות").
// ═══════════════════════════════════════════════════════════════════

const _digits = s => String(s || '').replace(/\D/g, '');

//  הלוגיקה — נפרדת מה-handler כדי שאפשר לבדוק אותה בלי Firebase אמיתי.
//  deps = { db, auth (firebase-admin auth), verify(req) → {ok,phone,status,error}, now() }
async function lgUserReset(req, deps) {
  const a = await deps.verify(req);
  if (!a.ok) return { status: a.status || 401, body: { ok: false, error: a.error || 'not allowed' } };
  if (req.method !== 'POST') return { status: 405, body: { ok: false, error: 'POST only' } };
  const body = (req.body && typeof req.body === 'object') ? req.body : {};
  const phone = _digits(body.phone);
  if (!/^0\d{8,9}$/.test(phone)) return { status: 400, body: { ok: false, error: 'מספר טלפון לא תקין' } };

  const u = (await deps.db.ref('users/' + phone).once('value')).val();
  if (!u) return { status: 404, body: { ok: false, error: 'אין משתמש עם הטלפון הזה' } };
  if (u.role !== 'client') return { status: 403, body: { ok: false, error: 'אפשר לאפס רק לקוח, לא מנהל או עובד' } };

  let rec;
  try { rec = await deps.auth.getUserByEmail(phone + '@luzglass.local'); }
  catch (e) {
    if (e && e.code === 'auth/user-not-found') return { status: 404, body: { ok: false, error: 'אין חשבון התחברות ללקוח הזה — צור התחברות' } };
    throw e;
  }
  await deps.auth.updateUser(rec.uid, { password: phone, disabled: false });
  const now = deps.now();
  await deps.db.ref('users/' + phone).update({ pwResetAt: now, pwResetBy: String(a.phone || '') });
  return { status: 200, body: { ok: true, username: phone } };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT) return res.status(500).json({ ok: false, error: 'server not configured' });
    const { initializeApp, cert, getApps } = require('firebase-admin/app');
    const { getDatabase } = require('firebase-admin/database');
    const { getAuth } = require('firebase-admin/auth');
    const { lgDatabaseUrl } = require('./_env');
    const { verifyAdmin } = require('./_verifyAdmin');
    const app = getApps().length ? getApps()[0] : initializeApp({
      credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: lgDatabaseUrl() });
    const r = await lgUserReset(req, { db: getDatabase(app), auth: getAuth(app), verify: verifyAdmin, now: Date.now });
    return res.status(r.status).json(r.body);
  } catch (e) {
    console.error('user-reset: unexpected', e && e.name);
    return res.status(500).json({ ok: false, error: 'internal' });
  }
};
module.exports.lgUserReset = lgUserReset;
