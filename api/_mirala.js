'use strict';
//  ════════════════════════════════════════════════════════════════════════
//  Mirala — השרת של אתר הלקוחות הפרטיים (בן, 8/12). /api/mirala → wa-inbound?mirala=1
//  a=catalog  GET   מחירים והגדרות (בלי קוד התצוגה) + זכוכית לשולחן מהקטלוג. אתר סגור → {on:false}
//  a=checkout POST  בודק ומחשב מחדש בשרת → waMeta/miralaPending/<pid> → קישור לדף התשלום
//  a=paytest  POST  דף התשלום המדומה (רק ספק 'test')
//  a=paid     POST  אישור מחברת הסליקה (ספק אמיתי — בעתיד)
//  a=status / a=cancel — ב-_mirala-status.js
//  ⚠️ המחיר שנגבה מחושב כאן תמיד — מה שהדפדפן שולח הוא רק "מה הלקוח ראה".
//  ⚠️ סוגי הזכוכית: רק מק"טים שקיימים ב-skuCatalog — שום שם או קוד לא מומצא כאן.
//  ההזמנה נוצרת כהזמנה ידנית (source:'manual', כרטיס 99) — כך "מוכן", החשבונית
//  והשורה בחשבשבת עובדים בדיוק כמו בהזמנה ידנית של בן. order.mirala מסמן שהיא מהאתר.
//  ════════════════════════════════════════════════════════════════════════
const crypto = require('crypto');
const { miralaCartCheck, miralaPrice, miralaQuoteId } = require('../mirala-core.js');
const { lgManualPhone } = require('./_manual-order');
const { lgMiralaProvider } = require('./_mirala-pay');

const rnd = n => crypto.randomBytes(n).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, n);
const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const idOk = s => typeof s === 'string' && /^[A-Za-z0-9]{6,40}$/.test(s);

async function _load(db) {
  const [m, cat] = await Promise.all([db.ref('meta/mirala').once('value'), db.ref('skuCatalog').once('value')]);
  const v = m.val() || {};
  const list = Object.values(cat.val() || {}).filter(e => e && e.code);
  return { prices: v.prices || {}, settings: v.settings || {}, catalog: list };
}
const _preview = (s, q) => !!s.previewKey && String((q && q.preview) || '') === String(s.previewKey);
const _isOn = (s, q) => !!s.on || (!!s.previewKey && String((q && q.preview) || '') === String(s.previewKey));
const _names = catalog => Object.fromEntries(catalog.map(e => [e.code, String(e.name || e.code)]));

//  זכוכית לשולחן = מה שבן סימן בלשונית, שקיים בקטלוג, פעיל, לא גלינה, ויש לו מחיר
function _tblGlass(L) {
  const on = L.settings.tblSkus || {}, P = L.prices.tbl || {};
  return L.catalog.filter(e => on[e.code] && e.active !== false && e.kind !== 'hardware' && !/גלינה/.test(e.name || '') && P[e.code] && (P[e.code].plain || P[e.code].temp))
    .map(e => { const m = /^(\d{1,2})/.exec(e.code); return { sku: e.code, nm: String(e.name || e.code), mm: m ? Number(m[1]) : null }; });
}

//  מק"ט המראה מהקטלוג: עגולה → <עובי>MIRR, צורה → <עובי>MIRS, אחרת המק"ט שבן בחר לעובי (מלבן מלוטש)
function lgMiralaMirSku(it, settings, catalog) {
  const has = new Set(catalog.filter(e => e.active !== false).map(e => e.code)), t = Number(it.thick);
  const base = String((settings.mirSku || {})[t] || '');
  if (it.shape === 'round' && has.has(t + 'MIRR')) return t + 'MIRR';
  if (it.shape !== 'rect' && has.has(t + 'MIRS')) return t + 'MIRS';
  return base;
}

