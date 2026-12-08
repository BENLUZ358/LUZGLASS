'use strict';
//  Mirala — ספק תשלום (בן, 8/12). היום רק 'test': דף תשלום מדומה באתר עצמו.
//  ספק אמיתי (חברת סליקה) יממש את אותו ממשק: create(pending) → {url}; verify(req) → {pendingId, ok, amount}.
//  ⚠️ פרטי כרטיס לעולם לא עוברים בשרת שלנו — רק הפניה לדף של חברת הסליקה.

const PROVIDERS = {
  test: {
    name: 'test',
    create(pending) { return { url: '/mirala/pay-test.html?pid=' + encodeURIComponent(pending.pid) }; },
    //  בדף הבדיקה אין חברת סליקה: הסכום הוא סכום ההזמנה עצמה
    verify(req, pending) { const b = (req && req.body) || {}; return { pendingId: String(b.pid || ''), ok: b.ok === true, amount: pending ? pending.total : 0 }; },
  },
};

function lgMiralaProvider(name) { return PROVIDERS[name || process.env.MIRALA_PAY_PROVIDER || 'test'] || null; }

module.exports = { lgMiralaProvider };
