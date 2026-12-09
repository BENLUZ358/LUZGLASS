#!/usr/bin/env node
//  Mirala — האתר בדפדפן מדומה (בן, 8/12): node scripts/test-mirala-ui.js   (צריך jsdom)
//  רוחב 375 בלי גלילה לרוחב נבדק בדפדפן האמיתי (jsdom לא מחשב פריסה).
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const C = require('../mirala-core.js');
let fail = 0;
const check = (name, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : `\n     expected ${JSON.stringify(exp)}, got ${JSON.stringify(got)}`)); };
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));

const prices = { mir: { 4: { rect: 400, shape: 600 }, 5: { rect: 450, shape: 650 }, 6: { rect: 500, shape: 700 } },
  tbl: { '08S': { plain: 380, temp: 520, shapeAdd: 15 }, '06LAC': { plain: 500, temp: 0, shapeAdd: 10 } } };
const settings = { on: true, ledOn: false, floatM2: 120, ledM2: 300, install: 250, cornersAdd: 60, minPol: 0.2, minTmp: 0.5,
  limits: { min: 10, maxW: 320, maxH: 222, floatMaxKg: 35 }, lead: { cut: 2, shape: 4, temp: 5, floatExtra: 1 },
  ship: { pickup: true, zones: [{ name: 'מרכז', price: 150, cities: ['רמת גן'] }] }, lacobel: [{ code: 'L1', name: 'שחור', hex: '#111111' }],
  mirSku: { 4: '4MIRM', 5: '5MIRM', 6: '6MIRM' } };
const catalog = o => Object.assign({ on: true, prices, settings, tblGlass: [{ sku: '08S', nm: 'זכוכית 8 שקוף', mm: 8 }, { sku: '06LAC', nm: 'לקובל 6', mm: 6 }], wa: '972500000000' }, o);

