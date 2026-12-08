'use strict';
//  Mirala — נוסח הודעות הוואטסאפ ללקוח פרטי (בן, 8/12). בלי "סקיצה" ובלי מספרי מערכת פנימיים.
//  opts.pickupAddr — כתובת ושעות איסוף מהלשונית 🛒 (meta/mirala/settings/pickupAddr)
const BASE = () => String(process.env.MIRALA_HOST || 'https://luzglass.vercel.app').replace(/\/$/, '');
const link = o => BASE() + '/mirala/#status/' + ((o && o.mirala && o.mirala.token) || '');
const ils = n => '₪' + Math.round(Number(n) || 0).toLocaleString('en-US');

function lgMiralaMsg(kind, order, opts) {
  const o = opts || {};
  const name = String((order && (order.privateName || order.orderClient)) || '').split(' ')[0] || 'שלום';
  const m = (order && order.mirala) || {};
  const pickup = (m.ship || {}).kind === 'pickup';
  if (kind === 'received') {
    return [`היי ${name}, תודה שהזמנת ב-Mirala!`, '',
      `ההזמנה ${m.num || ''} התקבלה והתשלום אושר.`,
      `מוכן תוך ${m.lead || ''} ימי עסקים${pickup ? '' : ', ואז נתאם איתך משלוח'} — נעדכן כאן בכל שלב.`, '',
      'לא בטוח/ה במידה? אפשר לשלוח כאן תמונה של הקיר עם מטר, ונבדוק לפני שחותכים.', '',
      `מעקב וביטול: ${link(order)}`, '', 'Mirala'].join('\n');
  }
  if (kind === 'ready') {
    const addr = String(o.pickupAddr || '').trim();
    return [`היי ${name},`, '',
      `ההזמנה ${m.num || ''} ${pickup ? 'מוכנה לאיסוף!' : 'מוכנה!'}`,
      pickup ? (addr ? 'איסוף: ' + addr : 'נשלח כאן כתובת ושעות איסוף.') : 'נתאם איתך כאן את המשלוח.', '',
      `מעקב: ${link(order)}`, '', 'Mirala'].join('\n');
  }
  if (kind === 'cancelled') {
    return [`היי ${name},`, '',
      `ההזמנה ${m.num || ''} בוטלה כמו שביקשת.`,
      `הכסף (${ils(m.total)}) יחזור לכרטיס שבו שילמת, בדרך כלל תוך כמה ימי עסקים.`, '', 'Mirala'].join('\n');
  }
  return '';
}

module.exports = { lgMiralaMsg, lgMiralaStatusLink: link };
