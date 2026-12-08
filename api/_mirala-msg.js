'use strict';
//  Mirala — נוסח הודעות הוואטסאפ ללקוח פרטי (בן, 8/12). בלי "סקיצה" ובלי מספרי מערכת פנימיים.
const BASE = () => String(process.env.MIRALA_HOST || 'https://luzglass.vercel.app').replace(/\/$/, '');
const link = o => BASE() + '/mirala/#status/' + ((o && o.mirala && o.mirala.token) || '');

function lgMiralaMsg(kind, order) {
  const name = String((order && (order.privateName || order.orderClient)) || '').split(' ')[0] || 'שלום';
  const m = (order && order.mirala) || {};
  if (kind === 'received') {
    return `היי ${name}, תודה שהזמנת ב-Mirala!\n\nההזמנה ${m.num || ''} התקבלה והתשלום אושר.\nמוכן תוך ${m.lead || ''} ימי עסקים — נעדכן כאן בכל שלב.\n\nלא בטוחים במידה? שלחו כאן תמונה של הקיר עם מטר, ונבדוק לפני שחותכים.\n\nמעקב וביטול: ${link(order)}\n\nMirala`;
  }
  if (kind === 'ready') {
    const pickup = (m.ship || {}).kind === 'pickup';
    return `היי ${name},

ההזמנה ${m.num || ''} ${pickup ? 'מוכנה לאיסוף!' : 'מוכנה!'}
${pickup ? 'נשלח כאן כתובת ושעות איסוף.' : 'נתאם איתך כאן את המשלוח.'}

מעקב: ${link(order)}

Mirala`;
  }
  if (kind === 'cancelled') {
    return `היי ${name},

ההזמנה ${m.num || ''} בוטלה כמו שביקשת.
הכסף (${'₪' + Math.round(m.total || 0)}) יחזור לכרטיס שבו שילמת.

Mirala`;
  }
  return '';
}

module.exports = { lgMiralaMsg, lgMiralaStatusLink: link };
