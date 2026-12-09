//  ════════════════════════════════════════════════════════════════════════
//  Mirala — mirala-app.js · כל המסכים של האתר (בן, 8/12). העיצוב: docs/mirala/design-3.html (אושר).
//  מחירים, מגבלות וזמנים — רק דרך mirala-core.js. הנתונים: GET /api/mirala?a=catalog.
//  הסל נשמר ב-localStorage['miralaCart']; המחיר שנגבה מחושב מחדש בשרת.
//  ════════════════════════════════════════════════════════════════════════
(function () {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const Q = new URLSearchParams(location.search), PREVIEW = Q.get('preview') || '';
const API = (a, extra) => '/api/mirala?a=' + a + (PREVIEW ? '&preview=' + encodeURIComponent(PREVIEW) : '') + (extra || '');

let CAT = null, PR = {}, ST = {};
const DS = { round: 'קוטר בלבד' };
const SHAPES = MIRALA_SHAPES.map(s => Object.assign({ ds: DS[s.id] || (s.w0 ? `דגם ${s.w0}×${s.h0}` : 'רוחב וגובה') }, s));
const FEATURED = ['rect', 'round', 'oval', 'z34', 'z36', 'z33'];   //  בבית — 6 בלבד; כל ה-40 בעמוד המראות
//  יחס רוחב/גובה לתמונה קטנה: צורות זגאגי לפי הדגם, השאר 60×90
const ratioOf = s => s.one ? 1 : s.w0 ? s.w0 / s.h0 : 60 / 90;
function thumb(s, box, o) { const r = ratioOf(s), w = r >= box[0] / box[1] ? box[0] : Math.round(box[1] * r), h = r >= box[0] / box[1] ? Math.round(box[0] / r) : box[1];
  return mirSvg(s.id, w, h, Object.assign({ shadow: false }, o)); }
//  צורה שירדה מהאתר (סל ישן) — לא 'מלבן' (סקירה, 9/12)
const sh = id => SHAPES.find(s => s.id === id) || { id, nm: 'דגם שהוסר', kind: 'shape', one: false, ds: '' };

//  צבע לדוגמה לפי שם הזכוכית (משוער — "הצבע במסך משוער")
function swatch(nm) {
  nm = String(nm || '');
  if (/לקובל/.test(nm)) return 'linear-gradient(135deg,#1c1917,#3f3a35)';
  if (/מושחר|פומה|אפור/.test(nm)) return 'linear-gradient(135deg,#5b5f63,#8d9196)';
  if (/ברונזה/.test(nm)) return 'linear-gradient(135deg,#8a6a48,#b8957a)';
  if (/חלבי|סאטן|מט/.test(nm)) return 'linear-gradient(135deg,#e9ecee,#f6f7f8)';
  if (/אקסטרה|קליר/.test(nm)) return 'linear-gradient(135deg,#eef6f7,#fff)';
  return 'linear-gradient(135deg,#dfe9ec,#f7fbfc)';
}
const isLac = g => g && /לקובל/.test(g.nm || '');
const glassOf = sku => ((CAT && CAT.tblGlass) || []).find(g => g.sku === sku);

// ===== מצב =====
const S = { shape: 'rect', w: 0, h: 0, thick: 5, hang: 'glue', led: false, ledColor: 'warm', power: '', install: false, step: 0, flip: false, hole: false, adv: false };
const T = { sku: '', lac: 0, shape: 'rect', w: 120, h: 70, corners: false, temp: true, under: 'legs', install: false, step: 0 };
let CART = [];
try { CART = JSON.parse(localStorage.getItem('miralaCart') || '[]'); if (!Array.isArray(CART)) CART = []; } catch (e) { CART = []; }
function saveCart() { try { localStorage.setItem('miralaCart', JSON.stringify(CART)); } catch (e) {} updCart(); }
window.S = S; window.T = T;                                           // לבדיקות

const fmt = n => '₪' + Math.round(n).toLocaleString('he-IL');
const plus = n => `<span dir="ltr">+${fmt(n)}</span>`;
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? Math.round(n * 2) / 2 : 0; };
const L = () => Object.assign({ min: 10, maxW: 320, maxH: 222, floatMaxKg: 35 }, ST.limits || {});

const mirItem = s => ({ type: 'mir', shape: s.shape, w: s.w, h: sh(s.shape).one ? s.w : s.h, thick: s.thick, hang: s.hang, led: !!s.led, ledColor: s.led ? s.ledColor || 'warm' : '', power: s.led ? s.power || '' : '', install: !!s.install, flip: !!s.flip });
const delOn = () => miralaDeliveryOn(ST);
function tblItem(t) { const g = glassOf(t.sku), lc = (ST.lacobel || [])[t.lac];
  return { type: 'tbl', sku: t.sku, lac: isLac(g) && lc ? lc.code || lc.name : '', shape: t.shape, w: t.w, h: t.shape === 'round' ? t.w : t.h, corners: !!t.corners, temp: !!t.temp, under: t.under, install: false }; }
const priceOf = it => miralaPrice(it, PR, ST);
const leadOf = it => miralaLead(it, ST);
const mmOf = it => it.type === 'mir' ? it.thick : ((glassOf(it.sku) || {}).mm || 8);
const canTemp = sku => !!((PR.tbl || {})[sku] || {}).temp;
const canPlain = sku => !!((PR.tbl || {})[sku] || {}).plain;

// ===== ציור צורה =====
let gid = 0;
function mirSvg(shape, w, h, o = {}) {
  const id = 'm' + (gid++), pad = 6, frame = o.led ? '#E8C27A' : '#B8A88E', d = miralaPath(shape, w, h);
  return `<svg width="${w + pad * 2}" height="${h + pad * 2}" viewBox="${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}" aria-hidden="true" ${o.led ? 'style="filter:drop-shadow(0 0 12px rgba(232,194,122,.8))"' : ''}>
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D3DDE1"/><stop offset=".5" stop-color="#F8FBFC"/><stop offset="1" stop-color="#B7C4CA"/></linearGradient></defs>
    ${o.shadow !== false ? `<path d="${d}" transform="translate(4 6)" fill="rgba(60,45,30,.14)"/>` : ''}
    <path d="${d}" fill="url(#${id})" stroke="${frame}" stroke-width="${o.led ? 2.5 : 1.2}"/>
    <path d="M${w * .18} ${h * .62} L${w * .42} ${h * .3}" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}
const person = h => `<svg width="${h * .28}" height="${h}" viewBox="0 0 28 100" aria-hidden="true"><circle cx="14" cy="8" r="7" fill="#CDBFAA" opacity=".8"/><path d="M5 20 Q14 16 23 20 L22 58 L19 100 H15 L14 64 L13 100 H9 L6 58 Z" fill="#CDBFAA" opacity=".8"/></svg>`;

// ===== וואטסאפ =====
function wa(text) {
  if (!CAT || !CAT.wa) { location.hash = 'help'; toast('כתבו לנו — הפרטים בעמוד העזרה'); return; }
  window.open('https://wa.me/' + CAT.wa + (text ? '?text=' + encodeURIComponent(text) : ''), '_blank', 'noopener');
}

// ===== ניווט =====
const SCR = ['home', 'mirrors', 'cfg', 'table', 'cart', 'checkout', 'status', 'help', 'menu'];
let ROUTE_ARG = '';
function go(hash) {
  v3dClose();
  if (!CAT) return;
  //  קישור המעקב עובד גם כשהאתר סגור (סקירה I4) — הלקוח שכבר שילם תמיד רואה את ההזמנה
  if (!CAT.on && !/^status\//.test(String(hash || ''))) return soon();
  let [name, arg] = String(hash || '').split('/');
  ROUTE_ARG = arg || '';
  if (!SCR.includes(name)) name = 'home';
  document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === 's-' + name));
  const nav = name === 'cfg' ? 'mirrors' : name === 'checkout' || name === 'status' ? 'cart' : name;
  document.querySelectorAll('.bnav a').forEach(a => a.classList.toggle('on', a.dataset.n === nav));
  document.body.classList.toggle('focus', ['cfg', 'table', 'checkout'].includes(name));
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (name === 'cfg') renderCfg(); else if (name === 'table') renderT(); else hideBar();
  if (name === 'cart') renderCart(); if (name === 'checkout') renderCo(); if (name === 'status') renderStatus();
}
function soon() {
  document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === 's-soon'));
  $('bnav').hidden = true; document.querySelector('.fab').hidden = true; hideBar();
  document.querySelectorAll('.hdr .hbtn').forEach(b => b.hidden = true);
}
addEventListener('hashchange', () => go(location.hash.slice(1)));
addEventListener('scroll', () => $('hdr').classList.toggle('sc', scrollY > 4), { passive: true });
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) { location.hash = g.dataset.go; return; }
  if (e.target.closest('[data-wa]')) { e.preventDefault(); wa(''); }
});
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('on'), 2200); }

// ===== פס מחיר =====
const bar = $('pbar');
function showBar(tot, sub, next, onNext, onBack) {
  bar.classList.add('on'); document.body.classList.add('has-pbar');
  $('pTot').textContent = tot; $('pSub').textContent = sub;
  const n = $('pNext'); n.textContent = next; n.onclick = onNext; $('pBack').onclick = onBack;
}
function hideBar() { bar.classList.remove('on'); document.body.classList.remove('has-pbar'); }

// ===== בית + קולקציה =====
function fromPrice(s) { const r = ratioOf(s), w = s.one ? 50 : r >= 1 ? 90 : Math.round(90 * r * 2) / 2, h = s.one ? 50 : r >= 1 ? Math.round(90 / r * 2) / 2 : 90, p = priceOf({ type: 'mir', shape: s.id, w, h, thick: 5, hang: 'glue' });
  return `${s.one ? 'קוטר ' + w : w + '×' + h} ${p ? 'מ-<b style="color:var(--ink)">' + fmt(p.total) + '</b>' : ''}`; }
function renderHome() {
  $('heroArt').innerHTML = `<div style="display:flex;align-items:flex-end;gap:22px">${mirSvg('z34', 95, 190)}${person(150)}${mirSvg('z36', 120, 130)}</div>`;
  $('homeShapes').innerHTML = FEATURED.map(sh).map(s => `<a class="card pcard" href="#cfg" data-shape="${s.id}"><div class="im">${thumb(s, [100, 130])}</div><div class="tx"><div class="nm">${s.nm}</div><div class="pr">${fromPrice(s)}</div></div></a>`).join('');
  $('tileMirror').innerHTML = mirSvg('z34', 30, 60, { shadow: false });
  $('tileTable').innerHTML = `<svg width="70" height="40" aria-hidden="true"><rect x="2" y="6" width="66" height="22" rx="11" fill="#9AA7AD" opacity=".6"/></svg>`;
  const ld = ST.lead || {};
  const st = document.querySelector('#s-home .steps .step:last-child span');
  //  משלוח עם מתג (בן, 9/12): הטקסטים מההגדרות, לא "משלוח לכל המרכז" קבוע
  const zn = ((ST.ship || {}).zones || []).map(z => z.name).filter(Boolean);
  $('heroEye').textContent = delOn() ? 'ישר מהמפעל · משלוח ל' + (zn.length ? zn.join(', ') : 'אזורים נבחרים') : 'ישר מהמפעל · איסוף עצמי מהמפעל · משלוחים בקרוב';
  const hp = document.querySelector('#s-home .hero p'); if (hp) hp.textContent = 'בוחרים צורה, מקלידים מידה, רואים מחיר מיד. אנחנו חותכים ומלטשים' + (delOn() ? ' ומביאים אליכם.' : ', ואתם אוספים מהמפעל.');
  if (st) st.textContent = `מוכן תוך ${ld.cut || 2}–${ld.temp || 5} ימי עסקים${delOn() ? ', משלוח יום–יומיים אחרי' : ', איסוף עצמי מהמפעל'}. עדכונים בוואטסאפ.`;
}
function renderMirrors(f = 'all') {
  const list = SHAPES.filter(s => f === 'all' || (f === 'shape' && s.kind === 'shape') || (f === 'rect' && s.kind === 'rect') || f === 'float');
  $('mirGrid').innerHTML = list.map(s => `<a class="card gcard" href="#cfg" data-shape="${s.id}" ${f === 'float' ? 'data-float="1"' : ''}><div class="im">${thumb(s, [130, 150])}</div><div class="tx"><div class="nm">${s.nm}</div><div class="pr">${fromPrice(s)}</div></div></a>`).join('');
}
document.addEventListener('click', e => {
  const c = e.target.closest('.chip'); if (c) { document.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === c)); renderMirrors(c.dataset.f); return; }
  const a = e.target.closest('[data-shape]'); if (a && a.tagName === 'A') { pickShape(a.dataset.shape); S.step = 1; if (a.dataset.float) S.hang = 'float'; }
});

// ===== מגדיר מראה =====
//  צורת זגאגי: מידת הדגם נכנסת כהתחלה (בן, 9/12); מעבר בין צורות לא מוחק מידה שהלקוח הקליד
function pickShape(id) { const was = sh(S.shape); S.shape = id; S.flip = false; const s = sh(id);
  if (s.w0 && (!S.w || was.w0 && S.w === was.w0 && S.h === was.h0)) { S.w = s.w0; S.h = s.h0; } else if (s.one && S.w) S.h = S.w; }
//  ===== הדמיה בחדר כמו בזגאגי (בן, 9/12) — בתוך המגדיר, מתעדכנת לבד 0.4 שנ' אחרי כל שינוי (כמו mirror-controls של זגאגי) =====
//  ההדמיה עצמה של זגאגי (mirala/zg). אין מידה תקינה → הציור הפשוט. מכשיר בלי תלת־ממד → הציור הפשוט + הערה, ולא מנסים שוב
let V3D = null, v3dView = 'angle', v3dSeq = 0, v3dBack = null, v3dKey = '', v3dOff = false, v3dT = 0;
//  מסגרת התמונה כמו mirrorFrame של זגאגי: מראה גבוהה מקבלת יותר מרוחב הטלפון
const v3dFrame = (w, h) => { const r = h / w; return r >= 2.2 ? [720, 1200] : r > 1.2 ? [900, 1200] : [1200, 900]; };
//  מתיחה רחוקה מהדגם (יותר מ-30% ביחס רוחב/גובה) — הערה רכה, לא חסימה (מועצה, 9/12)
function stretchNote() { const n = $('stretchNote'), s = sh(S.shape); if (!n) return;
  n.hidden = !(s.w0 && S.w && S.h && Math.abs(Math.log((S.w / S.h) / (s.w0 / s.h0))) > Math.log(1.3)); }
function v3dReset() { const d = $('draw'); d.classList.remove('real', 'busy'); d.style.aspectRatio = ''; $('v3lImg').hidden = true; $('v3lSt').hidden = true; }
function v3dLive() {
  const it = mirItem(S), ok = !v3dOff && hasSize() && miralaSizeCheck(it, ST).ok, p = ok && miralaViewPayload(it);
  $('v3lBar').hidden = !p;
  if (!p) { clearTimeout(v3dT); v3dSeq++; v3dKey = ''; v3dReset(); return; }
  const key = JSON.stringify([p, v3dView]); if (key === v3dKey) return; v3dKey = key;
  document.querySelectorAll('[data-v3d]').forEach(b => b.classList.toggle('on', b.dataset.v3d === v3dView));
  const d = $('draw'), st = $('v3lSt'), seq = ++v3dSeq; clearTimeout(v3dT);
  d.classList.add('busy'); st.hidden = false; st.textContent = d.classList.contains('real') ? 'מעדכנים…' : 'מכינים הדמיה… בפעם הראשונה זה לוקח כמה שניות';
  v3dT = setTimeout(async () => {
    try {
      const mod = window.MiralaView || (V3D = V3D || await import('./view3d.js'));
      const blob = await Promise.race([mod.render(it, { view: v3dView }), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 25000))]);
      if (seq !== v3dSeq) return;
      const img = $('v3lImg'), [fw, fh] = v3dFrame(p.mirror.widthMm, p.mirror.heightMm);
      if (img.src && img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob); img.hidden = false;
      img.alt = `מראה ${sh(it.shape).nm} ${sh(it.shape).one ? 'קוטר ' + it.w : it.w + '×' + it.h} ס"מ בחדר רחצה לדוגמה`;
      d.style.aspectRatio = fw + '/' + fh; d.classList.add('real'); d.classList.remove('busy'); st.hidden = true;
    } catch (e) {
      if (seq !== v3dSeq) return;
      v3dOff = true; v3dKey = ''; v3dReset(); $('v3lBar').hidden = true;
      const n = $('v3lNote'); n.hidden = false; n.textContent = 'הדמיה בחדר לא נתמכת במכשיר הזה — הציור מראה את הצורה והמידה.';
    }
  }, 400);
}
function v3dOpen() { const src = $('v3lImg').getAttribute('src'); if (!src) return;
  v3dBack = document.activeElement; $('v3dImg').src = src; $('v3dImg').alt = $('v3lImg').alt;
  $('v3d').hidden = false; document.body.style.overflow = 'hidden'; $('v3dClose').focus(); }
