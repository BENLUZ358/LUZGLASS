//  ════════════════════════════════════════════════════════════════════════
//  Mirala — mirala-core.js · חישוב טהור (בלי DOM, בלי Firebase)
//  משמש גם את האתר (דפדפן) וגם את השרת (api/_mirala.js) — המחיר שנגבה מחושב כאן בשרת.
//  prices   = meta/mirala/prices   { mir:{[mm]:{rect,shape}}, tbl:{[sku]:{plain,temp,shapeAdd}} }  (₪ למ"ר; shapeAdd = %)
//  settings = meta/mirala/settings { ledOn, floatM2, ledM2, install, cornersAdd, minPol, minTmp, limits, lead, ship, lacobel, mirSku }
//  פריט מראה:  { type:'mir', shape, w, h, thick, hang:'glue'|'float', led, ledColor:'warm'|'neutral'|'cool', power:'yes'|'no', install, flip }
//  פריט שולחן: { type:'tbl', sku, lac, shape:'rect'|'oval'|'round', w, h, corners, temp, under:'legs'|'top' }
//  מידות בס"מ, בצעדים של 0.5.
//  ════════════════════════════════════════════════════════════════════════

//  הצורות (בן, 9/12): מלבן, עגולה, אובלית + 37 המראות הצורתיות של זגאגי (mirala-shapes.js). w0/h0 = מידת המקור בס"מ
const _ZS = (typeof module !== 'undefined' && module.exports) ? require('./mirala-shapes.js').MIRALA_ZSHAPES : MIRALA_ZSHAPES;
//  שמות לצורות של זגאגי, לפי המספר בשרטוט Mirors.dwg (בן אישר, 9/12). המספר נשאר בציור למפעל
const MIRALA_ZNAMES = ['גל', 'ענן', 'עלה', 'חלוק', 'שעועית', 'דיונה', 'נחל', 'טיפה', 'נוצה', 'אבן', 'ענף', 'סירה', 'כינור', 'צדף', 'קנה', 'שיבולת', 'להבה', 'בובה', 'סלע', 'כרית', 'שקד', 'שיח', 'בועה', 'ברוש', 'גביש', 'ירח', 'כנף', 'שמש', 'כד', 'גבעול', 'זית', 'גבעה', 'אגס', 'שער', 'מגילה', 'אי', 'פעמון'];
const MIRALA_SHAPES = [
  { id: 'rect', nm: 'מלבן', kind: 'rect', one: false },
  { id: 'round', nm: 'עגולה', kind: 'shape', one: true },
  { id: 'oval', nm: 'אובלית', kind: 'shape', one: false },
].concat(_ZS.map(z => ({ id: z.id, nm: MIRALA_ZNAMES[z.n - 1] || 'צורתית ' + z.n, n: z.n, kind: 'shape', one: false, w0: Math.round(z.bw / 10), h0: Math.round(z.bh / 10) })));
const MIRALA_LED = { warm: 'חם 3000K', neutral: 'טבעי 4000K', cool: 'קר 6000K' };
const MIRALA_TBL_SHAPES = { rect: { nm: 'מלבן', one: false }, oval: { nm: 'אובלי', one: false }, round: { nm: 'עגול', one: true } };

function _mShape(id) { return MIRALA_SHAPES.find(s => s.id === id) || null; }

function miralaPath(shape, w, h) {
  switch (shape) {
    case 'rect': return `M0 0 H${w} V${h} H0 Z`;
    case 'round': case 'oval': return `M${w / 2} 0 A${w / 2} ${h / 2} 0 1 1 ${w / 2} ${h} A${w / 2} ${h / 2} 0 1 1 ${w / 2} 0 Z`;
  }
  const z = _ZS.find(s => s.id === shape);
  if (!z) return '';
  const r = v => Math.round(v * 10) / 10, p = z.p;
  let d = '';
  for (let i = 0; i < p.length; i += 2) d += (i ? 'L' : 'M') + r(p[i] / 10000 * w) + ' ' + r(h - p[i + 1] / 10000 * h);
  return d + 'Z';
}

const _half = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? Math.round(n * 2) / 2 : 0; };
function miralaWeight(w, h, mm) { return Math.round((Number(w) || 0) * (Number(h) || 0) / 10000 * (Number(mm) || 0) * 2.5); }
const _thick = it => it.type === 'mir' ? Number(it.thick) || 5 : _tblMm(it.sku);
function _tblMm(sku) { const m = /^(\d{1,2})/.exec(String(sku || '')); return m ? Number(m[1]) : 8; }
const _isRound = it => it.type === 'mir' ? !!(_mShape(it.shape) || {}).one : it.shape === 'round';

