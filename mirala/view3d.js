//  Mirala — הדמיית המראה בחדר (בן, 9/12). נטענת בתוך המגדיר ברגע שיש מידה תקינה, ומתעדכנת בכל שינוי (כמו בזגאגי).
//  ההדמיה עצמה היא של זגאגי (mirala/zg — עותק, לא לערוך כאן); הנתונים מ-miralaViewPayload ב-mirala-core.js.
import { renderShower } from './zg/render/index.js';
import { mirrorFrame } from './zg/render/mirror-frame.js';

export async function render(item, { view = 'angle' } = {}) {
  const p = window.miralaViewPayload(item);
  if (!p) throw new Error('אין הדמיה לצורה הזו');
  return renderShower(p, { ...mirrorFrame(p.mirror), view });   //  מסגרת התמונה כמו בזגאגי
}