function v3dClose() { if ($('v3d').hidden) return; $('v3d').hidden = true; document.body.style.overflow = ''; if (v3dBack && v3dBack.focus) v3dBack.focus(); }
document.addEventListener('click', e => {
  if (e.target.id === 'v3lImg') { v3dOpen(); return; }
  if (e.target.closest('#v3dClose') || e.target.id === 'v3d') { v3dClose(); return; }
  const v = e.target.closest('[data-v3d]'); if (v && v.dataset.v3d !== v3dView) { v3dView = v.dataset.v3d; v3dLive(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') v3dClose(); });

const STEPS = ['צורה', 'מידה', 'תליה ותוספות', 'סיכום'];
function prog(el, lab, steps, i) {
  $(el).innerHTML = steps.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('');
  $(lab).innerHTML = `<span>שלב ${i + 1} מתוך ${steps.length}</span><b>${steps[i]}</b>`;
}
function drawMirror() {
  stretchNote(); v3dLive();
  const box = $('d2'), one = sh(S.shape).one, empty = !S.w || (!one && !S.h);
  const w = S.w || 60, h = one ? w : (S.h || 90), room = 230;
  const cw = $('draw').clientWidth || 340, ch = 290;
  const sc = Math.min((ch - 40) / Math.max(room, h + 20), (cw - 90) / Math.max(w, 1));
  const W = Math.max(20, w * sc), H = Math.max(20, h * sc), bottom = Math.max(22, 22 + (150 - h / 2) * sc);
  box.innerHTML = `<div class="floor"></div>
    <div style="position:absolute;bottom:${bottom}px;left:50%;transform:translateX(-50%)${S.flip ? ' scaleX(-1)' : ''};opacity:${empty ? .35 : 1};transition:all .35s var(--ease)">${mirSvg(S.shape, W, H, { led: S.led })}</div>
    <div style="position:absolute;bottom:22px;inset-inline-start:18px;opacity:.45">${person(170 * sc)}</div>
    <span class="dlabel" style="top:10px;left:50%;transform:translateX(-50%)">${empty ? 'הקלידו מידה' : (one ? 'קוטר ' + w : w + ' × ' + h) + ' ס"מ'}</span>`;
}
const hasSize = () => S.w && (sh(S.shape).one || S.h);
//  מידה בטווח (בלי לבדוק לד/תליה — הם בשלב שלהם). בן 9/12: 700×1500 קיבל מחיר ₪68,250 — מחוץ לטווח אין מחיר
function sizeValid(w, h) { const it = Object.assign(mirItem(S), w ? { w, h: sh(S.shape).one ? w : h } : {}); return !!(it.w && it.h) && miralaSizeCheck(it, Object.assign({}, ST, { ledOn: true })).ok; }
//  הקלידו במ"מ? (700×1500 → 70×150) — רק כשהמידה לא בטווח ואחרי חלוקה ב-10 היא כן
function mmGuess() { if (!hasSize() || sizeValid()) return null; const w = num(S.w / 10), h = sh(S.shape).one ? w : num(S.h / 10); return sizeValid(w, h) ? [w, h] : null; }
function mmFix() { const box = $('mmFix'); if (!box) return; const g = mmGuess();
  box.innerHTML = g ? `<button class="linkbtn" data-mm="1">הקלדתם במילימטרים? לחצו לתקן ל-${sh(S.shape).one ? 'קוטר ' + g[0] : g[0] + ' × ' + g[1]} ס"מ</button>` : ''; }
function cfgBar() {
  mmFix();
  const it = mirItem(S), ok = hasSize() && sizeValid(), p = ok ? priceOf(it) : null, k = ok ? miralaWeight(it.w, it.h, it.thick) : 0, mn = ST.minPol || 0.2;
  const sub = hasSize() && !ok ? `המידה מחוץ לטווח — בין ${L().min} ל-${L().maxW}×${L().maxH} ס"מ` : p ? `${p.m2.toFixed(2)} מ"ר${p.m2 < mn ? ' · מחיר מינימום למראה קטנה' : ''} · ~${k} ק"ג · מוכן תוך ${leadOf(it)} ימי עסקים` : 'המחיר יופיע אחרי שתקלידו מידה';
  const last = S.step === STEPS.length - 1;
  if (S.step === 1 && S.hole) {
    showBar('הצעת מחיר', 'מראה עם חור — נחזור אליכם עם מחיר', 'שלחו בוואטסאפ',
      () => wa(`שלום, אשמח להצעת מחיר למראה ${sh(S.shape).nm} ${hasSize() ? (sh(S.shape).one ? 'קוטר ' + S.w : S.w + '×' + S.h) + ' ס"מ' : ''} עם חור (לשקע/ברז).`),
      () => { S.step--; renderCfg(); });
    return;
  }
  showBar(p ? fmt(p.total) : '—', sub, last ? 'הוסף לסל' : 'המשך',
    () => { if (S.step >= 1 && !sizeOk()) { if (S.step > 1) { S.step = 1; renderCfg(); sizeOk(); } return; }
            if (last) { addMirror(); return; } S.step++; renderCfg(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    () => { if (S.step === 0) { location.hash = 'mirrors'; return; } S.step--; renderCfg(); });
}
function sizeOk() {
  const it = mirItem(S), r = miralaSizeCheck(it, Object.assign({}, ST, { ledOn: true }));   // לד/תליה נבדקים בשלב שלהם
  const sizeBad = !r.ok && /מידה/.test(r.err);
  const e = $('sErr'); if (e) e.classList.toggle('on', sizeBad);
  if (!sizeBad && r.ok) { S.w = it.w; if (!sh(S.shape).one) S.h = it.h; }
  return !sizeBad;
}
function stepper(k, label, v, hint) {
  return `<div class="fld"><label for="in-${k}">${label}</label><div class="stp"><button data-dec="${k}" aria-label="פחות">−</button><input id="in-${k}" inputmode="decimal" value="${v || ''}" placeholder="—" data-k="${k}" autocomplete="off"><button data-inc="${k}" aria-label="יותר">+</button></div><div class="unit">${hint || 'ס"מ'}</div></div>`;
}
//  כללי התליה והתוספות על כל מצב (גם מקישור הצעה ישן): כבדה → מודבקת, לד רק בצפה ורק כשמותר, הרכבה רק כשיש משלוחים (סקירה 9/12)
function cfgFix() {
  const s = sh(S.shape), w = S.w, h = s.one ? S.w : S.h;
  if (w && h && miralaWeight(w, h, S.thick) > L().floatMaxKg && S.hang === 'float') S.hang = 'glue';
  if (!ST.ledOn || S.hang !== 'float') S.led = false;
  if (!delOn()) S.install = false;
}
function renderCfg() {
  if (ROUTE_ARG && cfgFromCode(ROUTE_ARG)) { ROUTE_ARG = ''; history.replaceState(null, '', '#cfg'); }
  cfgFix();
  if (S.step > 1 && !(hasSize() && sizeValid())) S.step = 1;   //  בלי מידה תקינה אין תליה/הצעה (לא 0×0)
  gid = 0; prog('prog', 'progL', STEPS, S.step); drawMirror(); const b = $('stepBody'), s = sh(S.shape), lm = L();
  if (S.step === 0) b.innerHTML = `<div class="q">איזו צורה?</div><div class="shapes">${[...new Set([...(sh(S.shape).nm === 'דגם שהוסר' ? [] : [S.shape]), ...FEATURED])].map(sh).map(x => `<button class="opt ${x.id === S.shape ? 'on' : ''}" data-pick="${x.id}">${thumb(x, [58, 58])}<div class="nm">${x.nm}</div><div class="ds">${x.ds}</div></button>`).join('')}</div><a class="linkbtn" href="#mirrors" style="display:block;text-align:center">כל הצורות (${SHAPES.length}) ←</a>`;
  if (S.step === 1) b.innerHTML = `<div class="q">מה המידה?</div><div class="sub">בין ${lm.min} ל-${lm.maxW}×${lm.maxH} ס"מ</div>
    <div class="size" ${s.one ? 'style="grid-template-columns:1fr"' : ''}>${s.one ? stepper('w', 'קוטר', S.w, 'ס"מ · מקצה לקצה') : stepper('w', 'רוחב', S.w, 'ס"מ · מצד לצד') + stepper('h', 'גובה', S.h, 'ס"מ · מלמטה למעלה')}</div>
    ${s.kind === 'shape' ? '<div class="sub">מחיר מראה בצורה מחושב לפי המלבן שמסביב לה (רוחב × גובה), כולל החיתוך.</div>' : ''}
    <div id="mmFix"></div><div class="err" id="sErr" role="alert">צריך מידה בין ${lm.min} ל-${lm.maxW}×${lm.maxH} ס"מ. למידה אחרת — <a href="#" data-wa>כתבו לנו</a>.</div>
    ${s.w0 ? `<div class="sub">מידת הדגם: ${s.w0} × ${s.h0} ס"מ — אפשר לשנות לכל רוחב וגובה, הצורה נמתחת בהתאם.</div><div class="sub" id="stretchNote" style="color:var(--brass, #8A6A2F);font-weight:600" hidden>שימו לב: ביחס הזה הצורה תיראה מתוחה לעומת הדגם — בדקו בציור למעלה.</div><button class="linkbtn" data-flip="1">⇆ הפוך את הצורה לצד השני</button>` : ''}
    <div class="tip"><svg class="ic"><use href="#i-ruler"/></svg><div><b>לפני שמקלידים:</b> בגומחה הורידו 1 ס"מ. אפשר חצאי ס"מ (60.5). <a href="#help">איך מודדים</a><br><b>לא בטוחים?</b> אחרי ההזמנה נבדוק איתכם בוואטסאפ לפני שחותכים.</div></div>
    <div class="q" style="font-size:19px">צריך חור לשקע או לברז?</div><div class="shapes" style="grid-template-columns:1fr 1fr">
      <button class="opt ${!S.hole ? 'on' : ''}" data-hole="0"><div class="nm">לא</div></button><button class="opt ${S.hole ? 'on' : ''}" data-hole="1"><div class="nm">כן</div><div class="ds">נשלח הצעת מחיר</div></button></div>
    ${S.adv ? `<div class="q" style="font-size:19px">עובי</div><div class="shapes">${[4, 5, 6].map(t => `<button class="opt ${S.thick === t ? 'on' : ''}" data-thick="${t}"><div class="nm">${t} מ"מ</div><div class="ds">${t === 4 ? 'קלה' : t === 5 ? 'הכי נפוצה' : 'גדולה ויציבה'}</div></button>`).join('')}</div>`
      : `<button class="linkbtn" data-adv="1">עובי ${S.thick} מ"מ (מומלץ) · לשנות</button>`}`;
  if (S.step === 2) {
    //  תליה ותוספות (בן, 9/12): כל כרטיס באותו סדר — מה זה, מה בקופסה, איזה קיר, מגבלה, מה חשוב לדעת, מחיר
    const it = mirItem(S), p = priceOf(it) || { charged_m2: 0 }, a = p.charged_m2, k = miralaWeight(it.w, it.h, it.thick), maxKg = lm.floatMaxKg, heavy = k > maxKg;
    if (heavy && S.hang === 'float') S.hang = 'glue';
    if (!ST.ledOn || S.hang !== 'float') S.led = false;
    const li = t => `<div class="box">${t}</div>`;
    b.innerHTML = `<div class="q">איך תולים?</div><div class="rows">
      <button class="opt ropt ${S.hang === 'glue' ? 'on' : ''}" data-hang="glue"><span class="mk"></span><span class="tx"><b>מודבקת לקיר</b><div class="ds">צמודה לקיר, בלי רווח. נקי ופשוט.</div>
        ${li('בקופסה: המראה + דף הוראות הדבקה. דבק מראות ייעודי — לא כלול (יש בכל חנות לחומרי בניין).')}${li('קיר: בלוקים, קרמיקה או גבס צבוע — ישר ויבש.')}${li('חשוב לדעת: מראה מודבקת לא יורדת מהקיר בלי להישבר.')}</span><span class="pr">כלול</span></button>
      <button class="opt ropt ${S.hang === 'float' ? 'on' : ''} ${heavy ? 'off' : ''}" data-hang="float" ${heavy ? 'aria-disabled="true"' : ''}><span class="mk"></span><span class="tx"><b>מראה צפה</b><div class="ds">${heavy ? `המראה שלכם ~${k} ק"ג — כבדה מדי לתליה צפה (עד ${maxKg} ק"ג)` : '"מרחפת" כ-2 ס"מ מהקיר, עם צל עדין מסביב. +יום ייצור.'}</div>
        ${li('איך זה בנוי: במפעל מדביקים קרשים לגב המראה. קרש אחד נברג לקיר, והמראה נתלית עליו.')}${li('בקופסה: המראה עם הקרשים, קרש לקיר, ברגים ודיבלים לקיר בלוקים.')}${li(`קיר גבס: צריך דיבלים לגבס (לא כלולים). עד ${maxKg} ק"ג.`)}</span><span class="pr">${plus(a * (ST.floatM2 || 0))}</span></button></div>
      ${ST.ledOn ? `<div class="q">תאורה</div><div class="rows">
      <button class="opt ropt chk ${S.led ? 'on' : ''} ${heavy ? 'off' : ''}" data-led="1" ${heavy ? 'aria-disabled="true"' : ''}><span class="mk"></span><span class="tx"><b>לד מאחורי המראה</b><div class="ds">${heavy ? 'לד רק עם מראה צפה, והמראה הזאת כבדה מדי לצפה' : 'הילה של אור על הקיר מסביב למראה. נדלק במגע על המראה.' + (S.hang === 'glue' ? ' דורש מראה צפה — נעביר אותה לצפה.' : '')}</div></span><span class="pr">${plus(a * (ST.ledM2 || 0))}</span></button></div>
      ${S.led ? `<div class="sub" style="margin-top:12px">צבע האור (בלי תוספת)</div><div class="shapes" style="grid-template-columns:1fr 1fr 1fr">${Object.entries({ warm: ['חם', '3000K · אווירה רכה'], neutral: ['טבעי', '4000K · הכי טבעי לאיפור וגילוח'], cool: ['קר', '6000K · אור לבן חזק'] }).map(([c, [n, d]]) => `<button class="opt ${S.ledColor === c ? 'on' : ''}" data-lc="${c}"><div class="nm">${n}</div><div class="ds">${d}</div></button>`).join('')}</div>
        <div class="sub">הצבע במסך משוער.</div>
        <div class="sub" style="margin-top:12px">יש נקודת חשמל מאחורי המראה?</div><div class="shapes" style="grid-template-columns:1fr 1fr"><button class="opt ${S.power === 'yes' ? 'on' : ''}" data-pw="yes"><div class="nm">כן</div></button><button class="opt ${S.power === 'no' ? 'on' : ''}" data-pw="no"><div class="nm">עוד לא</div></button></div>
        ${S.power === 'no' ? '<div class="tip"><div>צריך חשמלאי שיכין נקודת חשמל מאחורי המראה, באזור המרכז שלה, לפני התליה.</div></div>' : ''}` : ''}` : ''}
      <div class="q">הרכבה</div>${delOn() ? `<div class="rows">
      <button class="opt ropt chk ${S.install ? 'on' : ''}" data-inst="1"><span class="mk"></span><span class="tx"><b>עם הרכבה</b><div class="ds">יחד עם המשלוח, באזורי המשלוח. נתאם יום ושעה בוואטסאפ${k > 30 ? '. מראה של ~' + k + ' ק"ג — מומלץ מאוד' : ''}</div></span><span class="pr">${plus(ST.install || 0)}</span></button></div>`
      : `<div class="tip"><div>צריכים הרכבה? <a href="#" data-wa>כתבו לנו בוואטסאפ</a> ונבדוק מה אפשר.</div></div>`}`;
  }
  if (S.step === 3) {
    //  הצעת מחיר מול העיניים (בן, 9/12): מספר הצעה, שורה לכל חלק, מע"מ בפנים, זמן, סטייה, "נבדוק איתכם"
    const it = mirItem(S), p = priceOf(it), tot = p ? Math.round(p.total) : 0, qid = miralaQuoteId([it]), mn = ST.minPol || 0.2;
    //  סכומים מעוגלים שמסתכמים בדיוק לסה"כ — השורה האחרונה סוגרת את העיגול (כמו בשרת)
    const rl = p ? p.lines.map(l => ({ key: l.key, amount: Math.round(l.amount) })) : []; if (rl.length) rl[rl.length - 1].amount += tot - rl.reduce((t, l) => t + l.amount, 0);
    const row = (l, v) => `<div class="ln"><span>${l}</span><b>${v}</b></div>`, amt = k => { const l = rl.find(x => x.key === k); return l ? fmt(l.amount) : ''; };
    b.innerHTML = `<div class="q">הצעת מחיר</div><div class="sub">מספר הצעה <b dir="ltr">${qid}</b> · ${new Date().toLocaleDateString('he-IL')}</div><div class="sumbox" id="quote">
      <div class="ln" style="font-weight:700"><span>מראה ${s.nm}${S.flip ? ' (הפוכה)' : ''}</span><b>${s.one ? 'קוטר ' + S.w : S.w + '×' + S.h} ס"מ · ${S.thick} מ"מ</b></div>
      ${p ? row(p.m2 < mn ? `מחיר מינימום (${mn.toFixed(2)} מ"ר)` : `${p.charged_m2.toFixed(2)} מ"ר × ${fmt(p.rate)}`, amt('mirror')) : ''}
      ${s.kind === 'shape' ? row('חיתוך הצורה וליטוש היקפי', 'כלול') : row('ליטוש היקפי', 'כלול')}
      ${S.hang === 'float' ? row('תליה צפה (קרשים)', amt('float')) : row('תליה: מודבקת לקיר', 'כלול')}
      ${S.led ? row(`לד ${MIRALA_LED[S.ledColor] || MIRALA_LED.warm}, מתג מגע`, amt('led')) : ''}
      ${S.install ? row('הרכבה', amt('install')) : ''}
      ${row('משלוח / איסוף', delOn() ? 'נבחר בקופה' : 'איסוף עצמי מהמפעל — חינם')}
      <div class="ln tot"><span>סה"כ כולל מע"מ</span><span>${p ? fmt(tot) : '—'}</span></div>
      ${p ? `<div class="ln" style="font-size:13px"><span>מתוכו מע"מ ${Number(ST.vat ?? 18)}%</span><b>${fmt(miralaVat(tot, ST))}</b></div>` : ''}</div>
      <p class="note">מוכן תוך ${leadOf(it)} ימי עסקים · משקל ~${miralaWeight(it.w, it.h, it.thick)} ק"ג · סטייה במידה עד ±2 מ"מ.<br>נבדוק איתכם בוואטסאפ לפני שחותכים.</p>
      <button class="cta ghost full" data-quote-wa="1">שלחו לי את ההצעה בוואטסאפ</button>`;
  }
  cfgBar();
}
function addMirror() {
  const it = mirItem(S), r = miralaSizeCheck(it, ST), p = r.ok && priceOf(it);
  if (!r.ok || !p) { toast(r.err || 'אין מחיר למוצר הזה כרגע'); return; }
  CART.push(Object.assign(it, { price: Math.round(p.total) })); saveCart();
  openSheet('מראה ' + sh(S.shape).nm + ' · ' + fmt(p.total));
  Object.assign(S, { step: 0, w: 0, h: 0, hole: false, flip: false });
}
//  ההצעה בוואטסאפ (בן, 9/12): הלקוח בוחר למי לשלוח (גם לעצמו); הקישור פותח בדיוק את אותה מראה
const cfgCode = s => ['q=' + s.shape, s.w, s.h || s.w, s.thick, s.hang === 'float' ? 'f' : 'g', s.led ? (s.ledColor || 'warm')[0] : '0', s.install ? 1 : 0, s.flip ? 1 : 0].join('_');
function cfgFromCode(code) {
  const m = /^q=([a-z0-9]+)_([\d.]+)_([\d.]+)_([456])_([fg])_([0wnc])_([01])_([01])$/.exec(code || ''); if (!m || !SHAPES.some(x => x.id === m[1])) return false;
  Object.assign(S, { shape: m[1], w: +m[2], h: +m[3], thick: +m[4], hang: m[5] === 'f' ? 'float' : 'glue', led: m[6] !== '0', ledColor: { w: 'warm', n: 'neutral', c: 'cool' }[m[6]] || 'warm', install: m[7] === '1', flip: m[8] === '1', step: 3, hole: false });
  return true;
}
function sendQuote() {
  const it = mirItem(S), p = priceOf(it), s = sh(S.shape); if (!p) return;
  //  בלי קוד התצוגה המוקדמת — הקישור נשלח לאנשים אחרים (סקירה 9/12)
  const q = new URLSearchParams(location.search); q.delete('preview'); const qs = q.toString();
  const url = location.origin + location.pathname + (qs ? '?' + qs : '') + '#cfg/' + cfgCode(S);
  const t = [`הצעת מחיר Mirala ${miralaQuoteId([it])}`, `מראה ${s.nm}${S.flip ? ' (הפוכה)' : ''} · ${s.one ? 'קוטר ' + S.w : S.w + '×' + S.h} ס"מ · ${S.thick} מ"מ`,
    S.hang === 'float' ? 'מראה צפה (קרשים)' : 'מודבקת לקיר', ...(S.led ? [`לד ${MIRALA_LED[S.ledColor] || MIRALA_LED.warm}`] : []), ...(S.install ? ['עם הרכבה'] : []),
    `סה"כ ${fmt(p.total)} כולל מע"מ (בלי משלוח) · מוכן תוך ${leadOf(it)} ימי עסקים`, `לפתוח את ההצעה: ${url}`].join('\n');
  window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener');
}
function openSheet(d) { $('shD').textContent = d; $('sheet').classList.add('on'); $('scrim').classList.add('on'); }
function closeSheet() { $('sheet').classList.remove('on'); $('scrim').classList.remove('on'); }
document.addEventListener('click', e => { if (e.target.id === 'scrim' || e.target.closest('[data-close]')) { if (e.target.closest('[data-more]')) location.hash = 'mirrors'; closeSheet(); } });
$('s-cfg').addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.pick) { pickShape(t.dataset.pick); renderCfg(); }
  if (t.dataset.flip) { S.flip = !S.flip; drawMirror(); }
  if (t.dataset.hole) { S.hole = t.dataset.hole === '1'; renderCfg(); }
  if (t.dataset.adv) { S.adv = true; renderCfg(); }
  if (t.dataset.mm) { const g = mmGuess(); if (g) { S.w = g[0]; S.h = g[1]; renderCfg(); sizeOk(); } return; }
  if (t.dataset.thick) { S.thick = +t.dataset.thick; renderCfg(); }
  if (t.dataset.hang) { if (t.getAttribute('aria-disabled')) return;
    if (t.dataset.hang === 'glue' && S.led) { S.led = false; toast('לד רק עם מראה צפה — הלד הוסר'); }
    S.hang = t.dataset.hang; renderCfg(); }
  if (t.dataset.led) { if (t.getAttribute('aria-disabled')) return;
    S.led = !S.led; if (S.led && S.hang !== 'float') { S.hang = 'float'; toast('לד עובד רק עם מראה צפה — עברנו לצפה'); } renderCfg(); }
  if (t.dataset.lc) { S.ledColor = t.dataset.lc; renderCfg(); }
  if (t.dataset.pw) { S.power = t.dataset.pw; renderCfg(); }
  if (t.dataset.quoteWa) { sendQuote(); return; }
  if (t.dataset.inst) { S.install = !S.install; renderCfg(); }
  if (t.dataset.inc || t.dataset.dec) { const k = t.dataset.inc || t.dataset.dec, lm = L();
    S[k] = Math.min(k === 'w' ? lm.maxW : lm.maxH, Math.max(lm.min, (S[k] || (k === 'w' ? 60 : 90)) + (t.dataset.inc ? 1 : -1)));
    if (sh(S.shape).one) S.h = S.w; $('in-' + k).value = S[k]; drawMirror(); cfgBar(); sizeOk(); }
});
$('s-cfg').addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; S[k] = num(e.target.value); if (sh(S.shape).one) S.h = S.w; drawMirror(); cfgBar(); });
$('s-cfg').addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; if (S[k]) e.target.value = S[k]; sizeOk(); });

// ===== זכוכית לשולחן =====
const TSTEPS = ['סוג זכוכית', 'צורה ומידה', 'גימור', 'סיכום'];
function fixT() {
  const gl = CAT.tblGlass || [];
  if (!glassOf(T.sku) && gl.length) T.sku = gl[0].sku;
  if (T.shape === 'round') T.h = T.w;
  if (T.shape !== 'rect') T.corners = false;
  if (!canTemp(T.sku)) { T.temp = false; T.under = 'top'; }
  if (!canPlain(T.sku)) T.temp = true;
  if (T.under === 'legs') T.temp = true;
}
function drawT() {
  const box = $('tdraw'), maxW = Math.min((box.clientWidth || 340) - 60, 300) || 260, sc = Math.min(maxW / (T.w || 1), 120 / (T.h || 1));
  const W = T.w * sc, H = (T.shape === 'round' ? T.w : T.h) * sc, g = glassOf(T.sku) || {}, lc = (ST.lacobel || [])[T.lac];
  const col = isLac(g) && lc ? lc.hex : null;
  const d = T.shape === 'rect' && T.corners ? `M10 0 H${W - 10} Q${W} 0 ${W} 10 V${H - 10} Q${W} ${H} ${W - 10} ${H} H10 Q0 ${H} 0 ${H - 10} V10 Q0 0 10 0 Z` : miralaPath(T.shape === 'round' ? 'oval' : T.shape, W, H);
  const tint = /מושחר|פומה|אפור/.test(g.nm) ? 'rgba(60,60,64,.55)' : /ברונזה/.test(g.nm) ? 'rgba(140,105,70,.45)' : /חלבי|סאטן|מט/.test(g.nm) ? 'rgba(255,255,255,.6)' : 'transparent';
  box.innerHTML = `<div style="position:relative;display:flex;flex-direction:column;align-items:center"><svg width="${W + 40}" height="${H + 40}" viewBox="-20 -20 ${W + 40} ${H + 40}" aria-hidden="true" style="transform:perspective(600px) rotateX(38deg);margin-bottom:-${H * .35}px"><path d="${d}" fill="${col || 'rgba(160,185,195,.45)'}" stroke="${col ? '#000' : '#8FA3AB'}" stroke-opacity=".25" stroke-width="1.5"/>${col ? '' : `<path d="${d}" fill="${tint}"/>`}</svg>
  ${T.under === 'legs' ? `<svg width="${W * .8}" height="60" style="display:block" aria-hidden="true"><path d="M8 0v60M${W * .8 - 8} 0v60" stroke="#A89275" stroke-width="5" stroke-linecap="round"/></svg>` : `<svg width="${W * .9}" height="60" aria-hidden="true"><rect x="0" y="0" width="${W * .9}" height="60" rx="4" fill="#C9B699" opacity=".7"/></svg>`}</div>
  <span class="dlabel" style="top:12px;left:50%;transform:translateX(-50%)">${T.shape === 'round' ? 'קוטר ' + T.w : 'אורך ' + T.w + ' × רוחב ' + T.h} ס"מ · ${g.mm || ''} מ"מ</span>`;
}
function tBar() {
  const it = tblItem(T), ok = miralaSizeCheck(Object.assign({}, it), ST), p = ok.ok ? priceOf(it) : null, last = T.step === TSTEPS.length - 1, mn = T.temp ? (ST.minTmp || .5) : (ST.minPol || .2);
  showBar(p ? fmt(p.total) : '—', p ? `${p.m2.toFixed(2)} מ"ר${p.m2 < mn ? ' · מחיר מינימום לזכוכית קטנה' : ''} · ~${miralaWeight(it.w, it.h, mmOf(it))} ק"ג · מוכן תוך ${leadOf(it)} ימי עסקים` : (ok.err || 'אין מחיר לזכוכית הזאת כרגע'),
    last ? 'הוסף לסל' : 'המשך',
    () => { if (!p && T.step >= 1) { toast(ok.err || 'אין מחיר לזכוכית הזאת כרגע'); return; }
            if (last) { CART.push(Object.assign(tblItem(T), { price: Math.round(p.total) })); saveCart(); openSheet('זכוכית לשולחן · ' + fmt(p.total)); T.step = 0; return; }
            T.step++; renderT(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    () => { if (T.step === 0) { location.hash = 'home'; return; } T.step--; renderT(); });
}
function renderT() {
  fixT(); prog('tprog', 'tprogL', TSTEPS, T.step); drawT(); const b = $('tBody'), gl = CAT.tblGlass || [], g = glassOf(T.sku) || {}, lacs = ST.lacobel || [];
  if (!gl.length) { b.innerHTML = `<div class="tip" style="margin-top:20px"><svg class="ic"><use href="#i-pen"/></svg><div>זכוכית לשולחן — <a href="#" data-wa>כתבו לנו בוואטסאפ</a> ונחזור עם מחיר.</div></div>`; hideBar(); return; }
  if (T.step === 0) b.innerHTML = `<div class="q">איזו זכוכית?</div><div class="shapes">${gl.map(x => `<button class="opt ${T.sku === x.sku ? 'on' : ''}" data-glass="${esc(x.sku)}"><div class="swatch" style="background:${swatch(x.nm)}"></div><div class="nm">${esc(x.nm)}</div></button>`).join('')}</div>
    ${isLac(g) && lacs.length ? `<div class="q" style="font-size:19px">צבע לקובל</div><div class="shapes">${lacs.map((l, i) => `<button class="opt ${T.lac === i ? 'on' : ''}" data-lac="${i}"><div class="swatch" style="background:${esc(l.hex)};width:40px;height:40px"></div><div class="ds" style="margin-top:6px">${esc(l.name)}</div></button>`).join('')}</div><p class="note">הצבע במסך משוער. רוצים דוגמה אמיתית? <a href="#" data-wa style="color:inherit">כתבו לנו</a></p>` : ''}`;
  if (T.step === 1) b.innerHTML = `<div class="q">צורה</div><div class="shapes">${Object.entries(MIRALA_TBL_SHAPES).map(([id, x]) => `<button class="opt ${T.shape === id ? 'on' : ''}" data-tshape="${id}">${mirSvg(id === 'round' ? 'round' : id, id === 'round' ? 44 : 56, id === 'round' ? 44 : 34, { shadow: false })}<div class="nm">${x.nm}</div></button>`).join('')}</div>
    <div class="q" style="font-size:19px">מידה</div><div class="size" ${T.shape === 'round' ? 'style="grid-template-columns:1fr"' : ''}>${T.shape === 'round' ? stepper('tw', 'קוטר', T.w) : stepper('tw', 'אורך', T.w, 'ס"מ · הצד הארוך') + stepper('th', 'רוחב', T.h, 'ס"מ · הצד הקצר')}</div>
    <div class="tip"><svg class="ic"><use href="#i-pen"/></svg><div>שולחן בצורה לא רגילה? <a href="#" data-wa>שלחו ציור או צילום עם מידות</a>.</div></div>`;
  if (T.step === 2) { const tOk = canTemp(T.sku), pOk = canPlain(T.sku), ld = ST.lead || {};
    b.innerHTML = `<div class="q">גימור</div><div class="rows">
    <button class="opt ropt chk on" style="pointer-events:none"><span class="mk"></span><span class="tx"><b>ליטוש היקפי</b><div class="ds">קצוות חלקים ובטוחים</div></span><span class="pr">כלול</span></button>
    ${T.shape === 'rect' ? `<button class="opt ropt chk ${T.corners ? 'on' : ''}" data-corn="1"><span class="mk"></span><span class="tx"><b>פינות מעוגלות</b><div class="ds">כל 4 הפינות</div></span><span class="pr">${plus(ST.cornersAdd || 0)}</span></button>` : ''}</div>
    <div class="q">מה יש מתחת לזכוכית?</div><div class="shapes" style="grid-template-columns:1fr 1fr">
      <button class="opt ${T.under === 'legs' ? 'on' : ''} ${tOk ? '' : 'off'}" data-under="legs"><div class="nm">רגליים / מסגרת</div><div class="ds">${tOk ? 'הזכוכית היא השולחן' : 'הזכוכית הזאת לא מגיעה מחוסמת'}</div></button>
      <button class="opt ${T.under === 'top' ? 'on' : ''}" data-under="top"><div class="nm">משטח מלא</div><div class="ds">כיסוי על עץ או שיש</div></button></div>
    <div class="q">חיסום</div><div class="rows">
    <button class="opt ropt ${T.temp ? 'on' : ''} ${tOk ? '' : 'off'}" data-temp="1"><span class="mk"></span><span class="tx"><b>מחוסמת</b><div class="ds">${tOk ? 'חזקה פי 5. אם נשברת — לפירורים קטנים' : 'לא זמין בזכוכית הזאת'}</div></span><span class="pr">${ld.temp || 5} ימי עסקים</span></button>
    <button class="opt ropt ${!T.temp ? 'on' : ''} ${T.under === 'legs' || !pOk ? 'off' : ''}" data-temp="0"><span class="mk"></span><span class="tx"><b>רגילה</b><div class="ds">${T.under === 'legs' ? 'על רגליים — רק מחוסמת, לבטיחות' : 'רק לכיסוי על משטח מלא'}</div></span><span class="pr">${T.shape === 'rect' ? (ld.cut || 2) : (ld.shape || 4)} ימי עסקים</span></button></div>`; }
  if (T.step === 3) { const it = tblItem(T), p = priceOf(it), lc = lacs[T.lac];
    b.innerHTML = `<div class="q">הכל נכון?</div><div class="sumbox">
    <div class="ln"><span>זכוכית</span><b>${esc(g.nm)}${isLac(g) && lc ? ' · ' + esc(lc.name) : ''}</b></div>
    <div class="ln"><span>צורה ומידה</span><b>${T.shape === 'round' ? 'עגול, קוטר ' + T.w : (T.shape === 'oval' ? 'אובלי ' : 'מלבן ') + T.w + ' × ' + T.h} ס"מ</b></div>
    <div class="ln"><span>גימור</span><b>ליטוש${T.corners ? ' + פינות מעוגלות' : ''}</b></div>
    <div class="ln"><span>חיסום</span><b>${T.temp ? 'כן' : 'לא'}</b></div>
    <div class="ln"><span>מוכן תוך</span><b>${leadOf(it)} ימי עסקים</b></div>
    <div class="ln tot"><span>סה"כ</span><span>${p ? fmt(p.total) : '—'}</span></div></div><p class="note">כולל מע"מ. משלוח נבחר בקופה.</p>`; }
  tBar();
}
$('s-table').addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.glass) { T.sku = t.dataset.glass; T.lac = 0; }
  if (t.dataset.lac) T.lac = +t.dataset.lac;
  if (t.dataset.under) { T.under = t.dataset.under; if (T.under === 'legs') T.temp = true; }
  if (t.dataset.tshape) T.shape = t.dataset.tshape;
  if (t.dataset.corn) T.corners = !T.corners;
  if (t.dataset.temp) T.temp = t.dataset.temp === '1';
  if (t.dataset.inc || t.dataset.dec) { const lm = L(), k = (t.dataset.inc || t.dataset.dec) === 'tw' ? 'w' : 'h';
    T[k] = Math.min(k === 'w' ? lm.maxW : lm.maxH, Math.max(lm.min, T[k] + (t.dataset.inc ? 5 : -5))); if (T.shape === 'round') T.h = T.w;
    $('in-t' + k).value = T[k]; drawT(); tBar(); return; }
  renderT();
});
$('s-table').addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; const kk = k === 'tw' ? 'w' : 'h'; T[kk] = num(e.target.value); if (T.shape === 'round') T.h = T.w; drawT(); tBar(); });

// ===== סל =====
function itemLine(c) {
  if (c.type === 'mir') { const s = sh(c.shape);
    return { t: 'מראה ' + s.nm + (c.flip ? ' (הפוכה)' : ''), d: (s.one ? 'קוטר ' + c.w : c.w + '×' + c.h) + ' ס"מ · ' + c.thick + ' מ"מ · ' + (c.hang === 'float' ? 'צפה' : 'מודבקת') + (c.led ? ' · לד ' + ((MIRALA_LED[c.ledColor] || MIRALA_LED.warm).split(' ')[0]) : '') + (c.install ? ' · עם הרכבה' : ''),
      art: `<span style="display:inline-block${c.flip ? ';transform:scaleX(-1)' : ''}">${s.one ? mirSvg(c.shape, 50, 50, { shadow: false }) : mirSvg(c.shape, ...((r => r >= 50 / 64 ? [50, Math.round(50 / r)] : [Math.round(64 * r), 64])((c.w || 60) / (c.h || 90))), { shadow: false })}</span>` }; }
  const g = glassOf(c.sku) || { nm: c.sku }, lc = (ST.lacobel || []).find(l => (l.code || l.name) === c.lac);
  return { t: 'זכוכית לשולחן', d: esc(g.nm) + ' · ' + (c.shape === 'round' ? 'קוטר ' + c.w : c.w + '×' + c.h) + ' ס"מ' + (c.temp ? ' · מחוסמת' : '') + (lc ? ' · ' + esc(lc.name) : ''),
    art: `<svg width="56" height="34" aria-hidden="true"><rect x="2" y="2" width="52" height="30" rx="${c.shape === 'rect' ? 3 : 15}" fill="${lc ? esc(lc.hex) : '#A9BAC1'}" opacity=".6"/></svg>` };
}
function updCart() { const n = $('cartN'); n.hidden = !CART.length; n.textContent = CART.length; }
//  המחיר בסל מחושב מחדש מהמחירון הנוכחי; פריט שכבר לא עובר בדיקה מסומן
function repriceCart() { CART.forEach(c => { const x = Object.assign({}, c), r = miralaSizeCheck(x, ST), p = r.ok && priceOf(x); c.bad = r.ok && p ? '' : (r.err || 'אין מחיר'); if (p) c.price = Math.round(p.total);
  if (!c.bad && c.install && !delOn()) c.bad = 'הרכבה — רק עם משלוח, ואין משלוחים כרגע. הסירו והוסיפו מחדש בלי הרכבה.'; }); }
const cartTotal = () => CART.reduce((s, c) => s + (c.bad ? 0 : c.price), 0);
function renderCart() {
  gid = 500; repriceCart(); saveCart(); const b = $('cartBody');
  if (!CART.length) { b.innerHTML = `<div style="text-align:center;padding:40px 0;color:var(--ink2)"><svg class="ic" style="width:44px;height:44px;color:var(--brass-2)"><use href="#i-bag"/></svg><p style="margin:12px 0 20px">הסל ריק</p><a class="cta" href="#mirrors">לבחור מראה</a></div>`; return; }
  const maxLead = Math.max(...CART.map(leadOf)), bad = CART.some(c => c.bad);
  b.innerHTML = `<div class="card">${CART.map((c, i) => { const l = itemLine(c);
      return `<div class="citem" ${i ? 'style="border-top:1px solid var(--muted)"' : ''}><div class="th">${l.art}</div><div class="tx"><b>${l.t}</b>${l.d}${c.bad ? `<div class="fe on">${esc(c.bad)}</div>` : ''}</div><div style="text-align:center"><div class="pr">${c.bad ? '—' : fmt(c.price)}</div><button class="hbtn" data-rm="${i}" aria-label="הסר"><svg class="ic" style="width:18px;height:18px;color:var(--ink3)"><use href="#i-trash"/></svg></button></div></div>`; }).join('')}</div>
   <div class="sumbox" style="margin-top:14px"><div class="ln"><span>מוכן תוך</span><b>${maxLead} ימי עסקים</b></div><div class="ln tot"><span>סה"כ מוצרים</span><span>${fmt(cartTotal())}</span></div></div>
   ${bad ? '<p class="fe on">יש בסל פריט שאי אפשר להזמין — הסירו אותו כדי להמשיך.</p>' : `<a class="cta brass full" href="#checkout" style="margin-top:16px">להמשך ותשלום <svg class="ic"><use href="#i-arrow"/></svg></a>`}
   <a class="cta ghost full" href="#mirrors" style="margin-top:10px">להוסיף עוד מוצר</a>`;
}
$('s-cart').addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (!r) return; CART.splice(+r.dataset.rm, 1); saveCart(); renderCart(); });

// ===== קופה =====
let SHIP = 'delivery', RECHECK = false, BIZ = false, PAYING = false;
const shipCfg = () => Object.assign({ pickup: true, zones: [] }, ST.ship || {});
function shipNow() { return { kind: SHIP, city: $('cCity').value.trim(), street: $('cAddr').value.trim(), floor: $('cFloor').value.trim(), lift: $('cLift').value.trim() }; }
function renderCo() {
  if (!CART.length) { location.hash = 'cart'; return; }   //  סל ריק — אין מה לשלם
  repriceCart();
  const cfg = shipCfg(), inst = CART.some(c => c.install), zp = (cfg.zones || []).map(z => Number(z.price) || 0), dOn = delOn();
  if (!cfg.pickup && SHIP === 'pickup') SHIP = 'delivery';
  if (inst && SHIP === 'pickup' && dOn) SHIP = 'delivery';
  if (!dOn && cfg.pickup !== false) SHIP = 'pickup';                    //  משלוח כבוי — רק איסוף, מסומן מראש
  const addr = String(ST.pickupAddr || '').trim(), big = Math.max(0, ...CART.map(c => Math.max(Number(c.w) || 0, Number(c.h) || 0)));
  const cc = miralaCartCheck(CART, shipNow(), PR, ST), shipP = SHIP === 'delivery' ? (cc.shipPrice || 0) : 0;
  const cityIn = $('cCity').value, known = !!cityIn.trim() && (cfg.zones || []).some(z => (z.cities || []).some(c => miralaCityKey(c) === miralaCityKey(cityIn)));
  $('cityList').innerHTML = [...new Set((cfg.zones || []).flatMap(z => z.cities || []))].map(c => `<option value="${esc(c)}">`).join('');
  $('eCity').classList.toggle('on', SHIP === 'delivery' && !!cityIn.trim() && !known);
  $('ship').innerHTML = `
   ${dOn ? `<button class="opt ropt ${SHIP === 'delivery' ? 'on' : ''}" data-ship="delivery"><span class="mk"></span><span class="tx"><b>משלוח עד הבית</b><div class="ds">${(cfg.zones || []).map(z => esc(z.name)).join(' · ') || 'כתבו לנו לתיאום'}</div></span><span class="pr">${cc.shipPrice ? fmt(cc.shipPrice) : zp.length ? (new Set(zp).size > 1 ? 'מ-' : '') + fmt(Math.min(...zp)) : '—'}</span></button>` : ''}
   ${cfg.pickup !== false ? `<button class="opt ropt ${SHIP === 'pickup' ? 'on' : ''} ${inst && dOn ? 'off' : ''}" data-ship="pickup"><span class="mk"></span><span class="tx"><b>איסוף עצמי מהמפעל</b><div class="ds">${inst && dOn ? 'לא אפשרי עם הרכבה' : 'נודיע בוואטסאפ כשמוכן'}</div>
     ${addr ? `<div class="box">${esc(addr)} · <a href="https://waze.com/ul?q=${encodeURIComponent(addr)}" target="_blank" rel="noopener">ניווט בווייז</a></div>` : ''}
     ${big > 150 ? `<div class="box">מראה של ${big} ס"מ — צריך רכב מתאים (מסחרי או גגון) ושני אנשים. הביאו שמיכה לעטיפה.</div>` : ''}</span><span class="pr">חינם</span></button>` : ''}
   ${!dOn && cfg.pickup === false ? '<div class="tip"><div>כרגע אין משלוח ואין איסוף — <a href="#" data-wa>כתבו לנו בוואטסאפ</a>.</div></div>' : ''}`;
  $('addrF').style.display = SHIP === 'delivery' ? '' : 'none';
  $('coSum').innerHTML = `<div class="ln"><span>מוצרים (${CART.length})</span><b>${fmt(cartTotal())}</b></div><div class="ln"><span>${SHIP === 'pickup' ? 'איסוף עצמי' : 'משלוח'}</span><b>${SHIP === 'pickup' ? 'חינם' : shipP ? fmt(shipP) : '—'}</b></div><div class="ln tot"><span>לתשלום</span><span>${fmt(cartTotal() + shipP)}</span></div>`;
  const rc = $('recheck'); rc.classList.toggle('on', RECHECK); rc.setAttribute('aria-checked', RECHECK);
  const bz = $('biz'); bz.classList.toggle('on', BIZ); bz.setAttribute('role', 'checkbox'); bz.setAttribute('aria-checked', BIZ);
  $('bizF').hidden = !BIZ;
  if (!PAYING) $('payBtn').innerHTML = `<svg class="ic"><use href="#i-lock"/></svg> לתשלום ${fmt(cartTotal() + shipP)}`;
}
function coErr(t) { const e = $('coErr'); e.textContent = t || ''; e.classList.toggle('on', !!t); }
async function pay() {
  if (PAYING) return;
  if (!CART.length) { toast('הסל ריק'); return; }
  const nm = $('cName'), ph = $('cPhone'), ml = $('cMail'), phone = ph.value.replace(/\D/g, '').replace(/^972/, '0');
  const okN = nm.value.trim().length > 1, okP = /^05\d{8}$/.test(phone), okM = !ml.value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ml.value.trim());
  nm.classList.toggle('bad', !okN); $('eName').classList.toggle('on', !okN); ph.classList.toggle('bad', !okP); $('ePhone').classList.toggle('on', !okP); ml.classList.toggle('bad', !okM);
  if (!okN || !okP || !okM) { coErr(!okM ? 'כתובת המייל לא נראית תקינה' : ''); (!okN ? nm : !okP ? ph : ml).focus(); return; }
  const ship = shipNow();
  if (SHIP === 'delivery' && (!ship.city || !ship.street)) { coErr('צריך עיר ורחוב למשלוח'); (!ship.city ? $('cCity') : $('cAddr')).focus(); return; }
  if (BIZ && (!$('bName').value.trim() || !/^\d{9}$/.test($('bId').value.replace(/\D/g, '')))) { coErr('לחשבונית לעסק צריך שם חברה וח.פ בן 9 ספרות'); return; }
  const cc = miralaCartCheck(CART, ship, PR, ST);
  if (!cc.ok) { coErr(cc.errors[0]); return; }
  if (!RECHECK) { coErr(''); toast('סמנו "בדקתי את המידות"'); $('recheck').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  coErr('');
  const b = $('payBtn'); PAYING = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'מעביר לתשלום מאובטח…';
  const body = { cart: CART.map(c => { const x = Object.assign({}, c); delete x.bad; return x; }), ship,
    customer: { name: nm.value.trim(), phone, email: ml.value.trim(), biz: BIZ ? { name: $('bName').value.trim(), id: $('bId').value.replace(/\D/g, '') } : null }, seen_total: cc.total };
  try {
    const r = await fetch(API('checkout'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (j && j.payUrl) { location.href = j.payUrl; return; }
    if (j && j.newTotal) { await loadCatalog(); renderCo(); coErr(`המחיר התעדכן ל-${fmt(j.newTotal)}. בדקו ולחצו שוב.`); }
    else coErr((j && j.error) || 'משהו השתבש. נסו שוב או כתבו לנו בוואטסאפ.');
  } catch (e) { coErr('אין חיבור. נסו שוב.'); }
  PAYING = false; b.removeAttribute('aria-busy'); renderCo();
}
$('s-checkout').addEventListener('click', e => {
  const s = e.target.closest('[data-ship]'); if (s) { SHIP = s.dataset.ship; renderCo(); }
  if (e.target.closest('#recheck')) { RECHECK = !RECHECK; renderCo(); }
  if (e.target.closest('#biz')) { BIZ = !BIZ; renderCo(); }
  if (e.target.closest('#payBtn')) pay();
});
$('s-checkout').addEventListener('input', e => { if (e.target.id === 'cCity') { clearTimeout(renderCo._t); renderCo._t = setTimeout(renderCo, 250); } });

// ===== מצב הזמנה: #status/<token> — הקישור הפרטי מהוואטסאפ =====
const ST_STEPS = ['ההזמנה התקבלה', 'בתור לייצור', 'בחיתוך ובליטוש', 'מוכנה', 'אצלך'];
let STV = null, ST_TOKEN = '';
const dayHe = iso => { if (!iso) return ''; const d = new Date(iso + 'T12:00:00'); return d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' }); };
async function renderStatus() {
  ST_TOKEN = ROUTE_ARG; STV = null; gid = 800;
  $('stHead').innerHTML = '<h1>טוען…</h1>'; $('stTl').innerHTML = ''; $('stItems').innerHTML = ''; $('stCancel').hidden = true;
  if (!/^[A-Za-z0-9]{24}$/.test(ST_TOKEN)) return stMissing();
  try {
    const r = await fetch(API('status', '&t=' + ST_TOKEN)); const j = await r.json();
    if (!r.ok || !j || j.error) return stMissing(j && j.error);
    STV = j; drawStatus();
    //  ההזמנה שולמה — הסל מתרוקן (גם כשחוזרים מחברת סליקה אמיתית, לא רק מדף הבדיקה)
    CART = []; saveCart();
  } catch (e) { $('stHead').innerHTML = '<h1>אין חיבור</h1><p>נסו לרענן את הדף.</p>'; }
}
function stMissing(msg) { $('stHead').innerHTML = `<h1>ההזמנה לא נמצאה</h1><p>${esc(msg && msg !== 'ההזמנה לא נמצאה' ? msg : 'בדקו שהקישור מההודעה בוואטסאפ הועתק בשלמותו, או כתבו לנו.')}</p>`; }
function drawStatus() {
  const v = STV, last = v.ship === 'pickup' ? 'נאספה' : 'אצלך';
  $('stHead').innerHTML = v.cancelled
    ? `<div class="eyebrow">הזמנה ${esc(v.num)}</div><h1>ההזמנה בוטלה</h1><p>הכסף (${fmt(v.total)}) יחזור לכרטיס שבו שילמת, בדרך כלל תוך כמה ימי עסקים. שאלות — כתבו לנו בוואטסאפ.</p>`
    : `<div class="eyebrow">הזמנה ${esc(v.num)}</div><h1>תודה, ${esc(v.name)}!</h1><p>שמרנו את ההזמנה. הקישור הזה נשלח אליך גם בוואטסאפ.</p>`;
  $('stTl').innerHTML = v.cancelled ? '' : ST_STEPS.map((t, i) => {
    const cls = i < v.stageStep ? 'done' : i === v.stageStep ? 'now' : '';
    const sub = i === 1 && v.stageStep <= 1 && v.eta ? `צפי מוכן: ${dayHe(v.eta)}` : i === 3 && v.stageStep === 3 ? (v.ship === 'pickup' ? 'מחכה לך במפעל' : 'נתאם איתך משלוח בוואטסאפ') : '';
    return `<div class="st ${cls}"><b>${i === 4 ? last : t}</b>${sub ? `<span>${sub}</span>` : ''}</div>`; }).join('');
  $('stTl').parentElement.hidden = !!v.cancelled;
  $('stItems').innerHTML = (v.items || []).map((c, i) => { const l = itemLine(c); return `<div class="citem" ${i ? 'style="border-top:1px solid var(--muted)"' : ''}><div class="th">${l.art}</div><div class="tx"><b>${l.t}</b>${l.d}</div></div>`; }).join('');
  $('stCancel').hidden = !v.canCancel;
}
$('cancelBtn').onclick = async () => {
  if (!STV || !STV.canCancel) return;
  if (!confirm(`לבטל את ההזמנה? הכסף (${fmt(STV.total)}) יחזור לכרטיס.`)) return;
  const b = $('cancelBtn'); b.disabled = true;
  try {
    const r = await fetch(API('cancel'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: ST_TOKEN }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j && j.cancelled) { STV = j; drawStatus(); toast('ההזמנה בוטלה'); }
    else { toast((j && j.error) || 'לא הצלחנו לבטל — כתבו לנו בוואטסאפ'); renderStatus(); }
  } catch (e) { toast('אין חיבור. נסו שוב.'); }
  b.disabled = false;
};

// ===== עזרה + תפריט =====
function renderHelp() {
  gid = 900;
  $('m1').innerHTML = `<svg width="70" height="70" viewBox="0 0 70 70" aria-hidden="true"><rect x="12" y="10" width="46" height="50" rx="3" fill="#E2E9EC" stroke="#B8A88E"/><path d="M12 66h46M12 63v6M58 63v6M64 10v50M61 10h6M61 60h6" stroke="#A16207" stroke-width="1.6"/></svg>`;
  $('m2').innerHTML = `<svg width="70" height="70" viewBox="0 0 70 70" aria-hidden="true"><path d="M8 8h54v56H8z" fill="#EADFCD"/><rect x="14" y="14" width="42" height="48" fill="#E2E9EC" stroke="#B8A88E"/><path d="M9 38h5M56 38h5" stroke="#A16207" stroke-width="2"/></svg>`;
  $('m3').innerHTML = `<svg width="70" height="70" viewBox="0 0 70 70" aria-hidden="true"><rect x="10" y="10" width="36" height="50" fill="#E2E9EC" stroke="#B8A88E"/><rect x="50" y="30" width="12" height="16" rx="2" fill="#fff" stroke="#A16207"/><circle cx="56" cy="38" r="2" fill="#A16207"/></svg>`;
  $('menuList').innerHTML = [['mirrors', 'מראות', 'בצורות, מלבניות, מראה צפה'], ['table', 'זכוכית לשולחן', 'כל סוג, כל צורה'], ['help', 'איך מודדים', '3 כללים פשוטים'], ['help', 'שאלות נפוצות', 'זמנים, משלוח, ביטול']]
    .map(([h, t, d]) => `<a class="card ropt" href="#${h}" style="text-decoration:none;color:inherit"><span class="tx"><b style="font-size:17px">${t}</b><div class="ds" style="color:var(--ink3);font-size:14px">${d}</div></span><svg class="ic" style="color:var(--ink3);transform:scaleX(-1)"><use href="#i-right"/></svg></a>`).join('')
    + [['terms.html', 'תקנון'], ['privacy.html', 'מדיניות פרטיות'], ['accessibility.html', 'הצהרת נגישות']].map(([h, t]) => `<a class="card ropt" href="${h}" style="text-decoration:none;color:inherit"><span class="tx"><b style="font-size:17px">${t}</b></span><svg class="ic" style="color:var(--ink3);transform:scaleX(-1)"><use href="#i-right"/></svg></a>`).join('')
    + `<a class="card ropt" href="#" data-wa style="text-decoration:none;color:inherit"><span class="tx"><b style="font-size:17px">דברו איתנו בוואטסאפ</b></span><svg class="ic" style="color:#25D366"><use href="#i-chat"/></svg></a>`;
}
//  שדות לחשבונית לעסק — מתחת לכפתור
(function () { const bz = $('biz'); if (!bz) return; const d = document.createElement('div'); d.id = 'bizF'; d.className = 'form'; d.hidden = true;
  d.innerHTML = `<div class="in2"><label for="bName">שם החברה</label><input id="bName" autocomplete="organization"></div><div class="in2"><label for="bId">ח.פ / עוסק מורשה</label><input id="bId" inputmode="numeric" dir="ltr" style="text-align:right"></div>`;
  bz.after(d); })();

// ===== טעינה =====
async function loadCatalog() {
  const r = await fetch(API('catalog')); const j = await r.json();
  CAT = j || { on: false }; PR = CAT.prices || {}; ST = CAT.settings || {};
}
window.Mirala = { go, get CAT() { return CAT; }, get CART() { return CART; }, saveCart, toast, itemLine, fmt, esc, mirSvg, wa, API };
loadCatalog().catch(() => { CAT = { on: false }; }).then(() => {
  updCart();
  //  קישור מעקב מהוואטסאפ עובד גם כשהאתר סגור (סקירה 9/12 — קודם נפתח 'בקרוב')
  if (!CAT.on) { if (/^status\//.test(location.hash.slice(1))) go(location.hash.slice(1)); else soon(); return; }
  renderHome(); renderMirrors(); renderHelp();
  go(location.hash.slice(1) || 'home');
});
})();
