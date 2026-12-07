// ═══════════════════════════════════════════════════════════════════
//  look-more.js — סבב נראות שני (בן, 7/12: "תבנה תכנית ותסדר לי את כל אלה")
//  מראה בלבד: שום פעולה לא משתנה ושום פעולה לא מוסתרת
//  (סיסמה/יציאה בפס העליון של הלוח עברו לתחתית התפריט — שם הם קיימים).
//  ביטול: אותו מתג כמו look-tidy.js — localStorage lgLookOld=1 ("↩ תצוגה ישנה").
// ═══════════════════════════════════════════════════════════════════
(function () {
  'use strict';
  let old = false;
  try { old = localStorage.getItem('lgLookOld') === '1'; } catch (e) {}
  if (old) return;
  let page = (location.pathname.split('/').pop() || 'admin.html').toLowerCase();
  if (/harness\.html$/.test(page)) page = (new URLSearchParams(location.search).get('p') || '').toLowerCase();
  page = page.replace(/\.html$/, '') || 'admin';
  document.documentElement.classList.add('lm', 'lm-' + page);

  const css = `
/* 1. כותרות באותיות מרווחות ("ר ש י מ ת") — בעברית זה רק מקשה לקרוא. כתב רגיל ומודגש. */
html.lm body *:not(.lgn-word):not(.lgn-word *){letter-spacing:normal!important;}

/* 2. לוח ההזמנות: סיסמה + יציאה + השם — כבר בתחתית התפריט; הפס העליון מתפנה */
html.lm-admin .topbar-right>button[onclick^="lgOpenChangePassword"],
html.lm-admin .topbar-right>button[onclick^="lgLogout"],
html.lm-admin #topbarUserName{display:none!important;}
/* אייפד לאורך (601–900): הפס העליון נשבר לשורות במקום לחרוג מהמסך */
@media(min-width:601px) and (max-width:900px){
  html.lm-admin .topbar{height:auto;min-height:56px;flex-wrap:wrap;row-gap:8px;padding-top:8px;padding-bottom:8px;}
  html.lm-admin .topbar-right{flex-wrap:wrap;row-gap:8px;}
  html.lm-admin .search-wrap{flex:1 1 220px;min-width:0;}
}

/* 3. יום עבודה: חלון ארוך — הכותרת והכפתורים תמיד על המסך, רק האמצע נגלל */
html.lm-workday .overlay{padding:12px;}
html.lm-workday .overlay>.modal{max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);display:flex;flex-direction:column;}
html.lm-workday .overlay>.modal>.mhdr,html.lm-workday .overlay>.modal>.mfoot{flex:0 0 auto;}
html.lm-workday .overlay>.modal>.mbody{flex:1 1 auto;min-height:0;overflow:auto;}

/* 4. פורטל הלקוחות בטלפון: הלשוניות בשורה אחת של כפתורים עגולים (כמו ביום עבודה), בלי עיגולי 0 */
@media(max-width:600px){
  html.lm-portal .tabs{display:flex;overflow-x:auto;gap:8px;padding:10px 12px;scrollbar-width:none;}
  html.lm-portal .tabs::-webkit-scrollbar{display:none;}
  html.lm-portal .tab{flex:0 0 auto;flex-direction:row;gap:6px;min-height:42px;padding:0 16px;border:1px solid var(--border);border-radius:999px;background:var(--surface);font-size:14px;font-weight:700;color:var(--text);}
  html.lm-portal .tab.active{background:#1a1714;border-color:#1a1714;color:#fff;}
  html.lm-portal .tab .badge{position:static;padding:0 7px;line-height:20px;border-radius:10px;}
}
html.lm-portal .tab{font-size:14px;}
html.lm-portal .badge.lm-zero{display:none;}
`;
  const st = document.createElement('style'); st.id = 'lookMoreCss'; st.textContent = css;
  (document.head || document.documentElement).appendChild(st);

  // פורטל: עיגול עם 0 — מוסתר; כשהמספר עולה הוא חוזר לבד
  if (page === 'portal') {
    const zero = () => document.querySelectorAll('.tab .badge').forEach(b => b.classList.toggle('lm-zero', b.textContent.trim() === '0'));
    const go = () => { zero(); const t = document.querySelector('.tabs'); if (t && window.MutationObserver) new MutationObserver(zero).observe(t, { subtree: true, childList: true, characterData: true }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
})();
