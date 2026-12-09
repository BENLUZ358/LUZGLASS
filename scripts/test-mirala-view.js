#!/usr/bin/env node
//  Mirala — הדמיית המראה בחדר (בן, 9/12): הנתונים שנשלחים להדמיה של זגאגי עוברים את הבדיקה שלה
const C = require('../mirala-core.js');
const { pathToFileURL } = require('url');
let fail = 0;
const check = (name, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp);
  if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : `\n     expected ${JSON.stringify(exp)}, got ${JSON.stringify(got)}`)); };
const mir = o => Object.assign({ type: 'mir', shape: 'rect', w: 60, h: 90, thick: 5, hang: 'glue', led: false }, o);
(async () => {
  const { validatePayload } = await import(pathToFileURL(require('path').join(__dirname, '../mirala/zg/render/validate.js')).href);
  const ok = p => { try { validatePayload(p); return true; } catch (e) { return e.message; } };
  const r = C.miralaViewPayload(mir({ led: true }));
  check('V1 rectangle: mm, silver mirror, warm LED, hung above a vanity', [r.product, r.mirror.shape, r.mirror.widthMm, r.mirror.heightMm, r.mirror.type, r.mirror.led, r.mirror.ledColor, r.mirror.mountHeightMm > 900], ['mirror', 'rect', 600, 900, 'מראה', true, 'warm', true]);
  check('V2 round = diameter both ways', [C.miralaViewPayload(mir({ shape: 'round', w: 70, h: 0 })).mirror.widthMm, C.miralaViewPayload(mir({ shape: 'round', w: 70, h: 0 })).mirror.heightMm], [700, 700]);
  check('V3 tall mirror stands near the floor', C.miralaViewPayload(mir({ w: 60, h: 180 })).mirror.mountHeightMm < 200, true);
  const z = C.miralaViewPayload(mir({ shape: 'z05', w: 90, h: 76 })), zf = C.miralaViewPayload(mir({ shape: 'z05', w: 90, h: 76, flip: true }));
  check('V4 ZGAGI shape goes as its contour, flipped when asked', [z.mirror.shape, z.mirror.template.name, zf.mirror.template.points[0].x === z.mirror.template.baseWidthMm - z.mirror.template.points[0].x], ['contour', 'צורתית 5', true]);
  const bad = [];
  for (const s of C.MIRALA_SHAPES) for (const flip of [false, true]) for (const [w, h] of [[60, 90], [200, 100], [40, 220]]) {
    const res = ok(C.miralaViewPayload(mir({ shape: s.id, w, h: s.one ? w : h, flip, led: flip })));
    if (res !== true) bad.push(s.id + (flip ? ' flip ' : ' ') + w + '×' + h + ': ' + res);
  }
  check('V5 every shape, flipped or not, small/wide/tall, passes the visualisation check', bad.slice(0, 3), []);
  check('V6 unknown shape → null', C.miralaViewPayload(mir({ shape: 'arch' })), null);
  console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