//  מנרמל את הפריט במקום (חצאי ס"מ, עגול = קוטר) ומחזיר {ok, err}
function miralaSizeCheck(it, settings) {
  const s = settings || {}, L = s.limits || {}, min = L.min || 10, maxW = L.maxW || 320, maxH = L.maxH || 222;
  if (!it || (it.type !== 'mir' && it.type !== 'tbl')) return { ok: false, err: 'פריט לא מוכר' };
  if (it.type === 'mir' && !_mShape(it.shape)) return { ok: false, err: 'צורה לא מוכרת' };
  if (it.type === 'tbl' && !Object.prototype.hasOwnProperty.call(MIRALA_TBL_SHAPES, it.shape)) return { ok: false, err: 'צורה לא מוכרת' };
  it.w = _half(it.w); it.h = _isRound(it) ? it.w : _half(it.h);
  const lo = Math.min(it.w, it.h), hi = Math.max(it.w, it.h);
  if (!it.w || !it.h || lo < min || hi > maxW || lo > maxH)
    return { ok: false, err: `צריך מידה בין ${min} ל-${maxW}×${maxH} ס"מ` };
  if (it.type === 'mir') {
    if (![4, 5, 6].includes(Number(it.thick))) return { ok: false, err: 'עובי מראה: 4, 5 או 6 מ"מ' };
    if (it.hang !== 'glue' && it.hang !== 'float') return { ok: false, err: 'בחרו איך תולים' };
    const kg = miralaWeight(it.w, it.h, it.thick), max = L.floatMaxKg || 35;
    if (it.hang === 'float' && kg > max) return { ok: false, err: `מראה צפה — עד ${max} ק"ג. המראה הזאת כ-${kg} ק"ג` };
    if (it.led && !s.ledOn) return { ok: false, err: 'לד עוד לא זמין' };
    //  לד רק עם מראה צפה — האור צריך מרווח מהקיר (בן, 9/12). הצבע: חם/טבעי/קר, בלי תוספת מחיר
    if (it.led && it.hang !== 'float') return { ok: false, err: 'לד — רק עם מראה צפה' };
    it.ledColor = it.led ? (MIRALA_LED[it.ledColor] ? it.ledColor : 'warm') : '';
    it.power = it.led ? (it.power === 'yes' || it.power === 'no' ? it.power : '') : '';
  } else {
    if (it.under === 'legs' && !it.temp) return { ok: false, err: 'זכוכית על רגליים — רק מחוסמת' };
    if (it.corners && it.shape !== 'rect') return { ok: false, err: 'פינות מעוגלות — רק במלבן' };
  }
  return { ok: true, err: '' };
}

function miralaLead(it, settings) {
  const l = (settings && settings.lead) || {}, cut = l.cut || 2, shape = l.shape || 4, temp = l.temp || 5, fx = l.floatExtra == null ? 1 : l.floatExtra;
  if (it.type === 'mir') return (it.shape === 'rect' ? cut : shape) + (it.hang === 'float' ? fx : 0);
  return it.temp ? temp : it.shape === 'rect' ? cut : shape;
}

//  {total, m2, charged_m2, lines:[{label, amount}]} — null אם אין מחיר לפריט
function miralaPrice(it, prices, settings) {
  const P = prices || {}, s = settings || {};
  const w = Number(it.w) || 0, h = _isRound(it) ? w : Number(it.h) || 0, m2 = w * h / 10000;
  const lines = [];
  if (it.type === 'mir') {
    const row = (P.mir || {})[Number(it.thick)] || (P.mir || {})[String(it.thick)];
    const rate = row && Number(it.shape === 'rect' ? row.rect : row.shape);
    if (!rate) return null;
    const a = Math.max(m2, s.minPol || 0.2);
    lines.push({ key: 'mirror', label: 'מראה', amount: a * rate });
    if (it.hang === 'float') lines.push({ key: 'float', label: 'מראה צפה', amount: a * (Number(s.floatM2) || 0) });
    if (it.led) lines.push({ key: 'led', label: 'לד', amount: a * (Number(s.ledM2) || 0) });
    if (it.install) lines.push({ key: 'install', label: 'הרכבה', amount: Number(s.install) || 0 });
    return { total: lines.reduce((t, l) => t + l.amount, 0), m2, charged_m2: a, rate, lines };
  }
  const row = (P.tbl || {})[it.sku];
  const rate = row && Number(it.temp ? row.temp : row.plain);
  if (!rate) return null;
  const a = Math.max(m2, it.temp ? (s.minTmp || 0.5) : (s.minPol || 0.2));
  let glass = a * rate;
  if (it.shape !== 'rect') glass *= 1 + (Number(row.shapeAdd) || 0) / 100;
  lines.push({ key: 'glass', label: 'זכוכית', amount: glass });
  if (it.corners) lines.push({ key: 'corners', label: 'פינות מעוגלות', amount: Number(s.cornersAdd) || 0 });
  if (it.install) lines.push({ key: 'install', label: 'הרכבה', amount: Number(s.install) || 0 });
  return { total: lines.reduce((t, l) => t + l.amount, 0), m2, charged_m2: a, rate, lines };
}

