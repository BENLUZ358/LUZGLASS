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
      const out = orig.apply(this, arguments);
      const after = (typeof sqCurrentItems !== 'undefined' && sqCurrentItems) ? sqCurrentItems.length : -1;
      if (after > before && code) {
        //  נוסף — המק"ט חוזר לשדה והסמן לרוחב של השורה הבאה
        const inp = $('iwCode');
        inp.value = code;
        if (typeof iwPreview === 'function') iwPreview(code);
        const list = $('iwSkuList'); if (list) list.hidden = true;
        render();
        const w = $('iwW'); if (w) w.focus();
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
  }

  const css = document.createElement('style');
  css.textContent = `
#sqQuickBar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px;}
#sqQuickBar .sqq-chip{min-height:40px;padding:0 14px;border-radius:20px;border:1px solid rgba(0,0,0,.18);background:#fff;
  color:#1a1714;font:600 14px Heebo,sans-serif;cursor:pointer;white-space:nowrap;}
#sqQuickBar .sqq-fixed{font-weight:800;}
#sqQuickBar .sqq-chip.on{background:#b8922a;border-color:#b8922a;color:#1a1714;}
@media(max-width:600px){
  #sqQuickBar .sqq-chip{min-height:44px;font-size:15px;flex:1 1 auto;}
  #sqQuickBar .sqq-fixed{flex:1 1 40%;font-size:16px;}
}`;
  document.head.appendChild(css);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
