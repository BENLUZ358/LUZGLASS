// ═══════════════════════════════════════════════════════════════════
//  יום עבודה — מראה נקי (בן, 4/12: "גם פה אשמח לשפר את העיצוב והנוחות לעין").
//
//  רק מראה. שום כפתור, סינון או פעולה לא מוסתרים — אותם אלמנטים בדיוק,
//  מסודרים אחרת. הכל תחת body.wdc; "↩ תצוגה ישנה" (בתפריט ובתחתית הדף)
//  שומר lgWdOld=1 ומרענן — ואז הקובץ לא נוגע בכלום.
//
//  1. הלשוניות: בטלפון שורה אחת של כפתורים עגולים שגוללים בה, המספר בתוך
//     הכפתור; מספר 0 אפור ושקט, מספר אמיתי בצבע של הלשונית
//  2. הסינון: הרשימות בשתי עמודות מסודרות, אותו גובה, פינות עגולות
//  3. כותרת "הזמנות ממתינות" קטנה ושקטה; פריטים/הזמנות/סקיצות כמתג אחד
//  4. התיבה האפורה הריקה ליד הכותרת (תאריך ריק) לא מוצגת
// ═══════════════════════════════════════════════════════════════════
(function () {
  let old = false;
  try { old = localStorage.getItem('lgWdOld') === '1'; } catch (e) {}

  function setOld(v) {
    try { v ? localStorage.setItem('lgWdOld', '1') : localStorage.removeItem('lgWdOld'); } catch (e) {}
    location.reload();
  }
  window.lgWdSetOld = setOld;

  function addToggles() {
    const label = old ? '✨ תצוגה חדשה' : '↩ תצוגה ישנה';
    const nav = document.querySelector('.unav-nav');
    if (nav && !document.getElementById('wdcToggle')) {
      const a = document.createElement('a');
      a.className = 'unav-a'; a.href = '#'; a.id = 'wdcToggle';
      a.innerHTML = '<span class="ic">' + (old ? '✨' : '↩') + '</span>' + label.slice(2);
      a.onclick = e => { e.preventDefault(); setOld(!old); };
      nav.appendChild(a);
    }
    // בטלפון אין תפריט צד בדף הזה — גם קישור קטן בתחתית
    const main = document.getElementById('wdMain');
    if (main && !document.getElementById('wdcFoot')) {
      const d = document.createElement('div');
      d.id = 'wdcFoot';
      d.style.cssText = 'text-align:center;padding:18px 0 28px';
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.style.cssText = 'background:none;border:none;color:var(--muted);font-family:Heebo,sans-serif;font-size:13px;text-decoration:underline;cursor:pointer;padding:8px 12px;min-height:44px';
      b.onclick = () => setOld(!old);
      d.appendChild(b); main.appendChild(d);
    }
  }

  if (old) { addToggles(); return; }

  document.body.classList.add('wdc');

  const css = `
/* ─ 4. תאריך ריק ─ */
body.wdc .date-badge:empty{display:none;}

/* ─ 1. לשוניות ─ */
body.wdc .phase-tab .cnt.wdc-zero{background:var(--bg2)!important;color:var(--muted)!important;font-weight:600;}
@media(max-width:900px){
  body.wdc .phase-tabs{display:flex;flex-wrap:nowrap;overflow-x:auto;gap:8px;padding:10px 12px;
    border-bottom:1px solid var(--border);scrollbar-width:none;-webkit-overflow-scrolling:touch;scroll-padding:12px;}
  body.wdc .phase-tabs::-webkit-scrollbar{display:none;}
  body.wdc .phase-tab{flex:0 0 auto;flex-direction:row;gap:6px;min-height:44px;padding:0 14px;margin:0;
    border:1px solid var(--border);border-radius:999px;background:var(--surface);
    font-size:14px;font-weight:600;color:var(--text);white-space:nowrap;line-height:1;}
  body.wdc .phase-tab.active{background:var(--text);border-color:var(--text);color:var(--surface);}
  body.wdc .phase-tab .cnt{position:static;padding:0 7px;line-height:20px;min-width:20px;text-align:center;
    border-radius:999px;font-size:12px;color:#fff;}
  body.wdc .phase-tab.active .cnt.wdc-zero{background:rgba(255,255,255,.18)!important;color:var(--surface)!important;}
}

/* ─ 2. סינון ─ */
body.wdc #filterBar select,body.wdc #filterBar button{border-radius:10px!important;min-height:40px;font-size:14px!important;}
body.wdc #filterBar select{background-color:var(--bg)!important;-webkit-appearance:none;appearance:none;padding-inline-end:10px!important;padding-inline-start:28px!important;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:left 10px center;}
@media(max-width:900px){
  body.wdc #filterBar{display:grid!important;grid-template-columns:repeat(6,1fr);gap:8px!important;padding:10px 12px!important;}
  body.wdc #filterBar[style*="display: none"]{display:none!important;}
  body.wdc #filterBar > span:first-child{display:none;}
  body.wdc #filterBar select{min-width:0!important;width:100%;grid-column:span 3;}
  body.wdc #filterBar > button,body.wdc #filterBar #filterCount{grid-column:span 2;}
  body.wdc #filterBar #filterCount{align-self:center;justify-self:center;margin:0!important;font-size:14px!important;}
  body.wdc #filterBar #selectAllBtn{margin:0!important;}
  body.wdc #filterBar #selectAllBtn[style*="display: none"]{display:none!important;}
}

/* ─ 3. כותרת + מתג תצוגה ─ */
body.wdc #view-build .avail-title{letter-spacing:0;font-size:14px;font-weight:700;color:var(--text);text-transform:none;}
body.wdc #view-build .avail-title::after{display:none;}
body.wdc #bvItems,body.wdc #bvOrders,body.wdc #bvSketches{min-height:38px;padding:0 14px!important;font-size:13px!important;border-radius:0;}
body.wdc #bvItems{border-radius:0 10px 10px 0!important;}
body.wdc #bvSketches{border-radius:10px 0 0 10px!important;}
body.wdc #bvItems + #bvOrders,body.wdc #bvOrders + #bvSketches{margin-inline-start:-1px;}

/* ─ 5. מידות גדולות וברורות (בן, 4/12) — שורת הלקוח/סקיצה/מידה בכרטיס
       ב"בנה יום עבודה" וב"יום עבודה פעיל": 12 אפור → 15 מודגש ─ */
body.wdc #availableOrders div[style*="font-size:12px;color:var(--muted);margin-top:2px"],
body.wdc #workActiveContent div[style*="font-size:12px;color:var(--muted);margin-top:2px"]{
  font-size:15px!important;font-weight:700;color:var(--text)!important;line-height:1.5;}
body.wdc #availableOrders div[style*="font-size:13px;font-weight:700;color:var(--text)"]{font-size:14px!important;}

/* ─ 6. כפתורים בכרטיסים — גדולים לאצבע, פינות עגולות ─ */
body.wdc button[onclick^="toggleWorkItemDetail"],body.wdc button[onclick^="toggleOrderExpand"],
body.wdc button[onclick^="addWholeOrder"],body.wdc button[onclick^="addGroupToDraft"],
body.wdc button[onclick^="showSketchPopup"]{
  min-height:44px;padding:0 14px!important;font-size:14px!important;border-radius:10px!important;white-space:nowrap;}
/* בטלפון: בכרטיס הזמנה שלמה — השם בשורה משלו, הכפתורים מתחתיו (לא נדחס לעמודה צרה) */
@media(max-width:600px){
  body.wdc div:has(> button[onclick^="addWholeOrder"]){flex-wrap:wrap;}
  body.wdc div:has(> button[onclick^="addWholeOrder"]) > div:first-child{flex:1 1 100%!important;}
}
/* ─ 7. "יום עבודה פעיל" בתצוגת טבלה, בטלפון (בן 6/12: "לא רואה טוב") — כל שורה נהיית כרטיס:
     זכוכית + סוג למעלה, מידה גדולה, לקוח והזמנה, "ראה עוד" רחב. אותה טבלה — רק המראה ─ */
@media(max-width:600px){
  body.wdc #workActiveContent table,body.wdc #workActiveContent tbody{display:block;width:100%;}
  body.wdc #workActiveContent thead{display:none;}
  body.wdc #workActiveContent tr{display:grid;grid-template-columns:1fr auto;gap:6px 10px;align-items:center;
    background:#fff;border:1px solid var(--border)!important;border-radius:12px;padding:12px 14px;margin:0 0 8px;}
  body.wdc #workActiveContent td{display:block;padding:0!important;min-width:0;}
  body.wdc #workActiveContent td:nth-child(1){grid-column:1;grid-row:1;font-size:16px;line-height:1.3;}
  body.wdc #workActiveContent td:nth-child(3){grid-column:2;grid-row:1;align-self:start;}
  body.wdc #workActiveContent td:nth-child(3) span{font-size:13px!important;border-radius:8px;padding:4px 10px!important;}
  body.wdc #workActiveContent td:nth-child(2){grid-column:1/-1;grid-row:2;font-size:22px;font-weight:800;color:var(--text);}
  body.wdc #workActiveContent td:nth-child(4){grid-column:1;grid-row:3;font-size:14px;line-height:1.35;color:var(--text)!important;}
  body.wdc #workActiveContent td:nth-child(5){grid-column:2;grid-row:3;font-size:14px;font-weight:700;color:var(--text)!important;
    max-width:45vw;overflow-wrap:anywhere;text-align:left;}
  body.wdc #workActiveContent td:nth-child(6){grid-column:1/-1;grid-row:4;}
  body.wdc #workActiveContent td:nth-child(6) button{width:100%;min-height:44px;border-radius:10px;font-size:14px!important;font-weight:700;}
}
`;
  const st = document.createElement('style');
  st.id = 'wdcCss'; st.textContent = css;
  document.head.appendChild(st);

  // מספר 0 → אפור; מתעדכן לבד בכל ציור מחדש
  function markZero() {
    document.querySelectorAll('.phase-tab .cnt').forEach(c => {
      c.classList.toggle('wdc-zero', String(c.textContent).trim() === '0');
    });
  }
  // הלשונית הפעילה תמיד בתוך המסך (בשורה שגוללים בה)
  function showActive() {
    const a = document.querySelector('.phase-tab.active');
    if (a && a.scrollIntoView && window.matchMedia('(max-width:900px)').matches)
      a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function init() {
    // המתג של פריטים/הזמנות/סקיצות — בלי רווח בין הכפתורים
    const bv = document.getElementById('bvItems');
    if (bv && bv.parentElement) bv.parentElement.style.gap = '0';
    addToggles();
    markZero();
    const tabs = document.querySelector('.phase-tabs');
    if (tabs) {
      new MutationObserver(markZero).observe(tabs, { subtree: true, childList: true, characterData: true });
      new MutationObserver(showActive).observe(tabs, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
