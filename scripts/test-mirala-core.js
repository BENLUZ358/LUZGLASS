#!/usr/bin/env node
//  Mirala — חישוב מחיר/משקל/זמן/מגבלות (בן, 8/12): node scripts/test-mirala-core.js
const C = require('../mirala-core.js');
let fail = 0;
const check = (name, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : `\n     expected ${JSON.stringify(exp)}, got ${JSON.stringify(got)}`)); };
const r2 = n => Math.round(n * 100) / 100;

const prices = { mir: { 4: { rect: 400, shape: 600 }, 5: { rect: 450, shape: 650 }, 6: { rect: 500, shape: 700 } },
  tbl: { '08S': { plain: 380, temp: 520, shapeAdd: 15 } } };
const settings = { on: true, ledOn: false, floatM2: 120, ledM2: 300, install: 250, cornersAdd: 60, minPol: 0.2, minTmp: 0.5,
  limits: { min: 10, maxW: 320, maxH: 222, floatMaxKg: 35 }, lead: { cut: 2, shape: 4, temp: 5, floatExtra: 1 },
  ship: { pickup: true, zones: [{ name: 'מרכז', price: 150, cities: ['תל אביב', 'רמת גן'] }] }, lacobel: [{ code: 'L1', name: 'שחור', hex: '#000' }],
  mirSku: { 4: '4MIRM', 5: '5MIRM', 6: '6MIRM' } };
