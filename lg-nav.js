// ═══════════════════════════════════════════════════════════════════
//  lg-nav.js — התפריט הצדדי + הלוגו למעלה, אחד לכל המסכים (בן, 7/12)
//
//  בן בחר "הצעה 3 — קיצורים גדולים", והחשובים גלויים למעלה:
//    תחנת בדיקה · תחנת חשבוניות · מאגר עבודה · שרטט · יום עבודה (+ לוח הזמנות)
//  תור סקיצות פחות חשוב בתפריט — בן נכנס אליו מהלוח הראשי.
//  הלוגו LuzGlass (בתפריט ובפס העליון) תמיד מחזיר ללוח ההזמנות — admin.html.
//
//  המזהים הישנים נשמרים (sqNav, navHsCorr, navAgents, navUsers, navBuilder,
//  sidebarUserName) — הקוד של admin.html ממשיך לעדכן אותם בלי שינוי.
//  פתיחה/סגירה נשארת של כל דף (unavOpen/unavClose שלו).
// ═══════════════════════════════════════════════════════════════════
(function () {
  'use strict';
  const HOME = 'admin.html';
  //  שם הדף בלי .html — גם בכתובת בלי סיומת, ובערכת הבדיקה (harness.html?p=...)
  const bare = s => String(s || '').toLowerCase().replace(/\.html$/, '') || 'admin';
  let file = location.pathname.split('/').pop();
  if (/harness\.html$/i.test(file)) file = new URLSearchParams(location.search).get('p');
  file = bare(file);
  const onAdmin = file === 'admin' || file === 'index';

  // a — לאן; act — פעולה בתוך admin.html (במקום מעבר דף)
  const MAIN = [
    { id: 'board', t: 'לוח הזמנות', ic: 'kanban', a: HOME, act: "setView('kanban',this)", page: HOME },
    { id: 'cs', t: 'תחנת בדיקה', ic: 'search', a: 'check-station.html' },
    { id: 'inv', t: 'תחנת חשבוניות', ic: 'receipt', a: 'invoices.html' },
    { id: 'opty', t: 'מאגר עבודה', ic: 'layers', a: 'opty.html' },
    { id: 'drafter', t: 'שרטט', ic: 'pencil', a: 'drafter.html' },
    { id: 'wd', t: 'יום עבודה', ic: 'factory', a: 'workday.html' },
  ];
  const MORE = [
    { domId: 'sqNav', t: 'תור סקיצות', ic: 'ruler', a: HOME, act: 'openSketchQueue()' },
    { t: 'תיקון הזמנות', ic: 'clipboard', a: 'hs-corrections.html', count: 'navHsCorr' },
    { t: 'סוכנים', ic: 'bolt', a: 'agents.html', count: 'navAgents' },
    { t: 'הדפסות', ic: 'printer', a: 'prints.html' },
    { t: 'מחירונים', ic: 'wallet', a: 'pricelists.html' },
    { t: 'סיכום יום', ic: 'chart', act: 'openDailySummary()', adminOnly: true },
    { domId: 'navUsers', t: 'משתמשים', ic: 'users', act: 'openUserMgmt()', adminOnly: true, hidden: true },
    { domId: 'navBuilder', t: 'בונה סקיצות · בפיתוח', ic: 'ruler', a: 'sketch-demo.html', adminOnly: true, hidden: true },
  ];

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // בתוך admin.html פעולה מקומית; בדף אחר — קישור
  function attrs(x) {
    if (onAdmin && x.act) return 'href="#" onclick="event.preventDefault();' + esc(x.act) + ';if(window.innerWidth<=900&&window.unavClose)unavClose()"';
    return 'href="' + esc(x.a || HOME) + '"';
  }
  const isHere = x => !!(x.page || x.a) && bare(x.page || x.a) === (file === 'index' ? 'admin' : file);

  const brand = cls => '<a class="lgn-brand ' + (cls || '') + '" href="' + HOME + '" title="ללוח ההזמנות" aria-label="LuzGlass — ללוח ההזמנות">'
    + '<span class="lgn-mark" aria-hidden="true"></span><span class="lgn-word">Luz<span>Glass</span></span></a>';

  const CSS = `
#unavSidebar.lgn{width:256px;background:#1a1714;color:#f7f4ef;font-family:Heebo,sans-serif;}
@media(max-width:900px){#unavSidebar.lgn{width:min(312px,88vw);}}
.lgn-head{padding:18px 14px 10px;display:flex;align-items:center;gap:10px;}
.lgn-brand{display:inline-flex;align-items:center;gap:9px;text-decoration:none;color:#f7f4ef;border-radius:10px;-webkit-tap-highlight-color:transparent;}
.lgn-brand:hover .lgn-word{color:#fff;}
.lgn-mark{width:32px;height:32px;border-radius:9px;background:linear-gradient(135deg,#d4b04a,#8a6a1c);position:relative;flex:0 0 auto;}
.lgn-mark:before{content:"";position:absolute;inset:7px 9px;border:2px solid #1a1714;border-radius:2px;}
.lgn-mark:after{content:"";position:absolute;left:12px;top:10px;width:2px;height:13px;background:#1a1714;transform:rotate(35deg);opacity:.7;}
.lgn-word{font-family:'Playfair Display',Georgia,serif;font-weight:900;font-size:21px;letter-spacing:.2px;color:#f7f4ef;line-height:1;}
.lgn-word span{color:#d4b04a;}
.lgn-sub{font-size:12px;color:rgba(247,244,239,.5);margin:2px 14px 8px;min-height:0;}
.lgn-sub:empty{display:none;}
.lgn-cap{font-size:12px;font-weight:800;color:rgba(212,176,74,.85);padding:10px 16px 6px;letter-spacing:.3px;}
.lgn-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;padding:0 12px;}
.lgn-t{position:relative;min-height:78px;border-radius:12px;background:#27221d;border:1px solid rgba(255,255,255,.08);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:8px 4px;font-size:12.5px;font-weight:700;color:rgba(247,244,239,.9);text-align:center;line-height:1.15;text-decoration:none;transition:background .15s,transform .1s;-webkit-tap-highlight-color:transparent;}
.lgn-t:hover{background:#332c25;}
.lgn-t:active{transform:scale(.97);}
.lgn-t .ic{font-size:25px;color:#d4b04a;display:inline-flex;}
.lgn-t.active{background:#d4b04a;color:#1a1714;border-color:#d4b04a;}
.lgn-t.active .ic{color:#1a1714;}
nav.lgn-list{flex:1;padding:6px 0 8px;margin-top:10px;border-top:1px solid rgba(255,255,255,.07);}
nav.lgn-list>a{display:flex;align-items:center;gap:12px;min-height:42px;padding:0 18px;font-size:14px;font-weight:500;color:rgba(247,244,239,.7);text-decoration:none;background:none;border:none;width:100%;text-align:right;font-family:Heebo,sans-serif;cursor:pointer;}
nav.lgn-list>a:hover{background:rgba(255,255,255,.05);color:#f7f4ef;}
nav.lgn-list>a.active{background:rgba(212,176,74,.14);color:#e9cf7c;font-weight:700;}
nav.lgn-list>a .ic{font-size:17px;color:rgba(247,244,239,.5);flex-shrink:0;display:inline-flex;}
.lgn .count.alert{margin-inline-start:auto;background:#d64545;color:#fff;font-size:12px;font-weight:800;min-width:22px;height:22px;line-height:22px;padding:0 6px;border-radius:11px;text-align:center;}
.lgn-bot{padding:10px 12px 16px;border-top:1px solid rgba(255,255,255,.08);}
.lgn-bot .lgn-user{font-size:12px;color:rgba(247,244,239,.5);padding:0 4px 8px;}
.lgn-bot .lgn-user:empty{display:none;}
.lgn-btns{display:flex;gap:8px;}
.lgn-btns a{flex:1;min-height:42px;border-radius:10px;border:1px solid rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center;gap:6px;font-size:13px;font-weight:600;color:rgba(247,244,239,.78);text-decoration:none;}
.lgn-btns a:hover{background:rgba(255,255,255,.06);}
.lgn-btns a.out:hover{color:#f08a7e;border-color:rgba(240,138,126,.4);}
/* הלוגו בפס העליון — רק כשהתפריט מקופל (טאבלט/טלפון); במחשב הוא בראש התפריט */
.lgn-top{display:none;background:#1a1714;padding:5px 10px 5px 8px;border-radius:10px;gap:7px;flex:0 0 auto;}
.lgn-top .lgn-mark{width:24px;height:24px;border-radius:7px;}
.lgn-top .lgn-mark:before{inset:5px 7px;}
.lgn-top .lgn-mark:after{left:9px;top:7px;height:10px;}
.lgn-top .lgn-word{font-size:16px;}
.lgn-burger{display:none;background:none;border:none;cursor:pointer;padding:8px 6px;flex-direction:column;gap:4px;min-width:40px;min-height:40px;align-items:center;justify-content:center;}
.lgn-burger span{display:block;width:20px;height:2px;background:currentColor;border-radius:1px;}
@media(max-width:900px){ .lgn-top{display:inline-flex;} .lgn-burger{display:flex;} }
.lgn-top.lgn-show{display:inline-flex;}
@media(max-width:600px){ .lgn-top.lgn-show .lgn-word{display:none;} }
@media(max-width:380px){ .lgn-top .lgn-word{font-size:14px;} }
/* שרטט: הפס הכהה שלו כבר קיים — הלוגו בתוכו בלי רקע נוסף */
.unav-topbar .lgn-top{background:none;padding:0;}
.unav-topbar .lgn-pg{color:rgba(247,244,239,.75);font-size:14px;font-weight:700;margin-inline-start:auto;margin-inline-end:12px;}
`;

  function build() {
    const sb = document.getElementById('unavSidebar');
    if (!sb || sb.classList.contains('lgn')) return;
    // שם המשתמש — admin.html כותב אותו ל-#sidebarUserName; שומרים את מה שכבר נכתב
    const oldUser = document.getElementById('sidebarUserName');
    const userTxt = oldUser ? oldUser.textContent : '';
    const tiles = MAIN.map(x => '<a class="lgn-t' + (isHere(x) ? ' active' : '') + '" ' + attrs(x) + '>'
      + '<span class="ic" data-icon="' + x.ic + '"></span>' + esc(x.t) + '</a>').join('');
    const rows = MORE.filter(x => onAdmin || !x.adminOnly).map(x => '<a ' + (x.domId ? 'id="' + x.domId + '" ' : '')
      + attrs(x) + (x.hidden ? ' style="display:none"' : '') + (isHere(x) && !x.act ? ' class="active"' : '') + '>'
      + '<span class="ic" data-icon="' + x.ic + '"></span>' + esc(x.t)
      + (x.count ? '<span id="' + x.count + '"></span>' : '') + '</a>').join('');
    sb.classList.add('lgn');
    sb.innerHTML = '<div class="lgn-head">' + brand() + '</div>'
      + '<div class="lgn-cap">הכי בשימוש</div><div class="lgn-grid">' + tiles + '</div>'
      + '<nav class="unav-nav lgn-list" aria-label="עוד מסכים">' + rows + '</nav>'
      + '<div class="lgn-bot"><div class="lgn-user" id="sidebarUserName">' + esc(userTxt) + '</div><div class="lgn-btns">'
      + '<a href="#" onclick="event.preventDefault();if(window.lgOpenChangePassword)lgOpenChangePassword()"><span data-icon="key"></span>סיסמה</a>'
      + '<a href="#" class="out" onclick="event.preventDefault();if(window.lgLogout)lgLogout();else location.href=\'login.html\'"><span data-icon="logout"></span>יציאה</a>'
      + '</div></div>';
  }

  // הלוגו בפס העליון של כל דף
  function topBrand() {
    if (document.querySelector('.lgn-top')) return;
    const unavTop = document.querySelector('.unav-topbar');      // שרטט
    if (unavTop) {
      const old = unavTop.querySelector('.lg');
      const holder = document.createElement('div');
      holder.innerHTML = brand('lgn-top');
      if (old) old.replaceWith(holder.firstChild); else unavTop.prepend(holder.firstChild);
      return;
    }
    const tb = document.querySelector('.topbar');
    if (!tb) return;
    const ham = tb.querySelector('.hamburger');                    // לוח הזמנות
    const holder = document.createElement('div');
    holder.innerHTML = brand('lgn-top');
    const b = holder.firstChild;
    if (ham) { ham.after(b); return; }
    // מסכים בלי תפריט צד (מאגר עבודה, חשבוניות, הדפסות, מחירונים...) — הלוגו ליד חץ החזרה, תמיד גלוי
    const back = !document.getElementById('unavSidebar') && tb.querySelector('a[href="admin.html"]');
    if (back) { b.classList.add('lgn-show'); back.after(b); return; }
    const left = tb.querySelector('.topbar-left');                  // יום עבודה — לא היה כפתור תפריט בטלפון
    if (left && document.getElementById('unavSidebar')) {
      const bg = document.createElement('button');
      bg.type = 'button'; bg.className = 'lgn-burger'; bg.setAttribute('aria-label', 'פתח תפריט');
      bg.innerHTML = '<span></span><span></span><span></span>';
      bg.onclick = () => window.unavOpen && window.unavOpen();
      left.prepend(b); left.prepend(bg);
    }
  }

  function init() {
    if (!document.getElementById('lgnCss')) {
      const st = document.createElement('style'); st.id = 'lgnCss'; st.textContent = CSS;
      document.head.appendChild(st);
    }
    build(); topBrand();
    // תחנת בדיקה — אין בה תפריט, רק הלוגו בפס: לחיץ ללוח
    const tbl = document.querySelector('.tb-logo');
    if (tbl && !tbl.closest('a')) {
      const a = document.createElement('a');
      a.href = HOME; a.title = 'ללוח ההזמנות'; a.style.cssText = 'color:inherit;text-decoration:none';
      tbl.replaceWith(a); a.appendChild(tbl);
    }
  }
  window.lgNavInit = init;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
