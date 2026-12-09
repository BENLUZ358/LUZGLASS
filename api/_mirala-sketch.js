'use strict';
//  Mirala — סקיצה להזמנה מהאתר (בן, 8/12): ציור PNG של כל פריט — הצורה בקו, מידות בס"מ,
//  ומתחתיה שורות: מוצר, עובי, תליה, הפוכה, הרכבה. נשמרת ב-sketches/<id> כמו כל סקיצה,
//  ולכן היא מופיעה בתור הסקיצות, בשרטט ובחשבונית בלי שינוי.
const path = require('path');
const { miralaPath, MIRALA_SHAPES, miralaWeight, miralaBattens } = require('../mirala-core.js');
const ZS = require('../mirala-shapes.js').MIRALA_ZSHAPES;

let _font = false;
function _canvas() {
  const cv = require('@napi-rs/canvas');
  if (!_font) { try { cv.GlobalFonts.registerFromPath(path.join(__dirname, '_heebo.ttf'), 'Heebo'); } catch (e) {} _font = true; }
  return cv;
}

//  rows: [{ title, lines:[…], shape, w, h, flip }] — w/h בס"מ
async function lgMiralaSketch(head, rows) {
  const { createCanvas, Path2D } = _canvas();
  //  גובה כל שורה לפי מספר השורות שלה (לד + קרשים + צורה — לא נחתך למטה)
  const W = 1000, TOP = 130, cell = r => Math.max(560, 150 + r.lines.length * 42), Y = rows.map((_, i) => TOP + rows.slice(0, i).reduce((t, r) => t + cell(r), 0)), H = TOP + rows.reduce((t, r) => t + cell(r), 0) + 30;
  const c = createCanvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = '#111';
  g.font = 'bold 44px Heebo'; g.fillText(head.title, W - 40, 62);
  g.font = '28px Heebo'; g.fillStyle = '#444'; g.fillText(head.sub, W - 40, 104);
  rows.forEach((r, i) => {
    const y0 = Y[i];
    g.strokeStyle = '#ddd'; g.lineWidth = 2; g.beginPath(); g.moveTo(30, y0); g.lineTo(W - 30, y0); g.stroke();
    //  הצורה — בקנה מידה בתוך 380×340, בצד שמאל
    const bw = 380, bh = 330, w = Number(r.w) || 1, h = Number(r.h) || 1, sc = Math.min(bw / w, bh / h);
    const sw = w * sc, sh = h * sc, ox = 60 + (bw - sw) / 2, oy = y0 + 70 + (bh - sh) / 2;
    g.save(); g.translate(ox, oy);
    if (r.flip) { g.translate(sw, 0); g.scale(-1, 1); }
    const p = new Path2D(r.corners ? `M10 0 H${sw - 10} Q${sw} 0 ${sw} 10 V${sh - 10} Q${sw} ${sh} ${sw - 10} ${sh} H10 Q0 ${sh} 0 ${sh - 10} V10 Q0 0 10 0 Z` : miralaPath(r.shape, sw, sh));
    g.fillStyle = '#eef3f5'; g.fill(p); g.strokeStyle = '#111'; g.lineWidth = 3; g.stroke(p); g.restore();
    //  מידות
    g.fillStyle = '#111'; g.font = 'bold 30px Heebo'; g.textAlign = 'center'; g.direction = 'ltr';
    g.fillText(r.round ? 'Ø ' + w * 10 : String(w * 10), ox + sw / 2, oy + sh + 42);
    if (!r.round) { g.save(); g.translate(ox - 22, oy + sh / 2); g.rotate(-Math.PI / 2); g.fillText(String(h * 10), 0, 0); g.restore(); }
    //  שורות
    g.direction = 'rtl'; g.textAlign = 'right';
    g.font = 'bold 34px Heebo'; g.fillText((i + 1) + '. ' + r.title, W - 40, y0 + 70);
    g.font = '28px Heebo'; g.fillStyle = '#333';
    r.lines.forEach((t, k) => g.fillText(t, W - 40, y0 + 120 + k * 42));
  });
  return 'data:image/png;base64,' + c.toBuffer('image/png').toString('base64');
}

