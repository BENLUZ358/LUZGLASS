// ═══════════════════════════════════════════════════════════════════
//  תחנת בדיקה + שרטט — מראה בלבד (בן, 4/12: "הכי חשוב שרק העיצוב ישתנה").
//  רק גדלי טקסט וכפתורים. שום פעולה לא משתנה ושום דבר לא מוסתר.
//  ביטול: localStorage lgLookOld=1 (בשרטט — "↩ תצוגה ישנה" בתפריט ☰).
// ═══════════════════════════════════════════════════════════════════
(function () {
  let old = false;
  try { old = localStorage.getItem('lgLookOld') === '1'; } catch (e) {}
  function setOld(v) {
    try { v ? localStorage.setItem('lgLookOld', '1') : localStorage.removeItem('lgLookOld'); } catch (e) {}
    location.reload();
  }
  window.lgLookSetOld = setOld;

  function addToggle() {
    const nav = document.querySelector('nav.unav-nav');
    if (!nav || document.getElementById('ltToggle')) return;
    const a = document.createElement('a');
    a.className = 'unav-a'; a.href = '#'; a.id = 'ltToggle';
    a.innerHTML = '<span class="ic">' + (old ? '✨' : '↩') + '</span>' + (old ? 'תצוגה חדשה' : 'תצוגה ישנה');
    a.onclick = e => { e.preventDefault(); setOld(!old); };
    nav.appendChild(a);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addToggle); else addToggle();
  if (old) return;

  document.documentElement.classList.add('lt');
  const css = `
/* תחנת בדיקה: מידות בגיליון הפריטים — 12 אפור → 16 מודגש */
html.lt .si-dim{font-size:16px;font-weight:800;color:inherit;font-variant-numeric:tabular-nums;}
html.lt .si-name{font-size:14px;}
html.lt .si-tag{font-size:13px;border-radius:8px;}
/* תחנת בדיקה: שם ההזמנה בפס העליון לא מתכווץ ל-12 בטאבלט/טלפון */
@media(max-width:900px){ html.lt .tb-title{font-size:15px;} }
/* תחנת בדיקה: שדות הסינון — גבוהים לאצבע */
html.lt .fi{min-height:44px;font-size:15px;border-radius:10px;padding:8px 12px;}
/* שרטט: חיצי הקודם/הבא — 44 פיקסלים */
html.lt .nav-btn{min-height:44px;min-width:48px;font-size:18px;border-radius:10px;padding:0 14px;}
`;
  const st = document.createElement('style');
  st.id = 'ltCss'; st.textContent = css;
  (document.head || document.documentElement).appendChild(st);
})();
