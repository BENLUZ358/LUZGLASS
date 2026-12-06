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
      const pinned = document.body.classList.contains('sqp-on') || document.body.classList.contains('sqs-on');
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

  //  ── הסקיצה למעלה בזמן הקלדה (בן 6/12: "אני לא רואה את הסקיצה, כל פעם צריך לעלות") ──
  //  בטלפון, כשהסמן בשדות הפריטים: הסקיצה מוצמדת לראש המסך — כל רוחב המסך וכל הגובה
  //  שמעל השדה; גוללים בה למעלה/למטה, 🔍 = פי 2 (וגוללים גם הצידה). ✕ מסתיר עד ההזמנה הבאה.
  //  אייפד (מסך מגע רחב): במקום סקיצה מעל השדות — מסך מפוצל, ראה "אייפד" למטה.
  //  window.__sqTab=true מדמה אייפד בבדיקה במחשב.
  const TABLET = () => window.__sqTab === true || window.matchMedia('(any-pointer:coarse) and (min-width:700px) and (max-width:1400px)').matches;
  const PHONE = () => !TABLET() && window.matchMedia('(max-width:900px)').matches;
  let peekOff = '', hideT = 0;
  function peekEl() {
    let p = $('sqPeek');
    if (p) return p;
    p = document.createElement('div');
    p.id = 'sqPeek'; p.hidden = true;
    p.innerHTML = '<div class="sqp-scroll"><img alt="סקיצה"></div>' +
      '<button type="button" class="sqp-x" aria-label="הסתר סקיצה">✕</button>' +
      '<button type="button" class="sqp-z" aria-label="הגדל">🔍</button>' +
      '<button type="button" class="sqp-n">הבא ←</button>';
    document.body.appendChild(p);
    //  לחיצה על כפתור בסקיצה לא מוציאה את הסמן מהשדה (המקלדת נשארת)
    p.addEventListener('mousedown', e => e.preventDefault());
    p.addEventListener('touchstart', e => { if (e.target.closest('button')) e.preventDefault(); }, { passive: false });
    const zoom = () => p.classList.toggle('big');
    p.querySelector('.sqp-z').addEventListener('click', zoom);
    p.querySelector('.sqp-z').addEventListener('touchend', e => { e.preventDefault(); zoom(); });
    const hide = () => { peekOff = curId(); p.hidden = true; document.body.classList.remove('sqp-on'); };
    p.querySelector('.sqp-x').addEventListener('click', hide);
    p.querySelector('.sqp-x').addEventListener('touchend', e => { e.preventDefault(); hide(); });
    p.querySelector('img').addEventListener('click', zoom);
    //  "הבא" (בן 6/12: במקלדת המספרים של האייפון אין "הבא") — כמו Tab במחשב:
    //  מק"ט → רוחב → גובה → (הוסף שורה, חזרה לרוחב)
    const next = nextStep;
    p.querySelector('.sqp-n').addEventListener('click', next);
    p.querySelector('.sqp-n').addEventListener('touchend', e => { e.preventDefault(); next(); });
    return p;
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
    document.querySelectorAll('#sqPeek .sqp-n, #sqSide .sqp-n').forEach(b => {
      b.textContent = (id === 'iwH' || id === 'iwQty') ? '✓ הוסף' : 'הבא ←';
      b.classList.toggle('add', id === 'iwH' || id === 'iwQty');
    });
  }
  function fieldVisible() { if (document.body.classList.contains('sqs-on')) fieldInView(); else fieldUnderPeek(); }
  //  השדה הפעיל מיד מתחת לסקיצה — רק אם הוא מוסתר (מאחוריה או מתחת למקלדת)
  function fieldUnderPeek() {
    const p = $('sqPeek'), a = document.activeElement;
    if (!p || p.hidden || !a || !a.closest || !a.closest('#sqItemsWrap')) return;
    place();
    const vv = window.visualViewport, r = a.getBoundingClientRect();
    const top = (vv ? vv.offsetTop : 0) + p.offsetHeight, bottom = (vv ? vv.offsetTop + vv.height : window.innerHeight);
    if (r.top < top || r.bottom > bottom) a.scrollIntoView({ block: 'start' });
  }
  const curId = () => (typeof sqCurrent !== 'undefined' && sqCurrent ? String(sqCurrent.id) : '');
  function place() {
    const p = $('sqPeek'); if (!p || p.hidden) return;
    const vv = window.visualViewport;
    //  כל הגובה שמעל המקלדת, חוץ משורה אחת לשדה שמקלידים בו (בן 6/12: "גדול יותר")
    const vh = vv ? vv.height : window.innerHeight;
    const hgt = Math.max(220, Math.round(vh - 120));
    p.style.top = (vv ? vv.offsetTop : 0) + 'px';
    p.style.height = hgt + 'px';
    document.documentElement.style.setProperty('--sqp-h', (hgt + 12) + 'px');
  }
  function peekShow() {
    if (!PHONE()) return;
    const src = ($('sqImg') || {}).src || '';
    if (!src || /^about:|^$/.test(src) || peekOff === curId()) return;
    clearTimeout(hideT);
    const p = peekEl(), img = p.querySelector('img');
    if (img.getAttribute('src') !== src) { img.src = src; p.classList.remove('big'); }
    p.hidden = false; document.body.classList.add('sqp-on');
    place();
    nextLabel();
    //  השדה מתחת לסקיצה — גוללים רק אם הוא באמת מוסתר (בן 6/12: "כל פעם זה יורד למטה")
    setTimeout(fieldUnderPeek, 60); setTimeout(fieldUnderPeek, 450);
  }

  //  ── אייפד (בן 6/12: "משהו כזה גם מותאם לאייפד, יש שם יותר מקום") ──────────
  //  כשהסמן נכנס לשדות הפריטים: המסך מתפצל — הסקיצה האמיתית (#sqImgWrap, עם
  //  מעבר בין תמונות ולחיצה למסך מלא) עוברת לחצי הימני ונשארת במקום, רשימת
  //  ההזמנות נעלמת, והשדות והפריטים בחצי השמאלי. נשאר מפוצל גם כשהמקלדת נסגרת
  //  ובמעבר להזמנה הבאה; ✕ מחזיר את הרשימה (עד ההזמנה הבאה).
  let homeMark = null;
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
    const im0 = $('sqImg');
    if (im0) im0.addEventListener('load', () => { if (document.body.classList.contains('sqs-on')) { s.classList.remove('big'); layFor = ''; placeSide(); } });
    s.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
    s.addEventListener('touchstart', e => { if (e.target.closest('button')) e.preventDefault(); }, { passive: false });
    const on = (sel, fn) => {
      const b = s.querySelector(sel);
      b.addEventListener('click', fn);
      b.addEventListener('touchend', e => { e.preventDefault(); fn(); });
    };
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
    if (!homeMark) { homeMark = document.createComment('sqImgWrap'); w.parentNode.insertBefore(homeMark, w); }
    s.querySelector('.sqs-scroll').appendChild(w);
    s.classList.remove('big');
    document.body.classList.add('sqs-on');
    placeSide();
    nextLabel();
  }
  function tabOff() {
    const w = $('sqImgWrap');
    if (w && homeMark && homeMark.parentNode) homeMark.parentNode.insertBefore(w, homeMark.nextSibling);
    document.body.classList.remove('sqs-on', 'sqs-top');
    const s = $('sqSide'); if (s) s.style.height = '';
    const im = $('sqImg'); if (im) { im.style.width = ''; im.style.maxWidth = ''; im.style.maxHeight = ''; }
    layFor = '';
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
    const avW = s.clientWidth - 16, avH = s.clientHeight - RESERVE - 16;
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
    if (!TABLET()) return;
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
    if (!TABLET() || !shown || !curId()) tabOff();
    else placeSide();
  }
  function wrapShowDetail() {
    const orig = window.sqShowDetail;
    if (typeof orig !== 'function' || orig._sqs) return;
    const w = function () { const out = orig.apply(this, arguments); try { tabCheck(); } catch (_) {} return out; };
    w._sqs = true;
    window.sqShowDetail = w;
  }
  function peekHideSoon() {
    clearTimeout(hideT);
    hideT = setTimeout(() => {
      const a = document.activeElement;
      if (a && a.closest && a.closest('#sqItemsWrap')) return;   // עבר לשדה הבא
      const p = $('sqPeek'); if (p) p.hidden = true;
      document.body.classList.remove('sqp-on');
    }, 250);
  }
  function peekInit() {
    const wrap = $('sqItemsWrap'); if (!wrap || wrap._sqp) return;
    wrap._sqp = true;
    wrap.addEventListener('focusin', e => {
      if (!e.target.matches('input')) return;
      if (TABLET()) tabShow(); else peekShow();
      nextLabel();
    });
    //  לחיצה על שדה שהסמן כבר בו (אחרי ✕ / מעבר הזמנה) — אין focusin, אז גם לחיצה פותחת
    wrap.addEventListener('click', e => {
      if (!e.target.matches || !e.target.matches('input') || e.target !== document.activeElement) return;
      if (TABLET()) { if (!document.body.classList.contains('sqs-on')) tabShow(); }
      else if (!document.body.classList.contains('sqp-on')) peekShow();
    });
    wrap.addEventListener('focusout', () => { if (!TABLET()) peekHideSoon(); setTimeout(nextLabel, 0); });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => { place(); placeSide(); });
      window.visualViewport.addEventListener('scroll', () => { place(); placeSide(); });
    }
    window.addEventListener('resize', () => { tabCheck(); });
    wrapShowDetail();
  }

  const css = document.createElement('style');
  css.textContent = `
#sqQuickBar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px;}
#sqQuickBar .sqq-chip{min-height:40px;padding:0 14px;border-radius:20px;border:1px solid rgba(0,0,0,.18);background:#fff;
  color:#1a1714;font:600 14px Heebo,sans-serif;cursor:pointer;white-space:nowrap;}
#sqQuickBar .sqq-fixed{font-weight:800;}
#sqQuickBar .sqq-chip.on{background:#b8922a;border-color:#b8922a;color:#1a1714;}
#sqPeek{position:fixed;left:0;right:0;top:0;height:40vh;z-index:9000;background:#fff;border-bottom:3px solid #b8922a;
  box-shadow:0 4px 14px rgba(0,0,0,.25);}
#sqPeek[hidden]{display:none;}
#sqPeek .sqp-scroll{width:100%;height:100%;overflow:auto;-webkit-overflow-scrolling:touch;}
#sqPeek img{display:block;width:100%;height:auto;}
#sqPeek.big img{width:200%;max-width:none;}
#sqPeek .sqp-x,#sqPeek .sqp-z{position:absolute;bottom:8px;width:44px;height:44px;border-radius:22px;border:none;
  background:rgba(26,23,20,.8);color:#fff;font-size:18px;cursor:pointer;}
#sqPeek .sqp-x{left:8px;}
#sqPeek .sqp-z{left:60px;}
#sqPeek .sqp-n{position:absolute;bottom:8px;right:8px;min-width:120px;height:52px;padding:0 18px;border-radius:26px;border:none;
  background:#1a1714;color:#fff;font:800 18px Heebo,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3);}
#sqPeek .sqp-n.add{background:#1e8449;}
body.sqp-on #sqItemsWrap input{scroll-margin-top:var(--sqp-h,44vh);}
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