const mir = o => Object.assign({ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue', led: false, install: false }, o);
const tbl = o => Object.assign({ type: 'tbl', sku: '08S', shape: 'rect', w: 120, h: 70, corners: false, temp: true, under: 'legs' }, o);

const p1 = C.miralaPrice(mir(), prices, settings);
check('C1 oval 60x90 5mm glued = 0.54 m2 × shape price', [r2(p1.m2), r2(p1.total)], [0.54, r2(0.54 * 650)]);
const p2 = C.miralaPrice(mir({ shape: 'rect', w: 30, h: 30 }), prices, settings);
check('C2 rect 30x30 charged at 0.2 m2 minimum', [r2(p2.charged_m2), r2(p2.total)], [0.2, 90]);
const p3 = C.miralaPrice(mir({ hang: 'float' }), prices, settings);
check('C3 floating adds charged_m2 × floatM2 and +1 lead day', [r2(p3.total), C.miralaLead(mir({ hang: 'float' }), settings)], [r2(0.54 * 650 + 0.54 * 120), 5]);
check('C4 floating 100x150x6 (22.5kg) ok; 150x200x6 (45kg) refused with 35 in message',
  [C.miralaSizeCheck(mir({ hang: 'float', w: 100, h: 150, thick: 6 }), settings).ok, /35/.test(C.miralaSizeCheck(mir({ hang: 'float', w: 150, h: 200, thick: 6 }), settings).err || '')], [true, true]);
const it5 = mir({ w: 60.3 }); C.miralaSizeCheck(it5, settings);
check('C5 60.3 stored as 60.5; 9 and 321 refused', [it5.w, C.miralaSizeCheck(mir({ w: 9 }), settings).ok, C.miralaSizeCheck(mir({ w: 321 }), settings).ok], [60.5, false, false]);
const it6 = mir({ shape: 'round', w: 50, h: 999 }); C.miralaSizeCheck(it6, settings);
check('C6 round: h follows w', it6.h, 50);
check('C7 table on legs not tempered → refused', C.miralaSizeCheck(tbl({ temp: false, under: 'legs' }), settings).ok, false);
check('C8 tempered table 40x40 charged at 0.5 m2', r2(C.miralaPrice(tbl({ w: 40, h: 40 }), prices, settings).charged_m2), 0.5);
check('C9 led while ledOn false → refused', C.miralaSizeCheck(mir({ led: true }), settings).ok, false);
check('C10 install + pickup → refused', C.miralaCartCheck([mir({ install: true })], { kind: 'pickup' }, prices, settings).ok, false);
check('C11 city outside zones → refused', C.miralaCartCheck([mir()], { kind: 'delivery', city: 'אילת' }, prices, settings).ok, false);
const cc = C.miralaCartCheck([mir(), tbl()], { kind: 'delivery', city: 'רמת גן' }, prices, settings);
check('C12 cart total = items + shipping', [cc.ok, r2(cc.total), cc.shipPrice], [true, r2(cc.items[0].price + cc.items[1].price + 150), 150]);
check('C13 cart lead = max of items', cc.lead, 5);
check('C14 path for every shape', C.MIRALA_SHAPES.every(s => /^M/.test(C.miralaPath(s.id, 60, 90))), true);
check('C15 weight 100x100x5 = 12.5 → 13kg', C.miralaWeight(100, 100, 5), 13);
check('C16 unknown table sku refused', C.miralaCartCheck([tbl({ sku: 'NOPE' })], { kind: 'pickup' }, prices, settings).ok, false);

{ const z = { pickup: true, zones: [{ name: 'מרכז', price: 150, cities: ['תל אביב יפו'] }] }, st = Object.assign({}, settings, { ship: z });
  const ok = c => C.miralaCartCheck([{ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue' }], { kind: 'delivery', city: c, street: 'x' }, prices, st).ok;
  check('C17 city match ignores dashes, double spaces, quotes', [ok('תל-אביב יפו'), ok('  תל  אביב-יפו '), ok('חיפה')], [true, true, false]);
  check('C18 table shape from the object prototype is refused', C.miralaSizeCheck({ type: 'tbl', sku: 'x', shape: 'constructor', w: 100, h: 60, temp: true, under: 'legs' }, settings).ok, false); }
{ const ids = C.MIRALA_SHAPES.map(s => s.id), z = C.MIRALA_SHAPES.find(s => s.id === 'z01');
  check('C19 shapes = rect, round, oval + the 37 ZGAGI shapes (no arch/pebble/capsule)', [ids.slice(0, 3), ids.length, ids[3], ids[39], ['arch', 'pebble', 'capsule'].some(x => ids.includes(x))], [['rect', 'round', 'oval'], 40, 'z01', 'z37', false]);
  check('C20 ZGAGI shape: shape price, not one-size, base size in cm', [z.kind, z.one, z.w0, z.h0], ['shape', false, 154, 70]);
  const d = C.miralaPath('z01', 154, 70), nums = d.match(/-?[\d.]+/g).map(Number), xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2);
  check('C21 ZGAGI path fits the box', [d[0], d.slice(-1), Math.min(...xs) >= 0, Math.max(...xs) <= 154, Math.min(...ys) >= 0, Math.max(...ys) <= 70, Math.round(Math.max(...xs)), Math.round(Math.max(...ys))], ['M', 'Z', true, true, true, true, 154, 70]);
  check('C22 ZGAGI shape priced at the shape price', r2(C.miralaPrice(mir({ shape: 'z05' }), prices, settings).total), r2(0.54 * 650));
  check('C23 unknown shape refused', C.miralaSizeCheck(mir({ shape: 'arch' }), settings).ok, false);
  const nm = id => C.MIRALA_SHAPES.find(s => s.id === id).nm, zn = C.MIRALA_SHAPES.filter(s => /^z/.test(s.id)).map(s => s.nm);
  check('C24 shapes have names (Ben 9/12), each once', [nm('z01'), nm('z02'), nm('z05'), nm('z37'), new Set(zn).size, zn.some(n => /צורתית/.test(n))], ['גל', 'ענן', 'שעועית', 'פעמון', 37, false]); }
//  C25–C34 — לד, תליה, הצעה, משלוח עם מתג (בן, 9/12)
{ const on = Object.assign({}, settings, { ledOn: true });
  check('C25 LED only with floating (Ben 9/12)', [C.miralaSizeCheck(mir({ led: true, hang: 'glue' }), on).ok, /צפה/.test(C.miralaSizeCheck(mir({ led: true, hang: 'glue' }), on).err), C.miralaSizeCheck(mir({ led: true, hang: 'float' }), on).ok], [false, true, true]);
  const it = mir({ led: true, hang: 'float', ledColor: 'pink' }); C.miralaSizeCheck(it, on);
  check('C26 LED colour: warm/neutral/cool, anything else → warm; no LED → no colour', [it.ledColor, (() => { const x = mir({ led: true, hang: 'float', ledColor: 'cool' }); C.miralaSizeCheck(x, on); return x.ledColor; })(), (() => { const x = mir({ ledColor: 'cool' }); C.miralaSizeCheck(x, on); return x.ledColor; })()], ['warm', 'cool', '']);
  const p = C.miralaPrice(mir({ led: true, hang: 'float' }), prices, on);
  check('C27 price lines carry keys + mirror rate/m² for the quote', [p.lines.map(l => l.key), p.rate, r2(p.charged_m2)], [['mirror', 'float', 'led'], 650, 0.54]);
  check('C28 VAT inside a total (18%)', [C.miralaVat(1180), C.miralaVat(1180, { vat: 17 })], [180, 171]);
  const v = C.miralaViewPayload(mir({ led: true, hang: 'float', ledColor: 'neutral' })).mirror, g = C.miralaViewPayload(mir()).mirror;
  check('C29 3D: LED colour passed; glued sits on the wall, floating 25mm off', [v.ledColor, v.led, v.standoffMm, g.standoffMm, g.led], ['neutral', true, 25, 3, false]); }
{ const off = Object.assign({}, settings, { ship: { delivery: false, pickup: true, zones: [{ name: 'מרכז', price: 150, cities: ['רמת גן'] }] } }), none = Object.assign({}, settings, { ship: { pickup: true, zones: [] } });
  check('C30 delivery switch: on when zones and not switched off', [C.miralaDeliveryOn(settings), C.miralaDeliveryOn(off), C.miralaDeliveryOn(none)], [true, false, false]);
  check('C31 delivery off → server refuses delivery, pickup still fine', [C.miralaCartCheck([mir()], { kind: 'delivery', city: 'רמת גן' }, prices, off).ok, C.miralaCartCheck([mir()], { kind: 'pickup' }, prices, off).ok], [false, true]);
  check('C32 delivery off → install refused', C.miralaCartCheck([mir({ install: true })], { kind: 'delivery', city: 'רמת גן' }, prices, off).ok, false); }
{ const b = C.miralaBattens(mir({ shape: 'rect', w: 80, h: 100, hang: 'float' })), big = C.miralaBattens(mir({ shape: 'rect', w: 80, h: 150, hang: 'float' })), ov = C.miralaBattens(mir({ shape: 'oval', w: 60, h: 90, hang: 'float' }));
  check('C33 suggested battens: 2 at 15%/85% height, width−10; 3rd above 120cm; oval shorter at the ends', [b.map(x => [x.at, x.len]), big.length, ov.length, ov[0].len < 50, ov[0].len > 10, C.miralaBattens(mir()).length], [[[15, 70], [85, 70]], 3, 2, true, true, 0]);
  const zb = C.miralaBattens(mir({ shape: 'z05', w: 90, h: 76, hang: 'float' }));
  check('C33b ZGAGI shape: battens fit inside the outline', zb.every(x => x.len > 0 && x.len < 90), true); }
check('C34 quote number: same mirror → same number, different → different', [C.miralaQuoteId([mir()]) === C.miralaQuoteId([mir()]), C.miralaQuoteId([mir()]) === C.miralaQuoteId([mir({ w: 61 })]), /^M-[0-9A-Z]{5}$/.test(C.miralaQuoteId([mir()]))], [true, false, true]);
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
