// ═══════════════════════════════════════════════════════════════════
//  הזנת פריטים מהירה בתור הסקיצות (בן, 6/12): "שיהיה לי נוח להקליד מידות
//  ומק"טים ולעבור הלאה, כמו במחשב אבל מותאם לפלאפון".
//   • כפתורים קבועים 8 שקוף / 8 קליר (מחוסם) + עד 3 אחרונים מהמכשיר.
//   • המק"ט נשאר בחור אחרי "הוסף"; הסמן חוזר לרוחב.
//   • רוחב ← "הבא" ← גובה ← "הבא" = השורה נוספת.
//  לא נוגע בהוספה עצמה: עוטף את iwAdd הקיים (admin.html) ומחזיר את הקוד רק
//  כשנוספה שורה באמת. מידה שגויה → ההתראה הרגילה, ומה שהוקלד נשאר.
// ═══════════════════════════════════════════════════════════════════
(function () {
  const FIXED = [{ code: '8SMH', label: '8 שקוף' }, { code: '8CMH', label: '8 קליר' }];
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cat = () => (typeof skuCatalogMap !== 'undefined' ? skuCatalogMap : {});

  //  שם קצר לכפתור "אחרון": "5 מ''מ מראה מלוטש" → "5 מראה מלוטש"
  const short = n => String(n || '').replace(/\s*מ['"״׳]{1,2}מ\s*/, ' ').replace(/\s+/g, ' ').trim();

  function chips() {
    const fixed = FIXED.map(f => ({ code: f.code, label: f.label, fixed: true }));
    let recent = [];
    try {
      if (typeof lgSkuRecentList === 'function')
        recent = lgSkuRecentList(cat()).filter(r => !FIXED.some(f => f.code === r.code)).slice(0, 3)
          .map(r => ({ code: r.code, label: short(r.name) || r.code }));
    } catch (_) {}
    return fixed.concat(recent);
  }

  function render() {
    const bar = $('sqQuickBar'), code = $('iwCode');
    if (!bar || !code) return;
    const cur = String(code.value || '').trim().toUpperCase();
    bar.innerHTML = chips().map(c =>
      `<button type="button" class="sqq-chip${c.fixed ? ' sqq-fixed' : ''}${c.code === cur ? ' on' : ''}"
         data-code="${esc(c.code)}" aria-pressed="${c.code === cur}" title="${esc(c.code)}">${esc(c.label)}</button>`).join('');
  }

  function pick(code) {
    const inp = $('iwCode'); if (!inp) return;
    inp.value = code;
    if (typeof iwPreview === 'function') iwPreview(code);
    const list = $('iwSkuList'); if (list) list.hidden = true;
    inp.setAttribute('aria-expanded', 'false');
    render();
    const w = $('iwW'); if (w) w.focus();
  }

  function wrapAdd() {
    const orig = window.iwAdd;
    if (typeof orig !== 'function' || orig._sqq) return;
    const wrapped = function () {
      const code = ($('iwCode') || {}).value || '';
      const before = (typeof sqCurrentItems !== 'undefined' && sqCurrentItems) ? sqCurrentItems.length : -1;
      //  כשהסקיצה מוצמדת (טלפון): ההוספה הרגילה שולחת את הסמן לשדה המק"ט וגוללת אל
      //  השורה החדשה — השדות נעלמים מתחת לסקיצה והמקלדת מתחלפת (בן 6/12: "קופץ למעלה").
      //  בזמן ההוספה: בלי מעבר לשדה המק"ט, ובלי הגלילה של הרשימה (חצי שנייה).
      const pinned = entryOn() || document.body.classList.contains('sqs-on');
      const ci = $('iwCode'), ciFocus = ci && ci.focus;
      if (pinned) {
        if (ci) ci.focus = function () {};
        const sv = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = function () { if (this.closest && this.closest('#iwList')) return; return sv.apply(this, arguments); };
        setTimeout(() => { Element.prototype.scrollIntoView = sv; }, 500);
      }
      let out;
      try { out = orig.apply(this, arguments); }
      finally { if (pinned && ci) { if (ciFocus) ci.focus = ciFocus; else delete ci.focus; } }
      const after = (typeof sqCurrentItems !== 'undefined' && sqCurrentItems) ? sqCurrentItems.length : -1;
      if (after > before && code) {
        //  נוסף — המק"ט חוזר לשדה והסמן לרוחב של השורה הבאה
        const inp = $('iwCode');
        inp.value = code;
        if (typeof iwPreview === 'function') iwPreview(code);
        const list = $('iwSkuList'); if (list) list.hidden = true;
        render();
        const w = $('iwW'); if (w) w.focus();
        if (pinned) { setTimeout(fieldVisible, 80); setTimeout(fieldVisible, 400); }
        if (entryOn()) { entryName(); listToEnd(); setTimeout(listToEnd, 80); }
      }
      return out;
    };
    wrapped._sqq = true;
    window.iwAdd = wrapped;
  }

  function init() {
    const row = document.querySelector('#sqItemsWrap .iw-input-row');
    const code = $('iwCode'), w = $('iwW'), h = $('iwH');
    if (!row || !code || !w || !h) return;
    if (!$('sqQuickBar')) {
      const bar = document.createElement('div');
      bar.id = 'sqQuickBar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'מק״טים נפוצים');
      row.parentNode.insertBefore(bar, row);
      bar.addEventListener('click', e => {
        const b = e.target.closest('.sqq-chip'); if (b) pick(b.dataset.code);
      });
    }
    wrapAdd();
    w.setAttribute('enterkeyhint', 'next');
    h.setAttribute('enterkeyhint', 'next');
    w.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); h.focus(); h.select && h.select(); }
    });
    h.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); window.iwAdd(); }
    });
    //  הכפתור הצבוע תמיד תואם למה שבשדה (גם כשמקלידים ביד / בוחרים מהבורר)
    code.addEventListener('input', render);
    code.addEventListener('change', render);
    render();
    peekInit();
  }

  //  ── טלפון: מסך הזנה מלא (בן 6/12: "קופץ, והגלילה מאחורה עובדת — תעשה משהו נוח") ──
  //  לחיצה על שדה / כפתור בפריטים פותחת מסך משלו בגובה של מה שמעל המקלדת בדיוק:
  //  למעלה הסקיצה (כולה, בגודל הכי גדול שנכנס; 🔍 = פי 2), למטה שורת הזנה קומפקטית
  //  ושלוש השורות האחרונות. הדף שמאחור נעול — לא זז ולא נגלל. "✓ סיום" סוגר.
  //  אייפד (מסך מגע רחב): מסך מפוצל, ראה "אייפד" למטה. window.__sqTab=true מדמה אייפד.
  const TABLET = () => window.__sqTab === true || window.matchMedia('(any-pointer:coarse) and (min-width:700px) and (max-width:1400px)').matches;
  const PHONE = () => !TABLET() && window.matchMedia('(max-width:900px)').matches;
  //  מחשב (בן 7/12: "הסקיצה בגדול מימין, ומשמאל מזין פריטים — מול העיניים בו זמנית"):
  //  אותו מסך מפוצל של האייפד, נפתח לבד כשנכנסים להזמנה, הסקיצה תמיד בצד ימין
  const DESK = () => !TABLET() &&
    window.matchMedia('(min-width:1000px) and (any-pointer:fine)').matches;
  const SPLIT = () => TABLET() || DESK();
  let peekOff = '';
  const marks = {};
  function moveTo(el, parent) {
    if (!el || !parent) return;
    if (!marks[el.id]) { marks[el.id] = document.createComment(el.id); el.parentNode.insertBefore(marks[el.id], el); }
    parent.appendChild(el);
  }
  function moveHome(el) {
    const m = el && marks[el.id];
    if (m && m.parentNode) m.parentNode.insertBefore(el, m.nextSibling);
  }
  const entryOn = () => document.body.classList.contains('sqe-on');
  //  כפתור שנלחץ לא מוציא את הסמן מהשדה (המקלדת נשארת); הלחיצה עצמה ב-touchend
  function keepFocusButtons(root) {
    root.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
    root.addEventListener('touchstart', e => {
      const b = e.target.closest('button'); if (!b) return;
      e.preventDefault();
      const end = ev => { root.removeEventListener('touchend', end, true); ev.preventDefault(); b.click(); };
      root.addEventListener('touchend', end, true);
    }, { passive: false });
  }
  function entryEl() {
    let e = $('sqEntry');
    if (e) return e;
    e = document.createElement('div');
    e.id = 'sqEntry'; e.hidden = true;
    e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', 'הזנת פריטים');
    e.innerHTML = '<div class="sqe-top"><button type="button" class="sqe-done">✓ סיום</button>' +
      '<div class="sqe-name"></div><button type="button" class="sqe-z" aria-label="הגדל סקיצה">🔍</button></div>' +
      '<div class="sqe-img"></div><button type="button" class="sqp-n">הבא ←</button>' +
      '<div class="sqe-form"></div>';
    document.body.appendChild(e);
    keepFocusButtons(e);
    e.querySelector('.sqe-done').addEventListener('click', entryClose);
    e.querySelector('.sqe-z').addEventListener('click', () => { e.classList.toggle('big'); fitEntry(); });
    e.querySelector('.sqp-n').addEventListener('click', nextStep);
    return e;
  }
  let lockY = 0, locked = false;
  function lockPage(on) {
    const b = document.body;
    if (!on && !locked) return;          // מחשב — הדף לא ננעל, אין מה לשחרר
    locked = on;
    if (on) {
      lockY = window.scrollY || 0;
      b.style.position = 'fixed'; b.style.top = (-lockY) + 'px'; b.style.left = '0'; b.style.right = '0'; b.style.overflow = 'hidden';
      document.documentElement.classList.add('sqe-lock');
    } else {
      b.style.position = ''; b.style.top = ''; b.style.left = ''; b.style.right = ''; b.style.overflow = '';
      document.documentElement.classList.remove('sqe-lock');
      window.scrollTo(0, lockY);
    }
  }
  function entryName() {
    const e = $('sqEntry'); if (!e) return;
    const n = (($('sqDClient') || {}).textContent || '').trim();
    const c = (typeof sqCurrentItems !== 'undefined' && sqCurrentItems) ? sqCurrentItems.length : 0;
    e.querySelector('.sqe-name').textContent = n + (c ? ' · ' + c + ' שורות' : '');
  }
  function entryOpen() {
    if (entryOn()) return;
    const e = entryEl();
    moveTo($('sqImgWrap'), e.querySelector('.sqe-img'));
    moveTo($('sqItemsWrap'), e.querySelector('.sqe-form'));
    e.classList.remove('big');
    lockPage(true);
    document.body.classList.add('sqe-on');
    e.hidden = false;
    const ci = $('iwCode');
    if (ci) { ci.dataset.ph = ci.placeholder; ci.placeholder = '🔍 מק״ט / 8 שקוף'; }
    entryName();
    placeEntry();
    nextLabel();
    listToEnd();
  }
  function entryClose() {
    if (!entryOn()) return;
    const a = document.activeElement; if (a && a.blur) a.blur();
    moveHome($('sqImgWrap')); moveHome($('sqItemsWrap'));
    const e = $('sqEntry'); if (e) e.hidden = true;
    document.body.classList.remove('sqe-on');
    const ci = $('iwCode'); if (ci && ci.dataset.ph) ci.placeholder = ci.dataset.ph;
    const im = $('sqImg'); if (im) { im.style.width = ''; im.style.maxWidth = ''; im.style.maxHeight = ''; }
    lockPage(false);
  }
  //  המסך = בדיוק החלק שמעל המקלדת
  function placeEntry() {
    const e = $('sqEntry'); if (!e || e.hidden) return;
    const vv = window.visualViewport;
    e.style.top = (vv ? vv.offsetTop : 0) + 'px';
    e.style.height = (vv ? vv.height : window.innerHeight) + 'px';
    const f = e.querySelector('.sqe-form');
    e.style.setProperty('--sqe-form-h', (f ? f.offsetHeight : 150) + 'px');
    //  רשימת החיפוש נפתחת למעלה, על הסקיצה — עד ראש המסך
    const row = e.querySelector('.iw-input-row'), top = e.querySelector('.sqe-top');
    if (row) e.style.setProperty('--sqe-list-h', Math.max(120,
      row.getBoundingClientRect().top - (top ? top.getBoundingClientRect().bottom : 0) - 4) + 'px');
    fitEntry();
  }
  function fitEntry() {
    const e = $('sqEntry'), im = $('sqImg');
    if (!e || e.hidden || !im || !im.naturalWidth) return;
    const a = e.querySelector('.sqe-img');
    const k = Math.max(0.05, Math.min((a.clientWidth - 12) / im.naturalWidth, (a.clientHeight - 12) / im.naturalHeight));
    im.style.maxWidth = 'none'; im.style.maxHeight = 'none';
    im.style.width = Math.floor(im.naturalWidth * k * (e.classList.contains('big') ? 2 : 1)) + 'px';
  }
  function listToEnd() {
    const l = $('iwList'); if (l && entryOn()) l.scrollTop = l.scrollHeight;
  }
  //  "הבא" — כמו Tab במחשב: מק"ט → רוחב → גובה → (הוסף שורה, חזרה לרוחב)
  function nextStep() {
    const a = document.activeElement, id = a && a.id;
    if (id === 'iwCode') { const w = $('iwW'); w && w.focus(); }
    else if (id === 'iwW') { const h = $('iwH'); h && h.focus(); }
    else if (id === 'iwH' || id === 'iwQty') window.iwAdd();
    else { const w = $('iwW'); w && w.focus(); }   // הסמן לא בשדה (המקלדת נסגרה) — חזרה לרוחב
    nextLabel();
  }
  function nextLabel() {
    const id = (document.activeElement || {}).id;
    document.querySelectorAll('#sqEntry .sqp-n, #sqSide .sqp-n').forEach(b => {
      b.textContent = (id === 'iwH' || id === 'iwQty') ? '✓ הוסף' : 'הבא ←';
      b.classList.toggle('add', id === 'iwH' || id === 'iwQty');
    });
  }
  function fieldVisible() { if (document.body.classList.contains('sqs-on')) fieldInView(); }
  const curId = () => (typeof sqCurrent !== 'undefined' && sqCurrent ? String(sqCurrent.id) : '');

  //  ── אייפד (בן 6/12: "משהו כזה גם מותאם לאייפד, יש שם יותר מקום") ──────────
  //  כשהסמן נכנס לשדות הפריטים: המסך מתפצל — הסקיצה האמיתית (#sqImgWrap, עם
  //  מעבר בין תמונות ולחיצה למסך מלא) עוברת לחצי הימני ונשארת במקום, רשימת
  //  ההזמנות נעלמת, והשדות והפריטים בחצי השמאלי. נשאר מפוצל גם כשהמקלדת נסגרת
  //  ובמעבר להזמנה הבאה; ✕ מחזיר את הרשימה (עד ההזמנה הבאה).
  function sideEl() {
    let s = $('sqSide');
    if (s) return s;
    const body = $('sqBody'), det = $('sqDetailPanel');
    if (!body || !det) return null;
    s = document.createElement('div');
    s.id = 'sqSide';
    s.innerHTML = '<div class="sqs-scroll"></div>' +
      '<button type="button" class="sqp-x" aria-label="סגור מסך מפוצל">✕</button>' +
      '<button type="button" class="sqp-z" aria-label="הגדל">🔍</button>' +
      '<button type="button" class="sqp-n">הבא ←</button>';
    body.insertBefore(s, det);
    keepFocusButtons(s);
    const on = (sel, fn) => s.querySelector(sel).addEventListener('click', fn);
    on('.sqp-z', () => { s.classList.toggle('big'); fitImg(); });
    on('.sqp-x', () => { peekOff = curId(); tabOff(); });
    on('.sqp-n', nextStep);
    return s;
  }
  function tabOn() {
    if (document.body.classList.contains('sqs-on')) { placeSide(); return; }
    if (peekOff === curId()) return;
    const s = sideEl(), w = $('sqImgWrap');
    if (!s || !w) return;
    moveTo(w, s.querySelector('.sqs-scroll'));
    s.classList.remove('big');
    if (TABLET()) lockPage(true);
    document.body.classList.add('sqs-on');
    document.body.classList.toggle('sqs-desk', DESK());
    placeSide();
    nextLabel();
  }
  function tabOff() {
    if (!document.body.classList.contains('sqs-on')) return;
    moveHome($('sqImgWrap'));
    document.body.classList.remove('sqs-on', 'sqs-top', 'sqs-desk');
    const s = $('sqSide'); if (s) s.style.height = '';
    const im = $('sqImg'); if (im) { im.style.width = ''; im.style.maxWidth = ''; im.style.maxHeight = ''; }
    layFor = '';
    lockPage(false);
  }
  //  גובה החצי של הסקיצה = עד המקלדת (כשהיא פתוחה), כדי שהכפתורים וסוף הסקיצה ייראו
  //  כל סקיצה לפי הצורה שלה (בן 6/12: "תתאים כל סקיצה והגודל שלה"):
  //  רחבה ונמוכה → למעלה לכל רוחב המסך, השדות מתחת; גבוהה → בצד. הבחירה = איפה
  //  שהסקיצה יוצאת גדולה יותר, ונקבעת פעם אחת לכל תמונה (לא קופצת כשהמקלדת נפתחת).
  //  בתוך המקום שלה — הסקיצה כולה נראית, בגודל הכי גדול שנכנס; 🔍 = פי 2 וגוללים.
  let layFor = '';
  const RESERVE = 70;   // מקום לכפתורים בתחתית
  function areaH() {
    const body = $('sqBody'), vv = window.visualViewport;
    const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    return Math.max(260, Math.min(body.clientHeight, Math.round(bottom - body.getBoundingClientRect().top)));
  }
  function chooseLayout() {
    const im = $('sqImg'), body = $('sqBody');
    const src = im && im.getAttribute('src') || '';
    //  רק אחרי שהתמונה החדשה נטענה — לפני כן המידות הן עוד של הסקיצה הקודמת
    if (!im || !im.complete || !im.naturalWidth || layFor === src) return;
    layFor = src;
    if (DESK()) { document.body.classList.remove('sqs-top'); return; }   // במחשב — תמיד מימין
    const iw = im.naturalWidth, ih = im.naturalHeight, W = body.clientWidth, H = areaH();
    const side = Math.min((W * 0.52 - 16) / iw, (H - RESERVE - 16) / ih);
    const top = Math.min((W - 16) / iw, (H * 0.55 - RESERVE - 16) / ih);
    document.body.classList.toggle('sqs-top', top > side * 1.1);
  }
  function placeSide() {
    const s = $('sqSide'), body = $('sqBody');
    if (!s || !body || !document.body.classList.contains('sqs-on')) return;
    chooseLayout();
    const H = areaH();
    if (document.body.classList.contains('sqs-top')) {
      const im = $('sqImg'), W = body.clientWidth;
      let h = Math.round(H * 0.55);
      if (im && im.naturalWidth) h = Math.min(h, Math.round(im.naturalHeight * Math.min((W - 16) / im.naturalWidth, (h - RESERVE - 16) / im.naturalHeight)) + RESERVE + 16);
      s.style.height = Math.max(160, h) + 'px';
    } else s.style.height = H + 'px';
    fitImg();
  }
  function fitImg() {
    const s = $('sqSide'), im = $('sqImg');
    if (!s || !im || !im.naturalWidth || !document.body.classList.contains('sqs-on')) return;
    const avW = s.clientWidth - 16, avH = s.clientHeight - (DESK() ? 16 : RESERVE) - 16;
    const k = Math.max(0.05, Math.min(avW / im.naturalWidth, avH / im.naturalHeight));
    im.style.maxWidth = 'none'; im.style.maxHeight = 'none';
    im.style.width = Math.floor(im.naturalWidth * k * (s.classList.contains('big') ? 2 : 1)) + 'px';
  }
  //  השדה שמקלידים בו גלוי בחצי השמאלי — רק אם הוא מוסתר (מתחת למקלדת / מעל הכותרת)
  function fieldInView() {
    const a = document.activeElement;
    if (!a || !a.closest || !a.closest('#sqItemsWrap')) return;
    placeSide();
    const vv = window.visualViewport, r = a.getBoundingClientRect();
    const hdr = $('sqDetailHeader'), sc = $('sqDetailScroll');
    const top = hdr ? hdr.getBoundingClientRect().bottom : (sc ? sc.getBoundingClientRect().top : 0);
    const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    if (r.top < top || r.bottom > bottom - 8) {
      const bar = $('sqQuickBar');
      (bar || a).scrollIntoView({ block: 'start' });
    }
  }
  function tabShow() {
    if (!SPLIT()) return;
    tabOn();
    if (!document.body.classList.contains('sqs-on')) return;
    setTimeout(fieldInView, 60); setTimeout(fieldInView, 450);
  }
  //  הזמנה אחרת / מצב שבו אין שדות פריטים / מסך שהצטמצם → המסך המפוצל נסגר
  function tabCheck() {
    if (!document.body.classList.contains('sqs-on')) return;
    const wrap = $('sqItemsWrap'), sc = $('sqDetailScroll');
    const shown = wrap && sc && sc.style.display !== 'none' && wrap.offsetParent !== null &&
      !(sc.classList && sc.classList.contains('sq-review'));
    if (!SPLIT() || !shown || !curId()) tabOff();
    else placeSide();
  }
  //  מחשב: נכנסים להזמנה → המסך מתפצל מיד, בלי ללחוץ על שדה
  function deskAuto() {
    if (!DESK() || document.body.classList.contains('sqs-on') || !curId()) return;
    const wrap = $('sqItemsWrap'), sc = $('sqDetailScroll');
    if (!wrap || !sc || sc.style.display === 'none' || wrap.offsetParent === null || sc.classList.contains('sq-review')) return;
    tabOn();
  }
  function wrapShowDetail() {
    const orig = window.sqShowDetail;
    if (typeof orig !== 'function' || orig._sqs) return;
    const w = function () { const out = orig.apply(this, arguments); try { tabCheck(); entryCheck(); deskAuto(); setTimeout(deskAuto, 0); } catch (_) {} return out; };
    w._sqs = true;
    window.sqShowDetail = w;
  }
  //  הזמנה אחרת → השם מתעדכן (הסקיצה מתחלפת לבד); אין הזמנה / מצב בדיקה → נסגר
  function entryCheck() {
    if (!entryOn()) return;
    const sc = $('sqDetailScroll');
    if (!curId() || !PHONE() || (sc && (sc.style.display === 'none' || sc.classList.contains('sq-review')))) entryClose();
    else { entryName(); fitEntry(); }
  }
  function peekInit() {
    const wrap = $('sqItemsWrap'); if (!wrap || wrap._sqp) return;
    wrap._sqp = true;
    //  טלפון: נגיעה בשדה/כפתור בפריטים → מסך ההזנה נפתח, ורק אז הסמן נכנס לשדה
    //  (אם הסמן נכנס קודם, האייפון גולל את כל הדף ומראה את מה שמאחור)
    wrap.addEventListener('touchstart', e => {
      if (!PHONE() || entryOn()) return;
      const t = e.target.closest('input,button'); if (!t) return;
      e.preventDefault();
      entryOpen();
      const end = ev => {
        document.removeEventListener('touchend', end, true);
        ev.preventDefault();
        if (t.matches('input')) { t.focus(); if (t.select && t.value) t.select(); } else t.click();
        nextLabel();
      };
      document.addEventListener('touchend', end, true);
    }, { passive: false });
    wrap.addEventListener('mousedown', e => {
      if (!PHONE() || entryOn()) return;
      const t = e.target.closest('input'); if (!t) return;
      e.preventDefault(); entryOpen(); t.focus(); nextLabel();
    });
    wrap.addEventListener('focusin', e => {
      if (!e.target.matches('input')) return;
      if (SPLIT()) tabShow();
      else if (PHONE() && !entryOn()) { const t = e.target; entryOpen(); setTimeout(() => t.focus(), 0); }
      nextLabel();
    });
    //  לחיצה על שדה שהסמן כבר בו (אחרי ✕ / מעבר הזמנה) — אין focusin, אז גם לחיצה פותחת
    wrap.addEventListener('click', e => {
      if (!e.target.matches || !e.target.matches('input') || e.target !== document.activeElement) return;
      if (SPLIT() && !document.body.classList.contains('sqs-on')) tabShow();
    });
    wrap.addEventListener('focusout', () => setTimeout(nextLabel, 0));
    const im0 = $('sqImg');
    if (im0) im0.addEventListener('load', () => {
      deskAuto();
      if (document.body.classList.contains('sqs-on')) { const s = $('sqSide'); if (s) s.classList.remove('big'); layFor = ''; placeSide(); }
      if (entryOn()) { $('sqEntry').classList.remove('big'); fitEntry(); }
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => { placeEntry(); placeSide(); });
      window.visualViewport.addEventListener('scroll', () => { placeEntry(); placeSide(); });
    }
    window.addEventListener('resize', () => { tabCheck(); entryCheck(); deskAuto(); });
    wrapShowDetail();
    setTimeout(deskAuto, 0);
  }

  const css = document.createElement('style');
  css.textContent = `
#sqQuickBar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px;}
#sqQuickBar .sqq-chip{min-height:40px;padding:0 14px;border-radius:20px;border:1px solid rgba(0,0,0,.18);background:#fff;
  color:#1a1714;font:600 14px Heebo,sans-serif;cursor:pointer;white-space:nowrap;}
#sqQuickBar .sqq-fixed{font-weight:800;}
#sqQuickBar .sqq-chip.on{background:#b8922a;border-color:#b8922a;color:#1a1714;}
/* טלפון — מסך הזנה מלא, בגובה שמעל המקלדת */
html.sqe-lock,html.sqe-lock body{overscroll-behavior:none;}
#sqEntry{position:fixed;left:0;right:0;top:0;height:100%;z-index:9000;background:#f0ede8;display:flex;flex-direction:column;
  direction:rtl;font-family:Heebo,sans-serif;overscroll-behavior:contain;}
#sqEntry[hidden]{display:none;}
#sqEntry .sqe-top{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:6px 8px;background:#1a1714;color:#f0ede8;}
#sqEntry .sqe-name{flex:1;min-width:0;font-weight:800;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#sqEntry .sqe-done{height:40px;padding:0 16px;border-radius:20px;border:none;background:#1e8449;color:#fff;font:800 16px Heebo,sans-serif;}
#sqEntry .sqe-z{width:40px;height:40px;border-radius:20px;border:none;background:rgba(255,255,255,.15);color:#fff;font-size:18px;}
#sqEntry .sqe-img{flex:1 1 auto;min-height:90px;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;background:#fff;position:relative;}
#sqEntry #sqImgWrap{padding:6px;text-align:center;background:transparent;}
#sqEntry #sqImg{margin:0 auto;box-shadow:none;}
#sqEntry .sqp-n{position:absolute;z-index:3;right:10px;min-width:118px;height:50px;padding:0 18px;border-radius:25px;border:none;
  background:#1a1714;color:#fff;font:800 18px Heebo,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);
  bottom:calc(var(--sqe-form-h,150px) + 8px);}
#sqEntry .sqp-n.add{background:#1e8449;}
#sqEntry .sqe-form{flex:0 0 auto;border-top:3px solid #b8922a;background:#f7f4ef;}
#sqEntry #sqItemsWrap{padding:6px 8px 4px;}
#sqEntry #sqItemsWrap .iw-title{display:none;}
#sqEntry #sqQuickBar{flex-wrap:nowrap;overflow-x:auto;margin:0 0 6px;gap:6px;scrollbar-width:none;}
#sqEntry #sqQuickBar .sqq-chip{flex:0 0 auto;min-height:38px;font-size:15px;padding:0 12px;}
#sqEntry .iw-input-row{flex-wrap:nowrap;gap:4px;margin-bottom:4px;align-items:center;position:relative;}
#sqEntry .iw-input-row #iwCode{order:1;flex:1 1 30%;min-width:0;min-height:44px;font-size:16px;padding:6px;}
#sqEntry .iw-input-row #iwW{order:2;} #sqEntry .iw-input-row .iw-x{order:3;}
#sqEntry .iw-input-row #iwH{order:4;} #sqEntry .iw-input-row .iw-x2{order:5;}
#sqEntry .iw-input-row #iwQty{order:6;}
#sqEntry .iw-input-row #iwW,#sqEntry .iw-input-row #iwH{flex:1 1 22%;width:auto;min-width:0;min-height:44px;font-size:18px;padding:6px 4px;}
#sqEntry .iw-input-row #iwQty{flex:0 0 44px;width:44px !important;min-height:44px;font-size:16px;padding:6px 2px;}
#sqEntry .iw-input-row #iwPreview,#sqEntry .iw-input-row #iwWPrev,#sqEntry .iw-input-row #iwHPrev,
#sqEntry .iw-input-row .iw-unit,#sqEntry .iw-input-row .iw-add{display:none;}
#sqEntry #iwSkuList{top:auto !important;bottom:100%;left:0 !important;right:0;width:auto !important;
  max-height:var(--sqe-list-h,40vh);overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;}
#sqEntry .sku-opt{min-height:48px;font-size:16px;}
#sqEntry #iwList{max-height:96px;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;}
#sqEntry .iw-item{padding:6px 8px;font-size:13px;}
/* מחשב — סקיצה גדולה מימין (60%), השורה בשורה אחת כרגיל, בלי כפתור "הבא" */
body.sqs-desk #sqSide{flex-basis:60%;}
body.sqs-desk #sqSide #sqImgWrap{padding:8px;}
body.sqs-desk #sqSide .sqp-n{display:none;}
body.sqs-desk #sqSide .sqp-x,body.sqs-desk #sqSide .sqp-z{top:8px;bottom:auto;width:40px;height:40px;font-size:16px;}
body.sqs-desk #sqSide .sqp-x{right:56px;}
/* אייפד — מסך מפוצל: סקיצה מימין, שדות ופריטים משמאל */
#sqSide{display:none;}
body.sqs-on #sqListPanel{display:none !important;}
body.sqs-on #sqSide{display:block;position:relative;flex:0 0 52%;min-width:0;align-self:flex-start;
  background:#f0ede8;border-left:3px solid #b8922a;}
#sqSide .sqs-scroll{position:absolute;inset:0;overflow:auto;-webkit-overflow-scrolling:touch;}
#sqSide #sqImgWrap{padding:8px 8px 70px;text-align:center;background:transparent;}
#sqSide #sqImg{margin:0 auto;}
body.sqs-on.sqs-top #sqBody{flex-direction:column;}
body.sqs-on.sqs-top #sqSide{flex:0 0 auto;width:100%;align-self:stretch;border-left:none;border-bottom:3px solid #b8922a;}
body.sqs-on.sqs-top #sqDetailPanel{min-height:0;}
#sqSide .sqp-x,#sqSide .sqp-z{position:absolute;bottom:8px;width:48px;height:48px;border-radius:24px;border:none;
  background:rgba(26,23,20,.8);color:#fff;font-size:19px;cursor:pointer;z-index:2;}
#sqSide .sqp-z{right:8px;}
#sqSide .sqp-x{right:64px;}
#sqSide .sqp-n{position:absolute;bottom:8px;left:8px;min-width:140px;height:54px;padding:0 20px;border-radius:27px;border:none;
  background:#1a1714;color:#fff;font:800 19px Heebo,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3);z-index:2;}
#sqSide .sqp-n.add{background:#1e8449;}
body.sqs-on #sqItemsWrap{padding-top:10px;}
body.sqs-on #sqQuickBar{scroll-margin-top:64px;}
body.sqs-on #sqQuickBar .sqq-chip{min-height:46px;font-size:16px;padding:0 18px;}
/* שורת ההוספה בחצי המסך — כמו בטלפון: מק"ט בשורה, ומתחתיו רוחב × גובה × כמות, ו"הוסף" לרוחב */
body.sqs-on .iw-input-row{flex-wrap:wrap;row-gap:8px;column-gap:6px;align-items:center;}
body.sqs-on .iw-input-row #iwCode{order:1;flex:1 1 100%;min-height:48px;font-size:17px;}
body.sqs-on .iw-input-row #iwPreview{order:2;flex:1 1 100%;font-size:14px;}
body.sqs-on .iw-input-row #iwW{order:3;} body.sqs-on .iw-input-row .iw-x{order:4;}
body.sqs-on .iw-input-row #iwH{order:5;} body.sqs-on .iw-input-row .iw-x2{order:6;}
body.sqs-on .iw-input-row #iwQty{order:7;} body.sqs-on .iw-input-row .iw-unit{order:8;}
body.sqs-on .iw-input-row #iwW,body.sqs-on .iw-input-row #iwH{flex:1 1 25%;width:auto;min-width:0;min-height:48px;font-size:18px;}
body.sqs-on .iw-input-row #iwQty{flex:0 0 64px;width:64px !important;min-height:48px;font-size:17px;}
body.sqs-on .iw-input-row #iwWPrev{order:9;flex:1 1 45%;} body.sqs-on .iw-input-row #iwHPrev{order:10;flex:1 1 45%;}
body.sqs-on .iw-input-row .iw-add{order:11;flex:1 1 100%;min-height:48px;font-size:16px;}
body.sqs-on .iw-item{font-size:14px;padding:10px;}
@media(max-width:600px){
  #sqQuickBar .sqq-chip{min-height:44px;font-size:15px;flex:1 1 auto;}
  #sqQuickBar .sqq-fixed{flex:1 1 40%;font-size:16px;}
}`;
  document.head.appendChild(css);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
