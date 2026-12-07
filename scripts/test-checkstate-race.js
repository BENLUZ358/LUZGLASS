#!/usr/bin/env node
/**
 * סימוני הבדיקה בתחנה (workday/checkState) — שני מסכים, Firebase אמיתי בהתנהגותו.
 *
 * בן, 7/12: "סיימתי סקיצה והיא נשארה ב'לבדיקה'". שתי סיבות, שתיהן נבדקות כאן:
 *   1. כל סימון כתב את כל checkState בבת אחת. מסך שני (מחשב/טאבלט) כתב בסימון
 *      הבא שלו את העותק הישן שלו — ומחק את ה"סיים" של הראשון.
 *   2. השומר חיכה להד *זהה* למה שנכתב. Firebase מחזיר {0:true,1:true} כמערך
 *      [true,true] — ההד אף פעם לא היה זהה, וכל סימון השאיר את המסך חירש
 *      לשינויים ממסכים אחרים ל-8 שניות. כך העותק הישן נוצר.
 *
 * הפונקציות האמיתיות נשלפות מ-check-station.html ורצות מול "שרת" משותף שמתנהג
 * כמו RTDB: אירוע מקומי מיידי (בתוך set), מערך במקום מפתחות 0..n.
 *
 * Run: node scripts/test-checkstate-race.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'check-station.html'), 'utf8');

let failed = 0;
const check = (name, actual, expected) => JSON.stringify(actual) === JSON.stringify(expected)
  ? console.log('ok    ' + name)
  : (failed++, console.error(`FAIL  ${name}\n        expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`));

const grab = (start, end) => { const i = SRC.indexOf(start); const j = SRC.indexOf(end, i); return i < 0 || j < 0 ? '' : SRC.slice(i, j); };
const CODE = grab('let _csLastIncoming = null;', '// ההערה נכתבת בתור הסקיצות');
check('the save/merge block is found', CODE.length > 200, true);

/* ── "שרת" משותף בהתנהגות RTDB ── */
const norm = v => {                       // {0:..,1:..} → מערך, null-ים וצמתים ריקים נמחקים
  if (v == null || typeof v !== 'object') return v;
  const o = {}; for (const k of Object.keys(v)) { const x = norm(v[k]); if (x != null) o[k] = x; }
  const ks = Object.keys(o); if (!ks.length) return null;
  if (ks.every(k => /^\d+$/.test(k))) { const max = Math.max(...ks.map(Number)); if (max < 2 * ks.length) { const a = []; for (let i = 0; i <= max; i++) a.push(o[i] === undefined ? null : o[i]); return a; } }
  return o;
};
const server = { checkState: {} };
const clients = [];
function device(name) {
  const timers = [];
  const ctx = {
    console, JSON, Object, Math, String,
    safeStorage: { setItem() {} },
    setTimeout: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t; },
    clearTimeout: t => { if (t) t.live = false; },
    renderList() {}, cur: null,
    firebase: { database: () => ({ ref: p => ({ set: v => {
      const id = p.split('/').pop();
      const cs = JSON.parse(JSON.stringify(server.checkState));
      if (v == null) delete cs[id]; else cs[id] = v;
      server.checkState = norm(cs) || {};
      clients.forEach(c => c.fire());          // RTDB: האירוע המקומי מיידי, בתוך set
      return Promise.resolve();
    } }) }) },
  };
  vm.createContext(ctx);
  vm.runInContext('var cs = {};\n' + CODE.replace(/^let /gm, 'var ').replace(/^const _csPend/m, 'var _csPend') + '\nthis.__get = () => cs;', ctx);
  const d = {
    name, ctx,
    fire() { ctx._csLastIncoming = JSON.parse(JSON.stringify(server.checkState)); vm.runInContext('_csApplyIncoming()', ctx); },
    cs: () => ctx.__get(),
    mark(id, i) { vm.runInContext(`if(!cs['${id}'])cs['${id}']={}; cs['${id}'][${i}]=!cs['${id}'][${i}]`, ctx); return vm.runInContext(`saveCS('${id}')`, ctx); },
    finish(id, idxs) { vm.runInContext(`if(!cs['${id}'])cs['${id}']={}; [${idxs}].forEach(i=>cs['${id}'][i]=true)`, ctx); return vm.runInContext(`saveCS('${id}')`, ctx); },
    reopen(id) { vm.runInContext(`delete cs['${id}']`, ctx); return vm.runInContext(`saveCS('${id}')`, ctx); },
    timeout() { timers.filter(t => t.live && t.ms === 8000).forEach(t => { t.live = false; t.fn(); }); },
  };
  clients.push(d); return d;
}
const done = (d, id, n) => { const v = d.cs()[id]; return !!v && Array.from({ length: n }, (_, i) => i).every(i => v[i]); };

(async () => {
  const pc = device('pc'), tab = device('tablet');
  pc.fire(); tab.fire();

  /* בן מסיים את A במחשב, העובד ממשיך לסמן את B בטאבלט */
  await tab.mark('B', 0);
  await pc.finish('A', [0, 1]);
  await tab.mark('B', 1);
  check('PC finish survives the tablet\'s next tap', done(tab, 'A', 2) && done(pc, 'A', 2), true);
  check('server keeps both orders', [!!server.checkState.A, !!server.checkState.B], [true, true]);

  /* הטאבלט לא חירש: סימון במחשב מגיע אליו גם מיד אחרי שהוא עצמו סימן */
  await tab.mark('C', 0);
  await pc.mark('D', 0);
  check('tablet sees the PC change right after its own tap', !!(tab.cs().D && tab.cs().D[0]), true);

  /* ההד של הכתיבה שלנו חוזר כמערך — עדיין משחרר את ההמתנה */
  check('own echo (array form) releases the wait', Object.keys(tab.ctx._csPend), []);

  /* "החזר לבדיקה" מוחק ומגיע לשני המסכים */
  await pc.reopen('A');
  check('reopen reaches both screens', [!!pc.cs().A, !!tab.cs().A, !!server.checkState.A], [false, false, false]);

  /* מסך שהכתיבה שלו עוד באוויר מחזיק את המקומי שלו רק לאותה הזמנה */
  tab.ctx._csPend.X = { want: '0', timer: tab.ctx.setTimeout(() => { delete tab.ctx._csPend.X; vm.runInContext('_csApplyIncoming()', tab.ctx); }, 8000) };
  vm.runInContext("cs.X={0:true}", tab.ctx);
  server.checkState = norm(Object.assign({}, server.checkState, { Y: { 0: true } })); tab.fire();
  check('pending order kept, other order taken from cloud', [!!tab.cs().X, !!tab.cs().Y], [true, true]);
  tab.timeout();
  check('if the echo never comes, the cloud wins after the timeout', !!tab.cs().X, false);

  /* הקוד: כתיבה להזמנה אחת בלבד, לא לכל הצומת */
  check('no write of the whole checkState', /ref\('workday\/checkState'\)\.set\(/.test(SRC), false);
  check('every saveCS call names its order', (SRC.match(/saveCS\(\)/g) || []).length, 0);

  if (failed) { console.error(`\n${failed} check(s) failed.`); process.exit(1); }
  console.log('\nAll check-state race checks passed.');
})();
