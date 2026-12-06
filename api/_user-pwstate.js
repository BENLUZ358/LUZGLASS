// ═══════════════════════════════════════════════════════════════════
//  /api/user-pwstate — האם הלקוח עדיין עם הסיסמה שקיבל מאיתנו (בן, 6/12:
//  "כל לקוח שלא שינה סיסמה בחיים — שיקפוץ לו חלון בפורטל").
//  rewrite אל wa-inbound?user=pwstate (מגבלת 12 הפונקציות).
//
//  הסיסמה חיה רק ב-Firebase Auth, ושם אין "מתי שונתה". מה שיש: tokensValidAfterTime
//  זז בכל החלפת סיסמה. לכן:
//    לא זז מאז שנוצר החשבון                → לא שינה מעולם
//    זז בדיוק כשבן לחץ "🔑 אפס" (pwResetAt) → הסיסמה = הטלפון, כמו בהתחלה
//    זז בזמן אחר                             → הלקוח בחר סיסמה בעצמו
//  רק קורא. רק לקוח (role client) — מנהל ועובד לא מקבלים את החלון.
// ═══════════════════════════════════════════════════════════════════

const SAME_MS = 60 * 1000;

function lgPwNeverChanged(rec, user) {
  const created = Date.parse(rec && rec.metadata && rec.metadata.creationTime) || 0;
  const valid = Date.parse(rec && rec.tokensValidAfterTime) || 0;
  if (!valid || !created || valid - created < SAME_MS) return true;
  const reset = Number(user && user.pwResetAt) || 0;
  if (reset && Math.abs(valid - reset) < SAME_MS) return true;
  return false;
}

//  deps = { db, auth, verify(req) → {ok,phone,role,status,error} }
async function lgUserPwState(req, deps) {
  const a = await deps.verify(req);
  if (!a.ok) return { status: a.status || 401, body: { ok: false, error: a.error || 'not allowed' } };
  if (a.role !== 'client') return { status: 200, body: { ok: true, ask: false } };
  const u = (await deps.db.ref('users/' + a.phone).once('value')).val() || {};
  let rec;
  try { rec = await deps.auth.getUserByEmail(a.phone + '@luzglass.local'); }
  catch (e) { return { status: 200, body: { ok: true, ask: false } }; }
  return { status: 200, body: { ok: true, ask: lgPwNeverChanged(rec, u) } };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT) return res.status(500).json({ ok: false, error: 'server not configured' });
    const { initializeApp, cert, getApps } = require('firebase-admin/app');
    const { getDatabase } = require('firebase-admin/database');
    const { getAuth } = require('firebase-admin/auth');
    const { lgDatabaseUrl } = require('./_env');
    const { verifyUser } = require('./_verifyAdmin');
    const app = getApps().length ? getApps()[0] : initializeApp({
      credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: lgDatabaseUrl() });
    const r = await lgUserPwState(req, { db: getDatabase(app), auth: getAuth(app), verify: verifyUser });
    return res.status(r.status).json(r.body);
  } catch (e) {
    console.error('user-pwstate: unexpected', e && e.name);
    return res.status(500).json({ ok: false, error: 'internal' });
  }
};
module.exports.lgUserPwState = lgUserPwState;
module.exports.lgPwNeverChanged = lgPwNeverChanged;
