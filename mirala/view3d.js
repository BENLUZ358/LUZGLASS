//  Mirala — הדמיית המראה בחדר (בן, 9/12). נטען רק בלחיצה על "איך זה ייראה בחדר".
//  ההדמיה עצמה היא של זגאגי (mirala/zg — עותק, לא לערוך כאן); הנתונים מ-miralaViewPayload ב-mirala-core.js.
import { renderShower } from './zg/render/index.js';

export async function render(item, { view = 'angle' } = {}) {
  const p = window.miralaViewPayload(item);
  if (!p) throw new Error('אין הדמיה לצורה הזו');
  const tall = p.mirror.heightMm / p.mirror.widthMm > 1.2;
  return renderShower(p, { width: tall ? 900 : 1200, height: tall ? 1200 : 900, view });
}