//  זכוכית לשולחן: בקטלוג החיסום הוא חלק מהמק"ט (10SM מלוטש, 10SMH מחוסם). ההזמנה יוצאת
//  במק"ט האמיתי של מה שנבחר — אם קיים בקטלוג; אחרת המק"ט שבן סימן נשאר.
function lgMiralaTblSku(it, catalog) {
  const has = new Set(catalog.filter(e => e.active !== false).map(e => e.code)), sku = String(it.sku || '');
  if (it.temp && /M$/.test(sku) && has.has(sku + 'H')) return sku + 'H';
  if (!it.temp && /MH$/.test(sku) && has.has(sku.slice(0, -1))) return sku.slice(0, -1);
  return sku;
}

async function catalog(db, q) {
  const L = await _load(db);
  if (!_isOn(L.settings, q)) return { status: 200, body: { on: false } };
  const s = Object.assign({}, L.settings); delete s.previewKey; delete s.tblSkus;
  return { status: 200, body: { on: true, prices: L.prices, settings: s, tblGlass: _tblGlass(L), wa: String(s.wa || process.env.MIRALA_WA_NUMBER || '').replace(/\D/g, '') } };
}

async function checkout(db, req, ctx) {
  const L = await _load(db), b = req.body || {};
  if (!_isOn(L.settings, req.query)) return { status: 403, body: { error: 'האתר עוד לא פתוח להזמנות' } };
  //  תשלום בדיקה (בלי חברת סליקה) — רק עם קוד התצוגה. אחרת כל אחד היה "משלם" בלחיצה (סקירה I3)
  if (ctx.provider === 'test' && !_preview(L.settings, req.query)) return { status: 403, body: { error: 'התשלום באתר עוד לא פתוח' } };
  const c = b.customer || {}, name = str(c.name, 60), phone = lgManualPhone(c.phone), email = str(c.email, 120);
  if (name.length < 2) return { status: 400, body: { error: 'צריך שם' } };
  if (!phone) return { status: 400, body: { error: 'צריך מספר נייד תקין' } };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: 400, body: { error: 'כתובת המייל לא תקינה' } };
  const biz = c.biz && str(c.biz.name, 80) ? { name: str(c.biz.name, 80), id: String(c.biz.id || '').replace(/\D/g, '').slice(0, 9) } : null;
  if (biz && biz.id.length !== 9) return { status: 400, body: { error: 'ח.פ צריך 9 ספרות' } };
  const sh = b.ship || {}, ship = { kind: sh.kind === 'pickup' ? 'pickup' : 'delivery', city: str(sh.city, 40), street: str(sh.street, 80), floor: str(sh.floor, 10), lift: str(sh.lift, 10) };
  if (ship.kind === 'delivery' && (!ship.city || !ship.street)) return { status: 400, body: { error: 'צריך עיר ורחוב למשלוח' } };
  //  זכוכית לשולחן — רק מה שמוצג באתר
  const allowed = new Set(_tblGlass(L).map(g => g.sku));
  const cart = (Array.isArray(b.cart) ? b.cart : []).slice(0, 31).map(x => {
    const it = x && typeof x === 'object' ? x : {};
    return it.type === 'tbl'
      ? { type: 'tbl', sku: allowed.has(String(it.sku)) ? String(it.sku) : '', lac: str(it.lac, 30), shape: String(it.shape || ''), w: it.w, h: it.h, corners: it.corners === true, temp: it.temp === true, under: it.under === 'top' ? 'top' : 'legs', install: false }
      : { type: String(it.type || ''), shape: String(it.shape || ''), w: it.w, h: it.h, thick: Number(it.thick), hang: String(it.hang || ''), led: it.led === true, ledColor: str(it.ledColor, 10), power: str(it.power, 4), install: it.install === true, flip: it.flip === true };
  });
  //  ערכים מזויפים (סקירה I5): צורה/תליה/מתחת — רק מהרשימות הסגורות
  const MIR_SH = new Set(require('../mirala-core.js').MIRALA_SHAPES.map(x => x.id)), TBL_SH = new Set(['rect', 'oval', 'round']);
  for (const it of cart) {
    if (it.type === 'mir' && (!MIR_SH.has(it.shape) || !['glue', 'float'].includes(it.hang))) return { status: 400, body: { error: 'אחד הפריטים בסל לא תקין — הסירו אותו והוסיפו מחדש' } };
    if (it.type === 'tbl' && !TBL_SH.has(it.shape)) return { status: 400, body: { error: 'אחד הפריטים בסל לא תקין — הסירו אותו והוסיפו מחדש' } };
  }
  const cc = miralaCartCheck(cart, ship, L.prices, L.settings);
  if (!cc.ok) return { status: 400, body: { error: cc.errors[0] } };
  for (const it of cc.items) if (it.type === 'mir' && !lgMiralaMirSku(it, L.settings, L.catalog)) return { status: 400, body: { error: 'המראה הזאת עוד לא זמינה' } };
  if (Math.round(Number(b.seen_total)) !== Math.round(cc.total)) return { status: 409, body: { error: 'המחיר התעדכן', newTotal: cc.total, total: cc.total } };
  //  פירוק המחיר לכל חלק (מראה/צפה/לד/הרכבה) — לחשבונית שנעשית ביד (מועצה, 9/12). השורה האחרונה סוגרת עיגול
  for (const it of cc.items) {
    const pl = (miralaPrice(it, L.prices, L.settings) || { lines: [] }).lines.map(l => ({ key: l.key, label: l.label, amount: Math.round(l.amount) }));
    if (pl.length) pl[pl.length - 1].amount += it.price - pl.reduce((t, l) => t + l.amount, 0);
    it.priceLines = pl;
  }
  const pid = rnd(16), token = rnd(24), now = ctx.now();
  const pending = { pid, cart: cc.items, ship, shipPrice: cc.shipPrice, customer: { name, phone, email, biz }, total: cc.total, lead: cc.lead, at: now, token, status: 'open', provider: ctx.provider };
  await db.ref('waMeta/miralaPending/' + pid).set(pending);
  const pay = lgMiralaProvider(ctx.provider);
  return { status: 200, body: { pid, payUrl: pay.create(pending).url } };
}

