'use strict';
//  קובץ לשרטט קל (בן, 6/12): תמונה גדולה מוקטנת ונשמרת כ-JPEG; קובץ שבור לא מפיל
const { createCanvas } = require('@napi-rs/canvas');
const { lgSlimImage } = require('../api/_drafter-batch');
let fails = 0;
const check = (name, got, want) => { const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok ? '' : '\n        expected ' + want + ', got ' + got)); };
(async () => {
  //  תמונה "רועשת" 3000×4000 כמו צילום טלפון
  const W = 3000, H = 4000, c = createCanvas(W, H), g = c.getContext('2d');
  const d = g.createImageData(W, H);
  for (let i = 0; i < d.data.length; i += 4) { const v = 200 + (Math.random() * 55 | 0); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  g.fillStyle = '#c00'; g.fillRect(100, 100, 800, 200);
  const big = { mime: 'image/png', buf: c.toBuffer('image/png'), crop: { x: 1 } };
  const r = await lgSlimImage(big);
  const { loadImage } = require('@napi-rs/canvas');
  const im = await loadImage(r.buf);
  check('big photo → JPEG', r.mime, 'image/jpeg');
  check('long side 1800', Math.max(im.width, im.height), 1800);
  check('aspect kept', Math.round(im.width / im.height * 100), 75);
  check('much smaller', r.buf.length < big.buf.length / 3, true);
  check('other fields kept', !!(r.crop && r.crop.x === 1), true);
  //  קטנה ופשוטה — לא מנפחים
  const s = createCanvas(200, 100); s.getContext('2d').fillStyle = '#fff'; s.getContext('2d').fillRect(0, 0, 200, 100);
  const sj = { mime: 'image/jpeg', buf: s.toBuffer('image/jpeg', 30) };
  check('small already-light image untouched', await lgSlimImage(sj), sj);
  //  שבור → כמו שהוא, בלי ליפול
  const bad = { mime: 'image/jpeg', buf: Buffer.from([0xff, 0xd8, 0xff]) };
  check('broken image returned as-is', await lgSlimImage(bad), bad);
  const txt = { lines: ['a'] };
  check('text "sketch" untouched', await lgSlimImage(txt), txt);
  check('null untouched', await lgSlimImage(null), null);
  console.log(fails ? '\n' + fails + ' check(s) failed.' : '\nAll drafter-slim checks passed.');
  process.exit(fails ? 1 : 0);
})();
