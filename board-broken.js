//  "💥 שבר" מחלון ההזמנה בלוח (בן, 2/12): "אני רוצה אופציה להגדיר פריט מהזמנה מסוימת כשבר
//  ושהוא יגיע ישר לתחנת הבדיקה" — ליד כל פריט, וחלון שאומר מה הולך לקרות.
//  כותב בדיוק מה ש-"💥 שבר" ביום העבודה כותב (wdMarkBroken): brokenChisum/<פריט> עם redoAt.
//  פונקציות טהורות בלבד; admin.html מחבר אותן ל-Firebase.

const _bbEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _bbItems = o => (Array.isArray(o && o.items) ? o.items : Object.values((o && o.items) || {}));

//  לפני שנחתך אין מה לשבור
function lgBoardCanBreak(o) {
  return !['', 'pending', 'chash', 'drafter'].includes(String((o && o.stage) || ''));
}
//  שבר פתוח (עוד לא חזר) על הפריט — לא רושמים פעמיים
function lgBoardBrokenOpen(o, idx) {
  const b = (o && o.brokenChisum) || {};
  const v = b[idx];
  return !!(v && !v.returnedAt);
}
//  מה נכתב. בהזמנה שבחיסום: הסימון "הגיע" יורד והזכוכית נסגרת מהדוח — כמו ביום העבודה
function lgBoardBrokenPatch(o, idx, now) {
  const patch = { ['brokenChisum/' + idx]: { at: now, track: 'chisum', manual: true, redoAt: now } };
  if (o && o.stage === 'chisum') {
    patch['chisumArrivedIdxs/' + idx] = null;
    patch['chisumClosedIdxs/' + idx] = true;
  }
  return patch;
}
function lgBoardBrokenDialogHtml(o, idx) {
  const it = _bbItems(o)[idx] || {};
  const dims = it.w && it.h ? it.w + '×' + it.h : '';
  const head = [o.orderClient, o.sketchName, o.orderNum].filter(Boolean).map(_bbEsc).join(' · ');
  const item = ['פריט ' + (idx + 1) + (dims ? ' — <span dir="ltr">' + dims + '</span>' : ''),
    _bbEsc(it.name || ''), it.optyShape ? 'צורה ' + _bbEsc(it.optyShape) : ''].filter(Boolean).join(' · ');
  const lines = [
    'הזכוכית תירשם כשבורה',
    'היא תופיע מיד בתחנת הבדיקה תחת "💥 שבר", עד שתלחץ שם "✓ נבדק"',
    'אחרי הבדיקה מכניסים אותה לדוח ידנית באופטי־ווי (כמו היום)',
    o.stage === 'chisum'
      ? 'ההזמנה תחכה לזכוכית בחיסום — אם סומנה "הגיע", הסימון יורד'
      : 'שלב ההזמנה לא משתנה',
    'ללקוח לא יוצאת שום הודעה',
    'כשהזכוכית תחזור, לוחצים "✓ חזר" ביום העבודה',
  ];
  return '<div class="bb-box" role="dialog" aria-modal="true" aria-labelledby="bbTitle">' +
    '<h3 id="bbTitle" class="bb-t">💥 להגדיר כשבר?</h3>' +
    '<div class="bb-head">' + head + '</div>' +
    '<div class="bb-item">' + item + '</div>' +
    '<div class="bb-sub">מה יקרה:</div>' +
    '<ul class="bb-list">' + lines.map(l => '<li>✓ ' + _bbEsc(l) + '</li>').join('') + '</ul>' +
    '<div class="bb-btns">' +
      '<button type="button" class="bb-sk" onclick="modBrokenSketch()">🖼 ראה סקיצה</button>' +
      '<button type="button" class="bb-no" onclick="modBrokenClose()">ביטול</button>' +
      '<button type="button" class="bb-yes" id="bbYes" onclick="modBrokenDo(' + idx + ')">💥 כן, שבר</button>' +
    '</div></div>';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { lgBoardCanBreak, lgBoardBrokenOpen, lgBoardBrokenPatch, lgBoardBrokenDialogHtml };
}