//  התשלום עבר: פעם אחת בלבד (טרנזקציה על הרשומה), ואז ההזמנה עצמה — גם היא רק אם עוד אין
async function lgMiralaFinalize(db, pid, amount, ctx) {
  if (!idOk(pid)) return { status: 404, body: { error: 'לא נמצא' } };
  const ref = db.ref('waMeta/miralaPending/' + pid);
  const orderId = 'mrl_' + pid;
  const tx = await ref.transaction(cur => {
    if (cur === null) return null;                                    // קריאה ראשונה מהמטמון — ממשיכים
    if (cur.status === 'paid' || cur.status === 'cancelled') return;  // כבר שולם / בוטל — לא נוגעים
    if (cur.status !== 'open') return;
    if (Math.round(Number(amount)) !== Math.round(cur.total)) return; // סכום לא תואם
    return Object.assign({}, cur, { status: 'paid', paidAt: ctx.now(), orderId });
  });
  const p = (await ref.once('value')).val();
  if (!p) return { status: 404, body: { error: 'לא נמצא' } };
  //  בוטלה כבר (סקירה C1): אישור תשלום חוזר לא מחזיר את ההזמנה ללוח
  if (p.status === 'cancelled' || (p.orderId && (await db.ref('waMeta/miralaCancels/' + p.orderId).once('value')).val()))
    return { status: 200, body: { orderId: p.orderId, redirect: '/mirala/#status/' + p.token, created: false } };
  if (p.status !== 'paid') return { status: 409, body: { error: 'התשלום לא אושר' } };
  if (!(await db.ref('orders/' + p.orderId).once('value')).val()) await _createOrder(db, p, ctx);
  return { status: 200, body: { orderId: p.orderId, redirect: '/mirala/#status/' + p.token, created: tx.committed } };
}

