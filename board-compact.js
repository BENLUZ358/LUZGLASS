// ═══════════════════════════════════════════════════════════════════
//  טבלת הזמנות — מראה נקי (בן, 4/12: "איך לשפר את הנראות והסדר",
//  "תעשה ותעלה עם אופציה לחזור אחורה").
//
//  כל השינוי יושב כאן ובמחלקה body.bc. "↩ תצוגה ישנה" בתפריט ☰ שומר
//  lgBoardOld=1 ומרענן — ואז הקובץ לא נוגע בכלום והדף כמו שהיה.
//
//  1. כפתורי סיסמה/יציאה/בדיקת תקינות בטלפון → בתפריט בלבד
//  2. רק קיצורי הדרך (תור סקיצות, שרטט) בשורה קטנה אחת
//  3. כפתורי השלבים: שורה אחת שגוללים בה, עם מספר על כל שלב
//  4. כרטיס: בלי ₪0, צבע רגוע לכל שלב, כל הכרטיס לחיץ
// ═══════════════════════════════════════════════════════════════════
(function () {
  let old = false;
  try { old = localStorage.getItem('lgBoardOld') === '1'; } catch (e) {}

  function setOld(v) {
    try { v ? localStorage.setItem('lgBoardOld', '1') : localStorage.removeItem('lgBoardOld'); } catch (e) {}
    location.reload();
  }
  window.lgBoardSetOld = setOld;

  // מתג בתפריט — בשני המצבים, כדי שתמיד אפשר לעבור
  function addMenu() {
    const nav = document.querySelector('.unav-nav') || document.querySelector('.unav nav');
    if (!nav || document.getElementById('bcToggle')) return;
    const mk = (id, html, fn) => {
      const a = document.createElement('a');
      a.className = 'unav-a unav-set'; a.href = '#'; a.id = id; a.innerHTML = html;
      a.onclick = e => { e.preventDefault(); fn(); };
      nav.appendChild(a);
    };
    if (!old && typeof window.lgRunHealthCheck === 'function')
      mk('bcHealth', '<span class="ic">✓</span>בדיקת תקינות', () => { if (window.unavClose) unavClose(); lgRunHealthCheck(); });
    mk('bcToggle', old ? '<span class="ic">✨</span>תצוגה חדשה' : '<span class="ic">↩</span>תצוגה ישנה', () => setOld(!old));
  }

  if (old) { addMenu(); return; }

  document.body.classList.add('bc');

  // צבע רגוע לכל שלב — אדום שמור לבעיות (שבר, "לא בדוח")
  const COL = {
    'הזמנה חדשה': '#a16207', 'ממתין לאישור': '#a16207',
    'אצל שרטט': '#7c3aed', 'מחכה ל-OptyWay': '#0e7490',
    'ירד לביצוע': '#2563eb', 'נשלח לחיסום': '#4338ca', 'חזר מחיסום': '#4338ca',
    'בצבע': '#c2410c', 'בגרפיקה': '#15803d', 'ממתין להובלה': '#0369a1',
    'מוכן לאיסוף': '#047857', 'נאסף': '#6b7280',
  };
  window.lgBoardColor = s => COL[s] || '#6b7280';

  // 3. שורת השלבים + שורת הסינונים
  function restructure() {
    const box = document.querySelector('.filters');
    if (!box || box.querySelector('.bc-fbrow')) return;
    const row = document.createElement('div'); row.className = 'bc-fbrow'; row.setAttribute('role', 'toolbar'); row.setAttribute('aria-label', 'שלבים');
    const sel = document.createElement('div'); sel.className = 'bc-selrow';
    [...box.children].forEach(el => (el.classList.contains('fb') ? row : sel).appendChild(el));
    box.appendChild(row); box.appendChild(sel);
    row.querySelectorAll('.fb').forEach(b => {
      const m = /setSF\('([^']+)'/.exec(b.getAttribute('onclick') || '');
      const s = m ? m[1] : 'all';
      b.dataset.st = s;
      if (s !== 'all') b.style.setProperty('--bc-c', COL[s] || '#6b7280');
      const n = document.createElement('span'); n.className = 'bc-n'; b.appendChild(n);
    });
  }

  function counts() {
    if (typeof orders === 'undefined' || typeof filtered !== 'function') return;
    let list;
    const keep = sf;
    try { sf = 'all'; list = filtered(); } finally { sf = keep; }
    const by = {};
    list.forEach(o => { const s = o.status === 'הזמנה חדשה' ? 'ממתין לאישור' : o.status; by[s] = (by[s] || 0) + 1; });
    document.querySelectorAll('.bc-fbrow .fb').forEach(b => {
      const n = b.querySelector('.bc-n'); if (!n) return;
      const v = b.dataset.st === 'all' ? list.length : (by[b.dataset.st] || 0);
      n.textContent = v ? String(v) : '';
      b.classList.toggle('bc-zero', !v && b.dataset.st !== 'all');
    });
  }

  // 4. כרטיסים: ₪0 נעלם, צבע השלב
  //  רק בלוח הראשי ("הכל"). בשלב מסוים (חיסום, הובלות…) הכרטיסים כמו שהיו (בן, 4/12)
  function cards() {
    const all = typeof sf === 'undefined' || sf === 'all';
    document.body.classList.toggle('bc-all', all);
    if (!all) return;
    document.querySelectorAll('#tbody tr').forEach(tr => {
      const p = tr.querySelector('td.ot-price');
      if (p) p.classList.toggle('bc-zero', /^₪0$/.test(p.textContent.trim()));
      const b = tr.querySelector('td.ot-status .badge');
      if (b) b.style.background = COL[b.textContent.trim()] || b.style.background;
    });
  }

  function wrap(name, after) {
    const f = window[name];
    if (typeof f !== 'function' || f._bc) return;
    const w = function () { const r = f.apply(this, arguments); try { after(); } catch (e) { console.error('[board-compact]', e); } return r; };
    w._bc = true; window[name] = w;
  }

  function init() {
    addMenu();
    restructure();
    wrap('renderStats', counts);
    wrap('renderTable', cards);
    // כל הכרטיס לחיץ (טלפון). כפתורים, קישורים, תיבות ותמונות — כמו קודם.
    const tb = document.getElementById('tbody');
    if (tb) tb.addEventListener('click', e => {
      if (!window.matchMedia('(max-width:600px)').matches || !document.body.classList.contains('bc-all')) return;
      if (e.target.closest('button,a,input,select,label,img,[onclick]')) return;
      const tr = e.target.closest('tr'); const btn = tr && tr.querySelector('.ot-act .cb-btn');
      if (btn) btn.click();
    });
    // 5. חלון ההזמנה: תג השלב באותו צבע רגוע של הלוח (היה אדום חזק). מראה בלבד.
    const mb = document.getElementById('mbody');
    const recolor = () => mb.querySelectorAll('.msum-st').forEach(el => {
      const c = COL[el.textContent.trim()]; if (c) el.style.background = c;
    });
    if (mb) new MutationObserver(recolor).observe(mb, { childList: true });
    try { counts(); cards(); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
