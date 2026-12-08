'use strict';
//  Mirala — מעקב הזמנה בקישור פרטי וביטול עד החיתוך (בן, 8/12).
//  הקישור: /mirala/#status/<token> (24 תווים אקראיים). אין בתשובה טלפון / כתובת.
//  השלבים — השמות האמיתיים של LuzGlass (LG_STAGE_TO_STATUS ב-firebase-db.js):
//    0 התקבלה      '' / pending
//    1 בתור לייצור  chash / drafter (וכל שלב לא מוכר)
//    2 בייצור       opty / workday / chisum / graphic / paint
//    3 מוכנה        done ("מוכן לאיסוף") / delivery ("ממתין להובלה")
//    4 נאספה/יצאה   collected
//  ביטול: רק לפני OptyWay ('' / pending / chash / drafter) — מאותו רגע הזכוכית בדרך לחיתוך.
//  ההזמנה נמחקת (כמו ביטול של הסוכן), עותק מלא נשמר ב-waMeta/miralaCancels/<id>,
//  והחזר הכסף נרשם ב-waMeta/miralaRefunds/<id> — בן רואה אותו בלשונית 🛒 Mirala.
const STEP = { '': 0, pending: 0, chash: 1, drafter: 1, opty: 2, workday: 2, chisum: 2, graphic: 2, paint: 2, done: 3, delivery: 3, collected: 4 };
//  לפני השרטט בלבד (מועצה): בשרטט הטיוטה כבר יצאה אליו במייל
const CANCEL_OK = ['', 'pending', 'chash'];
//  גם בשלב מוקדם: זכוכית שכבר חוברה לאופטי-ווי / נחתכה, או הזמנה שנשלחה לחשבשבת — לא מבטלים לבד (סקירה I1, מועצה)
const _canCancel = o => !!o && CANCEL_OK.includes(String(o.stage || ''))
  && !(o.items || []).some(i => i && (i.optyJob || i.optyCut || i.optyAt))
  && !(o.hashavshevet && o.hashavshevet.sentAt);
const stepOf = st => (st in STEP ? STEP[st] : 1);
const tokOk = t => typeof t === 'string' && /^[A-Za-z0-9]{24}$/.test(t);

//  תאריך מוכן משוער: ימי עסקים (א'–ה') אחרי היום של התשלום, שעון ישראל → 'YYYY-MM-DD'
function lgMiralaEta(fromMs, days) {
  const d = new Date(new Date(fromMs).toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' }));
  let n = Math.max(0, Number(days) || 0);
  while (n > 0) { d.setDate(d.getDate() + 1); const wd = d.getDay(); if (wd !== 5 && wd !== 6) n--; }
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function _view(o, cancelled) {
  const m = o.mirala || {}, st = String(o.stage || '');
  return {
    num: m.num || '', name: String(o.privateName || '').split(' ')[0], total: m.total || 0, lead: m.lead || 0,
    paidAt: m.paidAt || 0, eta: m.paidAt ? lgMiralaEta(m.paidAt, m.lead) : '', ship: (m.ship || {}).kind === 'pickup' ? 'pickup' : 'delivery',
    stageStep: cancelled ? 0 : stepOf(st), canCancel: !cancelled && _canCancel(o), cancelled: !!cancelled,
    items: (o.items || []).map(i => i && i.miralaOpts).filter(Boolean),
  };
}

async function _find(db, token) {
  if (!tokOk(token)) return null;
  const id = (await db.ref('waMeta/miralaToken/' + token).once('value')).val();
  if (!id || typeof id !== 'string') return null;
  const o = (await db.ref('orders/' + id).once('value')).val();
  if (o && o.mirala && o.mirala.token === token) return { id, o, cancelled: false };
  const c = (await db.ref('waMeta/miralaCancels/' + id).once('value')).val();
  if (c && c.order && c.order.mirala && c.order.mirala.token === token) return { id, o: c.order, cancelled: true };
  return null;
}

async function handleMiralaStatus(req, ctx) {
  const db = ctx.db, a = String(req.query.a || '');
  const token = String((a === 'cancel' ? (req.body || {}).t : req.query.t) || '');
  const f = await _find(db, token);
  if (!f) return { status: 404, body: { error: 'ההזמנה לא נמצאה' } };
  if (a === 'status') return { status: 200, body: _view(f.o, f.cancelled) };
  if (req.method !== 'POST') return { status: 404, body: { error: 'לא נמצא' } };
  if (f.cancelled) return { status: 409, body: { error: 'ההזמנה כבר בוטלה' } };

  const late = { status: 409, body: { error: 'ההזמנה כבר בעבודה ואי אפשר לבטל לבד. כתבו לנו בוואטסאפ.' } };
  if (!_canCancel(f.o)) return late;
  //  קודם העותק (סקירה I2): נפילה באמצע משאירה את ההזמנה + עותק "לא מאושר" — לא הזמנה שנעלמה
  const now = ctx.now(), ref = db.ref('orders/' + f.id), cref = db.ref('waMeta/miralaCancels/' + f.id);
  await cref.set({ order: f.o, at: now, confirmed: false });
  //  בדיקה ומחיקה באותה טרנזקציה — הזמנה שירדה ל-OptyWay רגע לפני לא תימחק
  let taken = null;
  const tx = await ref.transaction(cur => {
    taken = null;
    if (cur === null) return null;
    if (!cur.mirala || cur.mirala.token !== token || !_canCancel(cur)) return;
    taken = cur; return null;
  });
  if (!tx.committed || !taken) { await cref.remove(); return late; }
  const m = taken.mirala, hs = taken.hashavshevet;
  await db.ref().update({
    ['waMeta/miralaCancels/' + f.id]: { order: taken, at: now, confirmed: true },
    ['waMeta/miralaPending/' + (m.pid || '_') + '/status']: 'cancelled',
    ['waMeta/miralaRefunds/' + f.id]: { amount: m.total, num: m.num, orderNum: taken.orderNum || '', name: taken.privateName || '', phone: (taken.manualNotify || {}).phone || '',
      paidAt: m.paidAt || 0, pid: m.pid || '', at: now, done: false, hsSent: !!(hs && hs.sentAt && !hs.simulated) },
  });
  try {
    const { lgWaEnqueue } = require('./_wa-outbox');
    const { lgMiralaMsg } = require('./_mirala-msg');
    //  ההזמנה נמחקה — ההודעה הולכת ישר לטלפון (kind mirala-direct, ר' _wa-drain-core)
    await lgWaEnqueue(db, { kind: 'mirala', to: (taken.manualNotify || {}).phone || '', clientName: taken.privateName || '', orderNums: [taken.orderNum || ''],
      sketchNames: [taken.sketchName || ''], orderIds: [f.id], queuedBy: 'mirala', phoneSource: 'mirala', accountKey: '99',
      extraLines: lgMiralaMsg('cancelled', taken).split('\n'), keySuffix: 'cancelled' });
  } catch (e) { console.error('mirala: cancel message not queued', e && e.name); }
  return { status: 200, body: _view(taken, true) };
}

module.exports = { handleMiralaStatus, lgMiralaEta, MIRALA_STEP: STEP };