async function _createOrder(db, p, ctx) {
  const L = await _load(db), names = _names(L.catalog), now = ctx.now(), id = p.orderId;
  const cnt = await db.ref('meta/orderCounter').transaction(cur => Math.max(cur || 0, 999) + 1);
  const orderNum = 'L' + cnt.snapshot.val();
  const num = 'M-' + orderNum.slice(1);
  const items = p.cart.map(it => {
    const sku = it.type === 'mir' ? lgMiralaMirSku(it, L.settings, L.catalog) : lgMiralaTblSku(it, L.catalog);
    const mm = it.type === 'mir' ? it.thick : (/^(\d{1,2})/.exec(sku) || [])[1];
    //  פירוק המחיר — נקבע בקופה (סקירה 9/12: מחירון ששונה לפני התשלום לא משנה אותו)
    const pl = it.priceLines || []; it = Object.assign({}, it); delete it.priceLines;
    return { name: names[sku] || sku, sku, w: Math.round(it.w * 10), h: Math.round(it.h * 10), mm: Number(mm) || '', quantity: 1,
      chisum: it.type === 'tbl' && !!it.temp, litush: true, price: it.price, priceLines: pl, quote: miralaQuoteId([it]), miralaOpts: it };
  });
  const S = require('./_mirala-sketch');
  const rows = p.cart.map((it, i) => S.lgMiralaSketchRow(Object.assign({}, it, { sku: items[i].sku }), names));
  let sketch = '';
  try { sketch = await (ctx.sketch || S.lgMiralaSketch)({ title: 'Mirala ' + num + ' · ' + p.customer.name,
    sub: (p.ship.kind === 'pickup' ? 'איסוף עצמי' : 'משלוח: ' + p.ship.city + ', ' + p.ship.street) + ' · ' + p.customer.phone }, rows); }
  catch (e) { sketch = ''; console.error('mirala: sketch failed', e && e.name); }
  const tz = { timeZone: 'Asia/Jerusalem' }, when = new Date(now), name = p.customer.name;
  const order = {
    id, orderNum, source: 'manual', stage: '', status: 'ממתין לאישור', paymentStatus: 'paid',
    customerId: '99', orderClient: name, client: name, businessName: name, priceClient: 'Mirala', privateName: name,
    sketchName: 'Mirala ' + num, items, hasSketch: !!sketch, read: false,
    //  משלוח → לקוח הובלות: אחרי הייצור ההזמנה עוברת ל"ממתין להובלה" ולא ל"מוכן לאיסוף" (מועצה)
    deliveryClient: p.ship.kind === 'delivery',
    notes: [p.ship.kind === 'pickup' ? 'איסוף עצמי' : `משלוח: ${p.ship.city}, ${p.ship.street}${p.ship.floor ? ', קומה ' + p.ship.floor : ''}${p.ship.lift ? ', מעלית: ' + p.ship.lift : ''}`,
      p.customer.biz ? `חשבונית לעסק: ${p.customer.biz.name} ח.פ ${p.customer.biz.id}` : '', p.customer.email ? 'מייל: ' + p.customer.email : ''].filter(Boolean).join(' · '),
    manualNotify: { phone: p.customer.phone, original: 'send' },
    mirala: { pid: p.pid, token: p.token, num, quote: p.cart.map(it => miralaQuoteId([it])).join(', '), total: p.total, shipPrice: p.shipPrice || 0, ship: p.ship, lead: p.lead, paidAt: p.paidAt, email: p.customer.email || '', biz: p.customer.biz || null },
    date: when.toLocaleDateString('he-IL', tz), time: when.toLocaleTimeString('he-IL', Object.assign({}, tz, { hour: '2-digit', minute: '2-digit' })),
    createdAt: now, updatedAt: now,
  };
  //  רק אם עוד אין הזמנה במזהה הזה (שתי קריאות במקביל — השנייה לא דורסת)
  const w = await db.ref('orders/' + id).transaction(cur => (cur === null ? order : undefined));
  if (!w.committed) return;
  await db.ref().update({
    ...(sketch ? { ['sketches/' + id]: sketch } : { ['waMeta/miralaErrors/' + id]: { at: now, what: 'הציור של ההזמנה לא נוצר — לצייר ביד', orderNum } }),
    ['waMeta/manualOrders/' + id]: { phone: p.customer.phone, original: 'send', customerId: '99', privateName: name, at: now, by: 'mirala' },
    ['waMeta/miralaToken/' + p.token]: id,
  });
  try {
    const { lgWaEnqueue } = require('./_wa-outbox');
    const { lgMiralaMsg } = require('./_mirala-msg');
    await lgWaEnqueue(db, { kind: 'mirala', to: p.customer.phone, clientName: name, orderNums: [orderNum], sketchNames: [order.sketchName], orderIds: [id],
      queuedBy: 'mirala', phoneSource: 'mirala', accountKey: '99', extraLines: lgMiralaMsg('received', order).split('\n'), keySuffix: 'received' });
  } catch (e) { console.error('mirala: received message not queued', e && e.name); }
}

