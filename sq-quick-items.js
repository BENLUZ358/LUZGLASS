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
      const pinned = document.body.classList.contains('sqp-on');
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
        if (pinned) { setTimeout(fieldUnderPeek, 80); setTimeout(fieldUnderPeek, 400); }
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
  const PHONE = () => window.matchMedia('(max-width:900px)').matches;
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
    const next = () => {
      const a = document.activeElement, id = a && a.id;
      if (id === 'iwCode') { const w = $('iwW'); w && w.focus(); }
      else if (id === 'iwW') { const h = $('iwH'); h && h.focus(); }
      else window.iwAdd();
      nextLabel();
    };
    p.querySelector('.sqp-n').addEventListener('click', next);
    p.querySelector('.sqp-n').addEventListener('touchend', e => { e.preventDefault(); next(); });
    return p;
  }
  function nextLabel() {
    const b = document.querySelector('#sqPeek .sqp-n'); if (!b) return;
    const id = (document.activeElement || {}).id;
    b.textContent = (id === 'iwH' || id === 'iwQty') ? '✓ הוסף' : 'הבא ←';
    b.classList.toggle('add', id === 'iwH' || id === 'iwQty');
  }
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
    wrap.addEventListener('focusin', e => { if (e.target.matches('input')) peekShow(); });
    wrap.addEventListener('focusout', peekHideSoon);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', place);
      window.visualViewport.addEventListener('scroll', place);
    }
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
@media(max-width:600px){
  #sqQuickBar .sqq-chip{min-height:44px;font-size:15px;flex:1 1 auto;}
  #sqQuickBar .sqq-fixed{flex:1 1 40%;font-size:16px;}
}`;
  document.head.appendChild(css);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
