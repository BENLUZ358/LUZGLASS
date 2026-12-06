// ═══════════════════════════════════════════════════════════════════
//  הודעה עסקית עם תמונה (אגן ברזל, בן 6/12): "הפירוט מצורף בתמונה".
//
//  וואטסאפ מעביר לנו את הטקסט של הודעת התבנית, והתמונה שבראש ההודעה לא
//  מתועדת ב-GREEN API. לא ידוע אם היא מגיעה בשדה כלשהו — ולכן:
//    1. בדיקה: ההודעה המלאה כמו שהגיעה נשמרת ב-waMeta/tplProbe/<key>, וכל
//       ניסיון משיכה נרשם שם (איך, הצליח/נכשל, למה). רק בשרת — בלי חוקים.
//    2. שלוש דרכים למשוך: קישור שנמצא בתוך ההודעה עצמה → downloadFile →
//       getMessage (וקישור מתוך התשובה שלו).
//    3. "🔄 נסה למשוך שוב" ו-"📷 צרף תמונה" בכרטיס "חסרה תמונה" בתור
//       (wa-inbound-drain: tpl-retry / tpl-attach) — מחליפים את הסקיצה בתמונה.
// ═══════════════════════════════════════════════════════════════════

const { sniffImage, stripJpegMeta } = require('./_wa-image');

const PROBE = 'waMeta/tplProbe';
const RAW_MAX = 30000;                   // תווים — מספיק לכל הודעת טקסט, חותך תמונה מוטבעת
const IMG_MAX = 8 * 1024 * 1024;

const _redact = s => {
  const tok = process.env.GREENAPI_TOKEN;
  return tok ? String(s).split(tok).join('***') : String(s);
};

//  כל קישור http(s) בכל עומק, וגם תמונה מוקטנת (jpegThumbnail) אם יש
function lgWaTplMedia(obj) {
  const urls = [], seen = new Set();
  let thumb = '';
  const walk = (v, k, d) => {
    if (d > 8 || v == null) return;
    if (typeof v === 'string') {
      if (/^https?:\/\//i.test(v) && !seen.has(v) && urls.length < 6) { seen.add(v); urls.push(v); }
      else if (/thumb/i.test(k || '') && v.length > 100 && !thumb) thumb = v.slice(0, 200000);
      return;
    }
    if (typeof v !== 'object') return;
    for (const [kk, vv] of Object.entries(v)) walk(vv, kk, d + 1);
  };
  walk(obj, '', 0);
  return { urls, thumb };
}

async function _get(url, fetchImpl) {
  const r = await fetchImpl(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) throw new Error('קובץ ריק');
  if (buf.length > IMG_MAX) throw new Error('גדול מדי');
  const mime = sniffImage(buf);
  if (!mime) throw new Error('לא תמונה (' + buf.length + ' בתים)');
  return { bytes: mime === 'image/jpeg' ? stripJpegMeta(buf) : buf, mime };
}

async function _green(method, body, fetchImpl) {
  const id = process.env.GREENAPI_ID_INSTANCE, tok = process.env.GREENAPI_TOKEN;
  if (!id || !tok) throw new Error('חסרים אישורי GREEN API');
  const r = await fetchImpl('https://api.green-api.com/waInstance' + id + '/' + method + '/' + tok, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const txt = typeof r.text === 'function' ? await r.text().catch(() => '')
    : JSON.stringify(await (r.json ? r.json().catch(() => null) : null));
  let j = null; try { j = JSON.parse(txt); } catch (_) {}
  if (!r.ok) throw new Error(method + ' HTTP ' + r.status + ' ' + _redact(txt).slice(0, 200));
  return { j, txt };
}

//  מנסה את כל הדרכים. מחזיר { got: {bytes,mime,how}|null, tries:[{how,ok,err}], gm }
async function lgWaTplFetch(entry, fetchImpl) {
  const tries = [];
  const attempt = async (how, fn) => {
    try { const g = await fn(); tries.push({ how, ok: true, err: '' }); return { ...g, how }; }
    catch (e) { tries.push({ how, ok: false, err: _redact(e && e.message || e).slice(0, 300) }); return null; }
  };
  const ids = { chatId: entry.chatId, idMessage: entry.idMessage };
  for (const [i, u] of (entry.tplUrls || []).entries()) {
    const g = await attempt('url' + (i + 1), () => _get(u, fetchImpl));
    if (g) return { got: g, tries, gm: '' };
  }
  let g = await attempt('downloadFile', async () => {
    const { j } = await _green('downloadFile', ids, fetchImpl);
    if (!j || !j.downloadUrl) throw new Error('downloadFile לא החזיר קישור');
    return _get(j.downloadUrl, fetchImpl);
  });
  if (g) return { got: g, tries, gm: '' };
  let gm = '';
  g = await attempt('getMessage', async () => {
    const { j, txt } = await _green('getMessage', ids, fetchImpl);
    gm = _redact(txt).slice(0, RAW_MAX);
    const m = lgWaTplMedia(j);
    if (!m.urls.length) throw new Error('getMessage בלי קישור לקובץ (סוג: ' + String(j && j.typeMessage || '?') + ')');
    let last = null;
    for (const u of m.urls) { try { return await _get(u, fetchImpl); } catch (e) { last = e; } }
    throw last;
  });
  return { got: g, tries, gm };
}

async function lgWaTplProbeSave(db, key, data) {
  try { await db.ref(PROBE + '/' + key).update({ ...data, at: Date.now() }); }
  catch (e) { console.warn('wa-tpl: probe save', e && e.name); }
}

//  מחליף את הסקיצה של הזמנת "חסרה תמונה" בתמונה האמיתית
async function lgWaTplApply(db, orderId, bytes, mime, how, by, now) {
  const t = now || Date.now();
  const o = (await db.ref('orders/' + orderId).once('value')).val() || {};
  const upd = {};
  upd['sketches/' + orderId] = 'data:' + mime + ';base64,' + bytes.toString('base64');
  const p = 'orders/' + orderId + '/';
  upd[p + 'waMissingImage'] = null;
  upd[p + 'waText'] = null;
  upd[p + 'waImageFixed'] = { at: t, how: String(how || ''), by: String(by || '') };
  upd[p + 'notes'] = String(o.notes || '').startsWith('חסרה תמונה:') ? '' : (o.notes || '');
  upd[p + 'files/f0'] = { name: how === 'attach' ? 'תמונה שצורפה ידנית' : 'תמונת ההודעה', type: mime };
  upd[p + 'updatedAt'] = t;
  await db.ref().update(upd);
}

module.exports = { lgWaTplMedia, lgWaTplFetch, lgWaTplProbeSave, lgWaTplApply, PROBE, RAW_MAX, IMG_MAX };