//  ship: { kind:'delivery'|'pickup', city }
function miralaCartCheck(cart, ship, prices, settings) {
  const s = settings || {}, errors = [], items = [];
  if (!Array.isArray(cart) || !cart.length) return { ok: false, errors: ['הסל ריק'], items, shipPrice: 0, total: 0, lead: 0 };
  if (cart.length > 30) return { ok: false, errors: ['יותר מדי פריטים בהזמנה אחת'], items, shipPrice: 0, total: 0, lead: 0 };
  cart.forEach((raw, i) => {
    const it = Object.assign({}, raw); delete it.price;
    const c = miralaSizeCheck(it, s);
    if (!c.ok) { errors.push(`פריט ${i + 1}: ${c.err}`); return; }
    const p = miralaPrice(it, prices, s);
    if (!p) { errors.push(`פריט ${i + 1}: אין מחיר למוצר הזה`); return; }
    items.push(Object.assign(it, { price: Math.round(p.total) }));
  });
  const sh = ship || {}, cfg = s.ship || {};
  let shipPrice = 0;
  //  משלוח כבוי (בן, 9/12: "אולי אתחיל בלי משלוח") — רק איסוף, ובלי הרכבה
  if (!miralaDeliveryOn(s) && cart.some(c => c && c.install)) errors.push('הרכבה — רק עם משלוח, ואין משלוחים כרגע');
  if (sh.kind === 'delivery' && !miralaDeliveryOn(s)) errors.push('אין משלוחים כרגע — רק איסוף עצמי מהמפעל');
  else if (sh.kind === 'pickup') {
    if (cfg.pickup === false) errors.push('אין איסוף עצמי כרגע');
    if (cart.some(c => c && c.install)) errors.push('הרכבה — רק עם משלוח');
  } else if (sh.kind === 'delivery') {
    const city = miralaCityKey(sh.city);
    const z = city && (cfg.zones || []).find(z => (z.cities || []).some(c => miralaCityKey(c) === city));
    if (!z) errors.push('אין משלוח לעיר הזאת כרגע — כתבו לנו בוואטסאפ');
    else shipPrice = Number(z.price) || 0;
  } else errors.push('בחרו משלוח או איסוף');
  const lead = items.reduce((m, it) => Math.max(m, miralaLead(it, s)), 0);
  const total = items.reduce((t, it) => t + it.price, 0) + shipPrice;
  return { ok: !errors.length, errors: [...new Set(errors)], items, shipPrice, total, lead };
}

//  משלוח דולק: לא כובה במנהל ויש לפחות אזור אחד
function miralaDeliveryOn(settings) { const c = (settings && settings.ship) || {}; return c.delivery !== false && (c.zones || []).length > 0; }

//  המע"מ שבתוך מחיר כולל מע"מ (ברירת מחדל 18%)
function miralaVat(total, settings) { const r = Number(settings && settings.vat != null ? settings.vat : 18); return Math.round(total * r / (100 + r)); }

//  מספר הצעה (בן, 9/12): נגזר מההגדרה עצמה — אותה מראה = אותו מספר, בלי לשמור בשרת
function miralaQuoteId(items) {
  const k = JSON.stringify((items || []).map(it => [it.type, it.shape, it.w, it.h, it.thick, it.hang, !!it.led, it.ledColor || '', !!it.install, !!it.flip, it.sku || '', it.temp ? 1 : 0, it.under || '', it.corners ? 1 : 0, it.lac || '']));
  let h = 2166136261; for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return 'M-' + (h % 60466176).toString(36).toUpperCase().padStart(5, '0');
}