async function open(cat, url, store, fx) {
  const html = read('mirala/index.html').replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: url || 'https://luzglass.vercel.app/mirala/', pretendToBeVisual: true });
  const w = dom.window;
  if (store) w.localStorage.setItem('miralaCart', store);
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
  w.fetch = fx || (async u => ({ ok: true, status: 200, json: async () => (String(u).includes('a=catalog') ? cat : {}) }));
  //  כמו בדפדפן: תגי script (const בראש קובץ משותף בין הקבצים)
  for (const f of ['mirala-shapes.js', 'mirala-core.js', 'mirala/mirala-app.js']) { const sc = w.document.createElement('script'); sc.textContent = read(f); w.document.body.appendChild(sc); }
  await tick(60);
  return w;
}
const $ = (w, s) => w.document.querySelector(s);
const typeIn = (w, id, v) => { const el = $(w, '#' + id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const nav = async (w, h) => { w.location.hash = h; w.dispatchEvent(new w.HashChangeEvent('hashchange')); await tick(); };

(async () => {
  //  U2/U3 — מגדיר המראה
  let w = await open(catalog());
  check('U0 home shows shapes with a real "from" price', /₪351/.test($(w, '#homeShapes').textContent), true);
  $(w, '#mirGrid [data-shape="oval"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await nav(w, 'cfg');
  check('U2a size fields start empty', [$(w, '#in-w').value, $(w, '#in-h').value], ['', '']);
  $(w, '#pNext').click(); await tick();
  check('U2b "המשך" with empty size shows error and stays', [$(w, '#sErr').classList.contains('on'), !!$(w, '#in-w')], [true, true]);
  typeIn(w, 'in-w', '60'); typeIn(w, 'in-h', '90');
  const exp = '₪' + Math.round(C.miralaPrice({ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue' }, prices, settings).total).toLocaleString('he-IL');
  check('U3 price bar = miralaPrice of the same item (glued by default, matches the card)', $(w, '#pTot').textContent, exp);
  $(w, '#pNext').click(); await tick();
  check('U5 no LED row when ledOn is false', !!$(w, '[data-led]'), false);
  $(w, '#pNext').click(); await tick(); $(w, '#pNext').click(); await tick();
  check('U4a "הוסף לסל" opens the sheet, stays on the configurator', [$(w, '#sheet').classList.contains('on'), $(w, '#s-cfg').classList.contains('on')], [true, true]);
  const saved = w.localStorage.getItem('miralaCart');
  check('U4b cart saved in localStorage', JSON.parse(saved || '[]').length, 1);
  w = await open(catalog(), null, saved);
  check('U4c after reload the cart is still there', $(w, '#cartN').textContent, '1');

  //  U5b — לד מוצג כשמותר
  w = await open(catalog({ settings: Object.assign({}, settings, { ledOn: true }) }));
  w.eval(`Object.assign(S,{shape:'oval',w:60,h:90,step:2})`); await nav(w, 'cfg');
  check('U5b LED row shown when ledOn', !!$(w, '[data-led]'), true);

  //  U6 — אתר סגור
  w = await open(catalog({ on: false }));
  check('U6 site off → "בקרוב" screen, no shop', [$(w, '#s-soon').classList.contains('on'), $(w, '.bnav').hidden], [true, true]);

  //  U7 — שולחן: זכוכית מהקטלוג, לקובל עם צבעים, רגליים = מחוסם בלבד
  w = await open(catalog());
  await nav(w, 'table');
  check('U7a table glass options come from the catalog', [...w.document.querySelectorAll('[data-glass]')].map(b => b.dataset.glass), ['08S', '06LAC']);
  $(w, '[data-glass="06LAC"]').click(); await tick();
  check('U7b lacobel shows the colours from settings', [...w.document.querySelectorAll('[data-lac]')].length, 1);
  w.eval(`Object.assign(T,{sku:'08S',w:120,h:70,step:2,under:'legs',temp:true})`); await nav(w, 'table');
  check('U7c on legs: plain glass is disabled', $(w, '[data-temp="0"]').classList.contains('off'), true);
  check('U7d table price = miralaPrice', $(w, '#pTot').textContent,
    '₪' + Math.round(C.miralaPrice({ type: 'tbl', sku: '08S', shape: 'rect', w: 120, h: 70, temp: true, under: 'legs' }, prices, settings).total).toLocaleString('he-IL'));

  //  U8 — קופה: עיר מחוץ לאזורים חוסמת לפני התשלום
  w = await open(catalog(), null, JSON.stringify([{ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue' }]));
  await nav(w, 'checkout');
  check('U8a delivery price from settings', /₪150/.test($(w, '#ship').textContent), true);
  typeIn(w, 'cName', 'דנה כהן'); typeIn(w, 'cPhone', '0501234567'); typeIn(w, 'cCity', 'אילת'); typeIn(w, 'cAddr', 'הרצל 1');
  $(w, '#recheck').click(); await tick();
  let posted = null; w.fetch = async (u, o) => { if (String(u).includes('checkout')) posted = JSON.parse(o.body); return { ok: true, json: async () => ({ payUrl: '#x' }) }; };
  $(w, '#payBtn').click(); await tick();
  check('U8b city outside zones → message, nothing sent', [posted, /אין משלוח לעיר/.test($(w, '#coErr').textContent)], [null, true]);
  typeIn(w, 'cCity', 'רמת גן'); $(w, '#payBtn').click(); await tick();
  check('U8c checkout posts cart, ship, customer and seen total', posted && [posted.cart.length, posted.ship.city, posted.customer.phone, posted.seen_total],
    [1, 'רמת גן', '0501234567', Math.round(C.miralaPrice({ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue' }, prices, settings).total) + 150]);

  //  U9 — מסך מעקב: #status/<token>
  const TK = 'A'.repeat(24);
  w = await open(catalog(), 'https://luzglass.vercel.app/mirala/#status/' + TK);
  const view = { num: 'M-1501', name: 'דנה', total: 501, lead: 4, eta: '2026-12-14', ship: 'delivery', stageStep: 1, canCancel: true, cancelled: false,
    items: [{ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue' }] };
  let cancelled = null;
  w.fetch = async (u, o) => { u = String(u);
    if (u.includes('a=catalog')) return { ok: true, json: async () => catalog() };
    if (u.includes('a=status')) return { ok: true, status: 200, json: async () => view };
    if (u.includes('a=cancel')) { cancelled = JSON.parse(o.body); return { ok: true, status: 200, json: async () => Object.assign({}, view, { cancelled: true, canCancel: false }) }; }
    return { ok: false, json: async () => ({}) }; };
  w.confirm = () => true;
  await nav(w, 'home'); await nav(w, 'status/' + TK); await tick(60);
  check('U9a status: name, order number, step 2 of 5 is "now"', [/דנה/.test($(w, '#stHead').textContent), /M-1501/.test($(w, '#stHead').textContent),
    [...w.document.querySelectorAll('#stTl .st')].map(x => x.className.replace('st', '').trim())], [true, true, ['done', 'now', '', '', '']]);
  check('U9b cancel shown while allowed; items listed', [$(w, '#stCancel').hidden, w.document.querySelectorAll('#stItems .citem').length], [false, 1]);
  $(w, '#cancelBtn').click(); await tick(60);
  check('U9c cancel sends the token, screen shows cancelled', [cancelled && cancelled.t, /בוטלה/.test($(w, '#stHead').textContent), $(w, '#stCancel').hidden], [TK, true, true]);
  w.fetch = async u => ({ ok: false, status: 404, json: async () => ({ error: 'ההזמנה לא נמצאה' }) });
  await nav(w, 'home'); await nav(w, 'status/' + 'B'.repeat(24)); await tick(60);
  check('U9d unknown link → friendly message', /לא נמצאה/.test($(w, '#stHead').textContent), true);

  //  U10 — האתר סגור: קישור המעקב עדיין עובד; הסל מתרוקן אחרי שההזמנה נטענה
  w = await open(Object.assign(catalog(), { on: false }), 'https://luzglass.vercel.app/mirala/#status/' + TK);
  w.fetch = async u => (String(u).includes('a=status') ? { ok: true, status: 200, json: async () => view } : { ok: true, json: async () => ({ on: false }) });
  w.localStorage.setItem('miralaCart', JSON.stringify([{ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue' }]));
  await nav(w, 'home'); await nav(w, 'status/' + TK); await tick(60);
  check('U10 site closed: tracking still shows the order, cart emptied', [$(w, '#s-status').classList.contains('on'), /M-1501/.test($(w, '#stHead').textContent), JSON.parse(w.localStorage.getItem('miralaCart') || '[]').length], [true, true, 0]);
  //  U11–U13 — הצורות של זגאגי (בן, 9/12)
  w = await open(catalog());
  check('U11a home shows 6 featured shapes, gallery all 40', [w.document.querySelectorAll('#homeShapes .card').length, w.document.querySelectorAll('#mirGrid .card').length], [6, 40]);
  const zsvg = $(w, '#mirGrid [data-shape="z01"] svg'), ratio = (zsvg.getAttribute('width') - 12) / (zsvg.getAttribute('height') - 12);
  check('U11b ZGAGI thumbnail keeps the model proportions (154×70)', Math.abs(ratio - 154 / 70) < 0.1, true);
  $(w, '#mirGrid [data-shape="z01"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await nav(w, 'cfg');
  check('U12 picking a ZGAGI shape fills its model size, which can be changed', [$(w, '#in-w').value, $(w, '#in-h').value, /154 × 70/.test($(w, '#stepBody').textContent)], ['154', '70', true]);
  check('U13 ZGAGI shape can be flipped', !!$(w, '[data-flip]'), true);
  w.eval(`Object.assign(S,{shape:'rect',w:60,h:90,step:1})`); await nav(w, 'home'); await nav(w, 'cfg');
  check('U13b rectangle has no flip', !!$(w, '[data-flip]'), false);
  //  U14–U16 — הדמיה חיה כמו בזגאגי (בן, 9/12): בתוך המגדיר, מתעדכנת לבד בכל שינוי, בלי כפתור
  w = await open(catalog());
  const calls = []; w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
  w.MiralaView = { render: async (it, o) => { calls.push([it.shape, it.w, it.h, it.flip, o.view]); return new w.Blob(['x']); } };
  w.eval(`Object.assign(S,{shape:'oval',w:0,h:0,step:1})`); await nav(w, 'cfg'); await tick(450);
  check('U14a no size → simple drawing, no 3D yet, no extra button', [calls.length, $(w, '#draw').classList.contains('real'), !!$(w, '#v3dBtn')], [0, false, false]);
  typeIn(w, 'in-w', '60'); typeIn(w, 'in-h', '9'); typeIn(w, 'in-h', '90'); await tick(450);
  check('U14b size typed → one 3D picture of this mirror from the side, shown in place', [calls.length, calls[0], $(w, '#draw').classList.contains('real'), $(w, '#v3lImg').getAttribute('src'), $(w, '#v3lImg').hidden], [1, ['oval', 60, 90, false, 'angle'], true, 'blob:x', false]);
  $(w, '[data-v3d="front"]').click(); await tick(450);
  check('U15a "מלפנים" redraws from the front', calls[1] && calls[1][4], 'front');
  typeIn(w, 'in-w', '70'); await tick(450);
  check('U15b changing the size redraws by itself', calls[2] && calls[2].slice(1, 3), [70, 90]);
  const n = calls.length; await nav(w, 'home'); await nav(w, 'cfg'); await tick(450);
  check('U15c nothing changed → no new drawing', calls.length, n);
  $(w, '#v3lImg').click(); await tick();
  check('U15d tap the picture → big view of the same picture', [$(w, '#v3d').hidden, $(w, '#v3dImg').getAttribute('src')], [false, 'blob:x']);
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await tick();
  check('U15e Escape closes the big view', $(w, '#v3d').hidden, true);
  let tries = 0; w.MiralaView = { render: async () => { tries++; throw new Error('webgl'); } };
  typeIn(w, 'in-w', '80'); await tick(450);
  check('U16a no 3D on the device → back to the simple drawing + short note', [$(w, '#draw').classList.contains('real'), /לא נתמכת/.test($(w, '#v3lNote').textContent), $(w, '#v3lNote').hidden], [false, true, false]);
  typeIn(w, 'in-w', '90'); await tick(450);
  check('U16b it does not keep trying on that device', tries, 1);
  //  U17–U22 — תיקוני סקירה ומועצה (9/12)
  w = await open(catalog(), null, JSON.stringify([{ type: 'mir', shape: 'arch', w: 60, h: 90, thick: 5, hang: 'glue' }, { type: 'mir', shape: 'z05', w: 90, h: 76, thick: 5, hang: 'glue', flip: true }]));
  await nav(w, 'cart'); const ct = $(w, '#s-cart').textContent;
  check('U17 removed shape in an old cart is called "דגם שהוסר", not a rectangle', [/דגם שהוסר/.test(ct), /מראה מלבן/.test(ct)], [true, false]);
  check('U18 flipped shape says so in the cart', /הפוכה/.test(ct), true);
  w.eval(`Object.assign(S,{shape:'z01',w:154,h:70,step:0})`); await nav(w, 'cfg');
  const opts = w.document.querySelectorAll('#stepBody [data-pick]');
  check('U19 first step: a short list + link to all shapes, model size as caption', [opts.length <= 10, !!$(w, '#stepBody a[href="#mirrors"]'), /דגם 154×70/.test($(w, '#stepBody').textContent), !!$(w, '#stepBody [data-pick="z01"]')], [true, true, true, true]);
  w.eval(`Object.assign(S,{step:1})`); await nav(w, 'home'); await nav(w, 'cfg');
  check('U20a model ratio kept → no stretch note', !!$(w, '#stretchNote:not([hidden])'), false);
  typeIn(w, 'in-w', '100'); typeIn(w, 'in-h', '100');
  check('U20b far from the model ratio → stretch note', !!$(w, '#stretchNote:not([hidden])'), true);
  check('U21 shaped mirror price says it is by the surrounding rectangle', /המלבן/.test($(w, '#stepBody').textContent), true);
  w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.MiralaView = { render: async () => new w.Blob(['x']) };
  await tick(450); $(w, '#v3lImg').click(); await tick(); await nav(w, 'home');
  check('U22 leaving the screen (back button) closes the room view', [$(w, '#v3d').hidden, w.document.body.style.overflow], [true, '']);
  //  U23–U33 — תליה מפורטת, לד, הצעת מחיר, משלוח כבוי, קישור מעקב (בן, 9/12)
  { const led = Object.assign({}, settings, { ledOn: true });
    w = await open(catalog({ settings: led })); const seen = []; w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
    w.MiralaView = { render: async it => { seen.push([it.hang, it.led, it.ledColor]); return new w.Blob(['x']); } };
    w.eval(`Object.assign(S,{shape:'oval',w:60,h:90,step:2})`); await nav(w, 'cfg');
    const g = $(w, '[data-hang="glue"]').textContent, f = $(w, '[data-hang="float"]').textContent;
    check('U23 mounting cards spell it out: glue not included, glued cannot come off; floating = battens, what is in the box, plasterboard',
      [/דבק/.test(g) && /לא כלול/.test(g), /בלי להישבר/.test(g), /קרשים/.test(f), /בקופסה/.test(f), /גבס/.test(f)], [true, true, true, true, true]);
    $(w, '[data-led]').click(); await tick();
    check('U25a LED on a glued mirror → moves to floating and says so', [w.eval('S.hang'), w.eval('S.led'), /צפה/.test($(w, '#toast').textContent)], ['float', true, true]);
    check('U25b three light colours, warm first', [...w.document.querySelectorAll('[data-lc]')].map(b => b.dataset.lc), ['warm', 'neutral', 'cool']);
    $(w, '[data-lc="cool"]').click(); await tick(450);
    check('U25c chosen colour reaches the room view', seen[seen.length - 1], ['float', true, 'cool']);
    $(w, '[data-pw="no"]').click(); await tick();
    check('U27 no power point yet → electrician note', /חשמלאי/.test($(w, '#stepBody').textContent), true);
    $(w, '[data-hang="glue"]').click(); await tick();
    check('U26 back to glued → LED removed and says so', [w.eval('S.led'), /לד/.test($(w, '#toast').textContent)], [false, true]);
    w.eval(`Object.assign(S,{w:150,h:200,thick:6,hang:'glue',led:false})`); await nav(w, 'home'); await nav(w, 'cfg');
    check('U24 too heavy to float → card greyed with the weight, LED says why it cannot', [$(w, '[data-hang="float"]').classList.contains('off'), /ק"ג/.test($(w, '[data-hang="float"]').textContent), /כבדה/.test($(w, '[data-led]').textContent)], [true, true, true]);
    $(w, '[data-hang="float"]').click(); await tick();
    check('U24b tapping the greyed card changes nothing', w.eval('S.hang'), 'glue');
    //  הצעת מחיר
    w.eval(`Object.assign(S,{w:60,h:90,thick:5,hang:'float',led:true,ledColor:'neutral',install:true,step:3})`); await nav(w, 'home'); await nav(w, 'cfg');
    const q = $(w, '#stepBody').textContent, it = { type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'float', led: true, ledColor: 'neutral', install: true, flip: false }, pr = C.miralaPrice(it, prices, led);
    check('U28 quote: number, a line per part, VAT inside, lead days, ±2 mm, checked before cutting',
      [new RegExp(C.miralaQuoteId([it])).test(q), /0\.54 מ"ר/.test(q), /תליה צפה/.test(q), /לד טבעי 4000K/.test(q), /הרכבה/.test(q), /כולל מע"מ/.test(q), new RegExp('מע"מ 18%.{0,20}₪' + C.miralaVat(Math.round(pr.total)).toLocaleString('he-IL')).test(q), /±2 מ"מ/.test(q), /לפני שחותכים/.test(q), /ימי עסקים/.test(q)],
      [true, true, true, true, true, true, true, true, true, true]);
    let opened = ''; w.open = u => { opened = u; };
    $(w, '[data-quote-wa]').click(); await tick();
    check('U29 "send me the quote on WhatsApp": wa.me with the quote number and a link back to this mirror', [/^https:\/\/wa\.me\/\?text=/.test(opened), decodeURIComponent(opened).includes(C.miralaQuoteId([it])), /#cfg\/q=/.test(decodeURIComponent(opened))], [true, true, true]);
    const back = decodeURIComponent(opened).match(/https?:\/\/\S+#cfg\/q=\S+/)[0];
    w = await open(catalog({ settings: led }), back); await tick(60);
    check('U30 the link opens the same mirror at the quote', [w.eval('S.shape'), w.eval('S.w'), w.eval('S.h'), w.eval('S.hang'), w.eval('S.led'), w.eval('S.ledColor'), w.eval('S.install'), w.eval('S.step')], ['oval', 60, 90, 'float', true, 'neutral', true, 3]); }
  { const off = Object.assign({}, settings, { pickupAddr: 'האומן 5, בני ברק · א–ה 8:00–16:00', ship: { delivery: false, pickup: true, zones: settings.ship.zones } });
    w = await open(catalog({ settings: off }), null, JSON.stringify([{ type: 'mir', shape: 'rect', w: 160, h: 100, thick: 5, hang: 'glue', price: 1 }]));
    check('U31a delivery off: home says pickup from the factory', /איסוף עצמי/.test($(w, '#s-home').textContent) && !/משלוח לכל המרכז/.test($(w, '#s-home').textContent), true);
    w.eval(`Object.assign(S,{shape:'oval',w:60,h:90,step:2})`); await nav(w, 'cfg');
    check('U31b delivery off: no install card, WhatsApp line instead', [!!$(w, '[data-inst]'), /הרכבה/.test($(w, '#stepBody').textContent)], [false, true]);
    await nav(w, 'checkout');
    check('U31c delivery off: only pickup, already chosen, address shown, no address form', [!!$(w, '[data-ship="delivery"]'), $(w, '[data-ship="pickup"]').classList.contains('on'), /האומן 5/.test($(w, '#ship').textContent), $(w, '#addrF').style.display], [false, true, true, 'none']);
    check('U32 big mirror + pickup → vehicle warning', /רכב/.test($(w, '#ship').textContent), true); }
  { const TK2 = 'C'.repeat(24), view = { num: 'M-1502', name: 'דנה', stageStep: 1, items: [], total: 100, ship: 'pickup', canCancel: true };
    w = await open(null, 'https://luzglass.vercel.app/mirala/#status/' + TK2, null, async u => ({ ok: true, status: 200, json: async () => (String(u).includes('a=status') ? view : { on: false }) }));
    await tick(80);
    check('U33 site closed + tracking link opened straight from WhatsApp → the order, not "בקרוב"', [$(w, '#s-status').classList.contains('on'), /M-1502/.test($(w, '#stHead').textContent)], [true, true]); }
  //  U34–U37 — תיקוני סקירה (9/12)
  { const off = Object.assign({}, settings, { ship: { delivery: false, pickup: true, zones: settings.ship.zones } });
    w = await open(catalog({ settings: off }), 'https://luzglass.vercel.app/mirala/?preview=sod#cfg/q=oval_60_90_5_g_0_1_0', JSON.stringify([{ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue', install: true, price: 1 }])); await tick(60);
    check('U34a quote link with install while delivery is off → install dropped, not in the quote', [w.eval('S.install'), /הרכבה ₪/.test($(w, '#stepBody').textContent.replace(/\s+/g, ' '))], [false, false]);
    await nav(w, 'cart');
    check('U34b old cart item with install while delivery is off → marked, cannot continue', [/משלוח/.test($(w, '#cartBody .fe').textContent), !!$(w, '#cartBody a[href="#checkout"]')], [true, false]); }
  { const led = Object.assign({}, settings, { ledOn: true });
    w = await open(catalog({ settings: led }), 'https://luzglass.vercel.app/mirala/?preview=sod123&x=1#cfg'); w.URL.createObjectURL = () => 'blob:x';
    w.eval(`Object.assign(S,{shape:'oval',w:60,h:90,step:3})`); await nav(w, 'home'); await nav(w, 'cfg');
    let opened = ''; w.open = u => { opened = decodeURIComponent(u); }; $(w, '[data-quote-wa]').click(); await tick();
    check('U35 shared quote link never carries the preview key', [/preview/.test(opened), /x=1/.test(opened)], [false, true]);
    w = await open(catalog({ settings }), 'https://luzglass.vercel.app/mirala/#cfg/q=rect_150_200_6_f_n_0_0'); await tick(60);
    check('U36 quote link re-checked: LED off now and too heavy to float → glued, no LED', [w.eval('S.hang'), w.eval('S.led')], ['glue', false]);
    w = await open(catalog({ settings: led }), 'https://luzglass.vercel.app/mirala/#cfg/q=z05_90.5_76_5_f_w_0_1'); await tick(60);
    const q = $(w, '#quote'), amts = [...q.querySelectorAll('.ln b')].map(b => b.textContent).filter(t => /^₪/.test(t.trim())).slice(0, -1).map(t => +t.replace(/\D/g, '')), tot = +q.querySelector('.tot span:last-child').textContent.replace(/\D/g, '');
    check('U37 quote lines add up exactly to the total', amts.reduce((a, b) => a + b, 0), tot); }
  //  U38 — בן הקליד 700×1500 (מ"מ) וקיבל ₪68,250 (9/12): אין מחיר למידה מחוץ לטווח, והצעה לתקן לס"מ
  { w = await open(catalog()); w.eval(`Object.assign(S,{shape:'oval',w:0,h:0,step:1})`); await nav(w, 'cfg');
    typeIn(w, 'in-w', '700'); typeIn(w, 'in-h', '1500');
    check('U38a size out of range → no price in the bar, says why', [$(w, '#pTot').textContent, /מידה/.test($(w, '#pSub').textContent)], ['—', true]);
    check('U38b looks like millimetres → offer 70 × 150 ס"מ', [!!$(w, '[data-mm]'), /70 × 150/.test(($(w, '[data-mm]') || {}).textContent || '')], [true, true]);
    $(w, '[data-mm]').click(); await tick();
    check('U38c one tap fixes it to centimetres, price back', [w.eval('S.w'), w.eval('S.h'), $(w, '#in-w').value, $(w, '#pTot').textContent !== '—', !!$(w, '[data-mm]')], [70, 150, '70', true, false]);
    typeIn(w, 'in-w', '5000');
    check('U38d not a millimetre size (÷10 still too big) → no offer', !!$(w, '[data-mm]'), false); }
  //  U39–U42 — מעבר על כל המסכים (בן 9/12: "שלא חסר כלום בתצוגה")
  { w = await open(catalog()); w.eval(`Object.assign(S,{shape:'oval',w:0,h:0,step:3})`); await nav(w, 'home'); await nav(w, 'cfg');
    check('U39 quote never shows 0×0 — no size sends back to the size step', [w.eval('S.step'), /0×0/.test($(w, '#stepBody').textContent)], [1, false]);
    w = await open(catalog(), undefined, '[]'); await nav(w, 'checkout');
    check('U40 empty cart → checkout goes back to the cart', w.location.hash, '#cart');
    const off = Object.assign({}, settings, { ship: { delivery: false, pickup: true, zones: settings.ship.zones } });
    w = await open(catalog({ settings: off }), undefined, JSON.stringify([{ type: 'mir', shape: 'oval', w: 60, h: 90, thick: 5, hang: 'glue', price: 1 }])); await nav(w, 'checkout');
    check('U41 pickup → summary line says pickup, not "משלוח"', /איסוף עצמי/.test($(w, '#coSum').textContent) && !/משלוח/.test($(w, '#coSum').textContent), true);
    await nav(w, 'home');
    check('U42 no delivery → home text does not promise "מביאים"', [/מביאים/.test($(w, '#s-home .hero p').textContent), /אוספים מהמפעל/.test($(w, '#s-home .hero p').textContent)], [false, true]); }
  console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