//  קרשים מוצעים למראה צפה (מועצה, 9/12) — מסומן "מוצע", המפעל מחליט לפי הנוהל שלו
function battens(it) {
  const b = miralaBattens(it); if (!b.length) return [];
  const same = b.every(x => x.len === b[0].len), at = b.map(x => x.at + '%').join(', ').replace(/, ([^,]*)$/, ' ו-$1');
  return ['קרשים — מוצע, לפי הנוהל במפעל', `מספר קרשים: ${b.length} · אורך ${same ? b[0].len : b.map(x => x.len).join(' / ')} ס"מ`, `ב-${at} מהגובה, מלמטה`, 'ועוד קרש אחד לקיר'];
}
const SH = Object.fromEntries(MIRALA_SHAPES.map(s => [s.id, s.nm]));
const TSH = { rect: 'מלבן', oval: 'אובלי', round: 'עגול' };
//  פריט מהסל (ס"מ) → שורת ציור
function lgMiralaSketchRow(it, names) {
  if (it.type === 'mir') {
    //  צורת זגאגי (בן, 9/12): הפוכה בכותרת, מבט מלפנים, קובץ הדגם, מידת המקור והמתיחה בכל כיוון (מועצה, 9/12)
    const z = ZS.find(q => q.id === it.shape), f = v => (Math.round(v * 100) / 100).toFixed(2);
    const zl = !z ? [] : [`דגם: ${SH[it.shape]} · צורתית ${z.n}`, `קובץ השרטוט: Mirors.dwg`, `מקור ${z.bw} × ${z.bh} מ"מ`, 'מבט מלפנים (הצד של המראה)',
      ...(Math.abs(it.w * 10 / z.bw - 1) > 0.01 || Math.abs(it.h * 10 / z.bh - 1) > 0.01
        ? [`מתיחה: רוחב ×${f(it.w * 10 / z.bw)}, גובה ×${f(it.h * 10 / z.bh)} — לא הגדלה אחידה`] : [])];
    return { title: 'מראה ' + (SH[it.shape] || it.shape) + (z && it.flip ? ' — הפוכה' : ''), shape: it.shape, w: it.w, h: it.h, flip: !!it.flip, round: it.shape === 'round',
      lines: [`מידה: ${it.shape === 'round' ? 'קוטר ' + it.w * 10 : it.w * 10 + ' × ' + it.h * 10} מ"מ`, `עובי: ${it.thick} מ"מ · ${names[it.sku] || it.sku}`,
        `תליה: ${it.hang === 'float' ? 'מראה צפה (קרשים)' : 'מודבקת לקיר'}`, `משקל: ~${miralaWeight(it.w, it.h, it.thick)} ק"ג`, ...battens(it),
        //  שורות קצרות — הטקסט לא עולה על הציור; קלווין במילים (4000K בתוך עברית מתהפך)
        ...(it.led ? [`לד: ${{ warm: 'חם · 3000', neutral: 'טבעי · 4000', cool: 'קר · 6000' }[it.ledColor] || 'חם · 3000'} קלווין`, 'מתג מגע על המראה',
          `נקודת חשמל: ${it.power === 'yes' ? 'יש' : it.power === 'no' ? 'עוד אין (הלקוח יכין)' : 'לא ידוע'}`] : []), ...(it.flip ? ['הצורה הפוכה'] : []), `הרכבה: ${it.install ? 'כן' : 'לא'}`, ...zl] };
  }
  return { title: 'זכוכית לשולחן — ' + (TSH[it.shape] || it.shape), shape: it.shape === 'round' ? 'round' : it.shape, w: it.w, h: it.h, round: it.shape === 'round', corners: !!it.corners,
    lines: [`מידה: ${it.shape === 'round' ? 'קוטר ' + it.w * 10 : it.w * 10 + ' × ' + it.h * 10} מ"מ`, `זכוכית: ${names[it.sku] || it.sku}${it.lac ? ' · צבע ' + it.lac : ''}`,
      `${it.temp ? 'מחוסמת' : 'לא מחוסמת'} · ליטוש היקפי${it.corners ? ' · פינות מעוגלות' : ''}`, `מתחת: ${it.under === 'legs' ? 'רגליים / מסגרת' : 'משטח מלא'}`] };
}

module.exports = { lgMiralaSketch, lgMiralaSketchRow };