async function handleMirala(req, ctx) {
  const db = ctx.db, a = String((req.query && req.query.a) || ''), post = req.method === 'POST';
  if (a === 'catalog') return catalog(db, req.query);
  if (a === 'checkout' && post) return checkout(db, req, ctx);
  if (a === 'paytest' && post) {
    if (ctx.provider !== 'test') return { status: 404, body: { error: 'לא נמצא' } };
    const pid = String((req.body || {}).pid || '');
    if (!idOk(pid)) return { status: 404, body: { error: 'לא נמצא' } };
    const p = (await db.ref('waMeta/miralaPending/' + pid).once('value')).val();
    if (!p) return { status: 404, body: { error: 'לא נמצא' } };
    if ((req.body || {}).ok !== true) return { status: 200, body: { redirect: '/mirala/#checkout' } };
    return lgMiralaFinalize(db, pid, lgMiralaProvider('test').verify(req, p).amount, ctx);
  }
  if (a === 'paid' && post) {
    const pay = lgMiralaProvider(ctx.provider);
    if (!pay || pay.name === 'test') return { status: 404, body: { error: 'לא נמצא' } };
    const v = await pay.verify(req);
    if (!v || !v.ok) return { status: 400, body: { error: 'לא אושר' } };
    return lgMiralaFinalize(db, v.pendingId, v.amount, ctx);
  }
  if (a === 'status' || a === 'cancel') {
    try { return await require('./_mirala-status').handleMiralaStatus(req, ctx); } catch (e) { if (e && e.code === 'MODULE_NOT_FOUND') return { status: 404, body: { error: 'לא נמצא' } }; throw e; }
  }
  return { status: 404, body: { error: 'לא נמצא' } };
}

//  Vercel — דרך wa-inbound (מגבלת 12 הפונקציות)
async function route(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT) return res.status(500).json({ error: 'not configured' });
    const { initializeApp, cert, getApps } = require('firebase-admin/app');
    const { getDatabase } = require('firebase-admin/database');
    const { lgDatabaseUrl } = require('./_env');
    const app = getApps().length ? getApps()[0] : initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: lgDatabaseUrl() });
    if (req.method === 'POST' && typeof req.body === 'string') { try { req.body = JSON.parse(req.body); } catch (e) { req.body = {}; } }
    const r = await handleMirala(req, { db: getDatabase(app), now: () => Date.now(), provider: process.env.MIRALA_PAY_PROVIDER || 'test' });
    return res.status(r.status).json(r.body);
  } catch (e) {
    console.error('mirala: unexpected', e && e.name);
    return res.status(500).json({ error: 'משהו השתבש. נסו שוב.' });
  }
}

module.exports = route;
module.exports.handleMirala = handleMirala;
module.exports.lgMiralaFinalize = lgMiralaFinalize;
module.exports.lgMiralaMirSku = lgMiralaMirSku;
module.exports.lgMiralaTblSku = lgMiralaTblSku;
module.exports.lgMiralaEta = (...a) => require('./_mirala-status').lgMiralaEta(...a);
