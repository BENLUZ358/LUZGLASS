//  ════════════════════════════════════════════════════════════════════════
//  Mirala — mirala-admin.js · לוגיקת הלשונית "🛒 Mirala" במחירונים (בן, 8/12)
//  שומר ב-meta/mirala/prices וב-meta/mirala/settings (המבנה מתואר ב-mirala-core.js).
//  ════════════════════════════════════════════════════════════════════════

function miralaAdminDefaults() {
  return {
    prices: { mir: { 4: { rect: 400, shape: 600 }, 5: { rect: 450, shape: 650 }, 6: { rect: 500, shape: 700 } }, tbl: {} },
    settings: {
      on: false, previewKey: '', ledOn: false, floatM2: 120, ledM2: 300, install: 250, cornersAdd: 60, minPol: 0.2, minTmp: 0.5,
      limits: { min: 10, maxW: 320, maxH: 222, floatMaxKg: 35 }, lead: { cut: 2, shape: 4, temp: 5, floatExtra: 1 },
      ship: { pickup: true, zones: [] }, lacobel: [], tblSkus: {}, mirSku: { 4: '4MIRM', 5: '5MIRM', 6: '6MIRM' },
    },
  };
}

//  מק"טים לשולחן: זכוכית פעילה בלבד, בלי גלינה ובלי פרזול
//  בקטלוג החיסום הוא חלק מהמק"ט (10SM / 10SMH). באתר "מחוסם" הוא בחירה, ולכן התאום המחוסם
//  של מק"ט מלוטש לא מוצג בנפרד — ההזמנה יוצאת בו לבד כשהלקוח בוחר מחוסם (lgMiralaTblSku).
function miralaAdminTblRows(catalog) {
  const ok = (catalog || []).filter(e => e && e.code && e.kind !== 'hardware' && e.active !== false && !/גלינה/.test(e.name || ''));
  const codes = new Set(ok.map(e => e.code));
  return ok.filter(e => !(/MH$/.test(e.code) && codes.has(e.code.slice(0, -1))))
    .map(e => ({ code: e.code, name: e.name || '' })).sort((a, b) => a.code.localeCompare(b.code));
}

function miralaAdminCities(text) {
  return String(text || '').split(/[,،\n]/).map(s => s.trim()).filter(Boolean);
}

const _maNum = v => v !== '' && v != null && isFinite(Number(v)) && Number(v) >= 0;

//  מחזיר רשימת שגיאות בעברית (ריקה = אפשר לשמור)
function miralaAdminValidate(prices, settings) {
  const err = [], P = prices || {}, s = settings || {};
  [4, 5, 6].forEach(t => {
    const r = (P.mir || {})[t] || {};
    if (!_maNum(r.rect) || !_maNum(r.shape)) err.push(`מחיר מראה ${t} מ"מ — צריך מספר`);
  });
  Object.entries(P.tbl || {}).forEach(([sku, r]) => {
    if (!r) return;
    ['plain', 'temp', 'shapeAdd'].forEach(k => { if (r[k] !== '' && r[k] != null && !_maNum(r[k])) err.push(`מחיר ${sku} — צריך מספר`); });
  });
  ['floatM2', 'ledM2', 'install', 'cornersAdd'].forEach(k => { if (!_maNum(s[k])) err.push('מחיר תוספת — צריך מספר'); });
  [4, 5, 6].forEach(t => { if (!String((s.mirSku || {})[t] || '').trim()) err.push(`חסר מק"ט למראה ${t} מ"מ`); });
  ((s.ship || {}).zones || []).forEach((z, i) => {
    if (!String(z.name || '').trim()) err.push(`אזור משלוח ${i + 1} — חסר שם`);
    if (!_maNum(z.price)) err.push(`אזור משלוח ${z.name || i + 1} — מחיר צריך מספר`);
  });
  //  משלוח עם מתג (בן, 9/12): דולק צריך אזור; בלי משלוח ובלי איסוף הלקוח לא יכול להזמין
  const sh = s.ship || {}, zones = (sh.zones || []).length;
  if (sh.delivery === true && !zones) err.push('משלוחים דולקים — צריך לפחות אזור משלוח אחד');
  if (sh.pickup === false && (sh.delivery === false || !zones)) err.push('אין משלוח ואין איסוף עצמי — לקוח לא יוכל להזמין. הדליקו לפחות אחד');
  return [...new Set(err)];
}

//  מספרים כמספרים לפני שמירה
function miralaAdminClean(prices, settings) {
  const n = v => v === '' || v == null ? null : Number(v);
  const P = { mir: {}, tbl: {} };
  [4, 5, 6].forEach(t => { const r = (prices.mir || {})[t] || {}; P.mir[t] = { rect: n(r.rect), shape: n(r.shape) }; });
  Object.entries(prices.tbl || {}).forEach(([k, r]) => { if (r && (n(r.plain) || n(r.temp))) P.tbl[k] = { plain: n(r.plain), temp: n(r.temp), shapeAdd: n(r.shapeAdd) || 0 }; });
  const S = JSON.parse(JSON.stringify(settings));
  ['floatM2', 'ledM2', 'install', 'cornersAdd'].forEach(k => S[k] = Number(S[k]) || 0);
  S.ship.zones = (S.ship.zones || []).map(z => ({ name: String(z.name).trim(), price: Number(z.price) || 0, cities: Array.isArray(z.cities) ? z.cities : miralaAdminCities(z.cities) }));
  S.lacobel = (S.lacobel || []).filter(l => l && String(l.name || '').trim());
  //  מספר וואטסאפ של האתר: 05X → 9725X (לקישור wa.me); כתובת איסוף — טקסט חופשי קצר
  { const d = String(S.wa || '').replace(/\D/g, ''); S.wa = d.startsWith('0') ? '972' + d.slice(1) : d; }
  S.pickupAddr = String(S.pickupAddr || '').trim().slice(0, 160);
  return { prices: P, settings: S };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { miralaAdminDefaults, miralaAdminTblRows, miralaAdminCities, miralaAdminValidate, miralaAdminClean };
}