//  קרשים מוצעים למראה צפה (מועצת תפעול, 9/12) — לציור למפעל, מסומן "מוצע": 2 קרשים ב-15% וב-85% מהגובה
//  (שלישי באמצע מעל 120 ס"מ גובה או 20 ק"ג), אורך = רוחב הצורה בגובה הזה פחות 10 ס"מ. at = אחוז מהגובה, מלמטה
function _chord(it, f) {
  const s = _mShape(it.shape) || {}, w = Number(it.w) || 0, h = s.one ? w : Number(it.h) || 0;
  if (s.id === 'rect') return w;
  if (s.id === 'round' || s.id === 'oval') { const t = 2 * f - 1; return w * Math.sqrt(Math.max(0, 1 - t * t)); }
  const z = _ZS.find(q => q.id === s.id); if (!z) return 0;
  const y = f * 10000, xs = [];
  for (let i = 0, n = z.p.length / 2; i < n; i++) {
    const x1 = z.p[2 * i], y1 = z.p[2 * i + 1], j = (i + 1) % n, x2 = z.p[2 * j], y2 = z.p[2 * j + 1];
    if ((y1 <= y) !== (y2 <= y)) xs.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1));
  }
  xs.sort((a, b) => a - b); let best = 0;
  for (let i = 0; i + 1 < xs.length; i += 2) best = Math.max(best, xs[i + 1] - xs[i]);
  return best / 10000 * w;
}
function miralaBattens(it) {
  if (!it || it.type !== 'mir' || it.hang !== 'float') return [];
  const s = _mShape(it.shape) || {}, w = Number(it.w) || 0, h = s.one ? w : Number(it.h) || 0;
  const at = h > 120 || miralaWeight(w, h, it.thick) > 20 ? [15, 50, 85] : [15, 85];
  return at.map(p => ({ at: p, len: Math.max(0, Math.floor(_chord(it, p / 100) - 10)) })).filter(b => b.len >= 10);
}

//  שם עיר להשוואה: בלי מקפים, גרשיים ורווחים כפולים ("תל-אביב יפו" = "תל אביב-יפו")
function miralaCityKey(c) { return String(c == null ? '' : c).replace(/[-–־"'׳״]/g, ' ').replace(/\s+/g, ' ').trim(); }

//  הדמיית המראה בחדר (בן, 9/12) — הנתונים להדמיה של זגאגי (mirala/zg, renderShower). מ"מ; null לצורה לא מוכרת
function miralaViewPayload(it) {
  const s = _mShape(it && it.shape); if (!s) return null;
  const w = Math.round((Number(it.w) || 0) * 10), h = s.one ? w : Math.round((Number(it.h) || 0) * 10);
  //  מודבקת יושבת על הקיר; צפה 25 מ"מ ממנו (standoffMm — תוספת של Mirala בעותק של זגאגי)
  const m = { type: 'מראה', thicknessMm: Number(it.thick) || 5, widthMm: w, heightMm: h, shape: s.id, led: !!it.led, ledColor: MIRALA_LED[it.ledColor] ? it.ledColor : 'warm',
    standoffMm: it.hang === 'float' ? 25 : 3,
    mountHeightMm: h >= 1400 ? 50 : Math.max(950, Math.min(1500 - h / 2, 2200 - h)) };
  if (s.id === 'rect') m.cornerRadiusMm = 0;
  const z = _ZS.find(q => q.id === s.id);
  if (z) {
    const pts = []; for (let i = 0; i < z.p.length; i += 2) { const x = z.p[i] / 10000 * z.bw; pts.push({ x: it.flip ? z.bw - x : x, y: z.p[i + 1] / 10000 * z.bh }); }
    m.shape = 'contour';
    m.template = { v: 1, id: z.id, name: s.nm, baseWidthMm: z.bw, baseHeightMm: z.bh, resizeMode: 'stretch', points: pts };
  }
  return { renderV: 1, product: 'mirror', mirror: m };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MIRALA_SHAPES, MIRALA_TBL_SHAPES, miralaPath, miralaWeight, miralaSizeCheck, miralaLead, miralaPrice, miralaCartCheck, miralaCityKey, miralaViewPayload, miralaDeliveryOn, miralaVat, miralaQuoteId, miralaBattens, MIRALA_LED };
}
