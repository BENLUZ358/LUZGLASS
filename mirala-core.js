//  ════════════════════════════════════════════════════════════════════════
//  Mirala — mirala-core.js · חישוב טהור (בלי DOM, בלי Firebase)
//  משמש גם את האתר (דפדפן) וגם את השרת (api/_mirala.js) — המחיר שנגבה מחושב כאן בשרת.
//  prices   = meta/mirala/prices   { mir:{[mm]:{rect,shape}}, tbl:{[sku]:{plain,temp,shapeAdd}} }  (₪ למ"ר; shapeAdd = %)
//  settings = meta/mirala/settings { ledOn, floatM2, ledM2, install, cornersAdd, minPol, minTmp, limits, lead, ship, lacobel, mirSku }
//  פריט מראה:  { type:'mir', shape, w, h, thick, hang:'glue'|'float', led, install, flip }
//  פריט שולחן: { type:'tbl', sku, lac, shape:'rect'|'oval'|'round', w, h, corners, temp, under:'legs'|'top' }
//  מידות בס"מ, בצעדים של 0.5.
//  ════════════════════════════════════════════════════════════════════════

const MIRALA_SHAPES = [
  { id: 'arch', nm: 'קשת', kind: 'shape', one: false },
  { id: 'pebble', nm: 'אורגנית', kind: 'shape', one: false },
  { id: 'round', nm: 'עגולה', kind: 'shape', one: true },
  { id: 'capsule', nm: 'קפסולה', kind: 'shape', one: false },
  { id: 'oval', nm: 'אובלית', kind: 'shape', one: false },
  { id: 'rect', nm: 'מלבן', kind: 'rect', one: false },
];
const MIRALA_TBL_SHAPES = { rect: { nm: 'מלבן', one: false }, oval: { nm: 'אובלי', one: false }, round: { nm: 'עגול', one: true } };

function _mShape(id) { return MIRALA_SHAPES.find(s => s.id === id) || null; }

function miralaPath(shape, w, h) {
  const r = Math.min(w / 2, h);
  switch (shape) {
    case 'arch': return `M0 ${h} V${r} A${w / 2} ${r} 0 0 1 ${w} ${r} V${h} Z`;
    case 'rect': return `M0 0 H${w} V${h} H0 Z`;
    case 'round': case 'oval': return `M${w / 2} 0 A${w / 2} ${h / 2} 0 1 1 ${w / 2} ${h} A${w / 2} ${h / 2} 0 1 1 ${w / 2} 0 Z`;
    case 'capsule': { const c = Math.min(w, h) / 2;
      return `M${c} 0 H${w - c} A${c} ${c} 0 0 1 ${w} ${c} V${h - c} A${c} ${c} 0 0 1 ${w - c} ${h} H${c} A${c} ${c} 0 0 1 0 ${h - c} V${c} A${c} ${c} 0 0 1 ${c} 0 Z`; }
    case 'pebble': return `M${w * .2} ${h * .06} C${w * .6} ${-h * .03} ${w * 1.02} ${h * .12} ${w * .97} ${h * .5} C${w * .93} ${h * .88} ${w * .6} ${h * 1.01} ${w * .3} ${h * .95} C${-w * .03} ${h * .88} ${-w * .03} ${h * .3} ${w * .2} ${h * .06} Z`;
    default: return '';
  }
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
    lines.push({ label: 'מראה', amount: a * rate });
    if (it.hang === 'float') lines.push({ label: 'מראה צפה', amount: a * (Number(s.floatM2) || 0) });
    if (it.led) lines.push({ label: 'לד', amount: a * (Number(s.ledM2) || 0) });
    if (it.install) lines.push({ label: 'הרכבה', amount: Number(s.install) || 0 });
    return { total: lines.reduce((t, l) => t + l.amount, 0), m2, charged_m2: a, lines };
  }
  const row = (P.tbl || {})[it.sku];
  const rate = row && Number(it.temp ? row.temp : row.plain);
  if (!rate) return null;
  const a = Math.max(m2, it.temp ? (s.minTmp || 0.5) : (s.minPol || 0.2));
  let glass = a * rate;
  if (it.shape !== 'rect') glass *= 1 + (Number(row.shapeAdd) || 0) / 100;
  lines.push({ label: 'זכוכית', amount: glass });
  if (it.corners) lines.push({ label: 'פינות מעוגלות', amount: Number(s.cornersAdd) || 0 });
  if (it.install) lines.push({ label: 'הרכבה', amount: Number(s.install) || 0 });
  return { total: lines.reduce((t, l) => t + l.amount, 0), m2, charged_m2: a, lines };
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
  if (sh.kind === 'pickup') {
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
  return { ok: !errors.length, errors, items, shipPrice, total, lead };
}

//  שם עיר להשוואה: בלי מקפים, גרשיים ורווחים כפולים ("תל-אביב יפו" = "תל אביב-יפו")
function miralaCityKey(c) { return String(c == null ? '' : c).replace(/[-–־"'׳״]/g, ' ').replace(/\s+/g, ' ').trim(); }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MIRALA_SHAPES, MIRALA_TBL_SHAPES, miralaPath, miralaWeight, miralaSizeCheck, miralaLead, miralaPrice, miralaCartCheck, miralaCityKey };
}
