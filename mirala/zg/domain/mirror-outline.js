// A display outline, in mm, with a bottom-left origin. The closing edge is implicit.
// No engine, price, DOM, storage or CAD dependency belongs in this module.
// Analytic curves use |p''| * dt² / 8 <= 0.1 mm; at most 2048 points.
const MAX_POINTS = 2048;
const CURVE_ERROR_MM = 0.1;
const TAU = 2 * Math.PI;
const TEMPLATE_KEYS = ['v', 'id', 'name', 'baseWidthMm', 'baseHeightMm', 'resizeMode', 'points'];
const fail = message => { throw new Error(message); };

function dimension(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1 || value > 10000) {
    fail('מידות המראה חייבות להיות מספרים סופיים בין 1 ל־10000 מ״מ');
  }
  return value;
}

function record(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail('מבנה דגם המראה אינו תקין');
  const actual = Reflect.ownKeys(value);
  if (actual.length !== keys.length || actual.some(k => !keys.includes(k))) fail('בדגם המראה יש שדות חסרים או שדות שאינם מותרים');
  const result = {};
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !('value' in descriptor)) fail('בדגם המראה מותר לשמור נתונים בלבד');
    result[key] = descriptor.value;
  }
  return result;
}

function label(value, id = false) {
  if (typeof value !== 'string' || !value.trim() || value.length > 80
      || /[<>\u0000-\u001f\u007f-\u009f]|(?:[a-z][a-z\d+.-]*:|\/\/|www\.)/i.test(value)
      || (id && !/^[\p{L}\p{N}_-]+$/u.test(value))) fail('שם ומזהה הדגם חייבים להיות טקסט קצר ללא קוד או כתובת');
  return value.trim();
}

function orientation(a, b, c) {
  const left = (b.x - a.x) * (c.y - a.y), right = (b.y - a.y) * (c.x - a.x);
  const cross = left - right;
  return Math.abs(cross) <= Number.EPSILON * 32 * (Math.abs(left) + Math.abs(right) + 1) ? 0 : Math.sign(cross);
}

function onSegment(a, b, p) {
  return p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x)
    && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
}

function intersects(a, b, c, d) {
  if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x)
      || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) return false;
  const abC = orientation(a, b, c), abD = orientation(a, b, d);
  const cdA = orientation(c, d, a), cdB = orientation(c, d, b);
  return (abC * abD < 0 && cdA * cdB < 0)
    || (abC === 0 && onSegment(a, b, c)) || (abD === 0 && onSegment(a, b, d))
    || (cdA === 0 && onSegment(c, d, a)) || (cdB === 0 && onSegment(c, d, b));
}

function simplePolygon(points) {
  let twiceArea = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length], c = points[(i + 2) % points.length];
    if (a.x === b.x && a.y === b.y) fail('בקו המתאר יש צלע באורך אפס או נקודת סיום כפולה');
    if (orientation(a, b, c) === 0 && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0) {
      fail('קו המתאר חוזר על אותה צלע');
    }
    twiceArea += (a.x - points[0].x) * (b.y - points[0].y) - (a.y - points[0].y) * (b.x - points[0].x);
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      if (intersects(a, b, points[j], points[(j + 1) % points.length])) fail('קו המתאר חותך או נוגע בעצמו');
    }
  }
  if (Math.abs(twiceArea) <= 1e-12) fail('קו המתאר חייב לסגור צורה בעלת שטח');
}

/** Validate the entire closed contract; return a detached, JSON-safe copy. */
export function validateMirrorTemplate(value) {
  const input = record(value, TEMPLATE_KEYS);
  if (input.v !== 1) fail('גרסת דגם המראה אינה נתמכת');
  const id = label(input.id, true), name = label(input.name);
  const width = dimension(input.baseWidthMm), height = dimension(input.baseHeightMm);
  if (!['proportional', 'stretch'].includes(input.resizeMode)) fail('אופן שינוי מידות הדגם אינו תקין');
  if (!Array.isArray(input.points) || input.points.length < 3 || input.points.length > MAX_POINTS) fail('בדגם נדרשות 3 עד 2048 נקודות');
  if (Reflect.ownKeys(input.points).length !== input.points.length + 1) fail('מערך נקודות הדגם אינו תקין');
  const points = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < input.points.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(input.points, String(i));
    if (!descriptor || !('value' in descriptor)) fail('נקודות הדגם חייבות להיות נתונים מספריים');
    const { x, y } = record(descriptor.value, ['x', 'y']);
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)
        || x < 0 || x > width || y < 0 || y > height) fail('נקודות הדגם חייבות להיות סופיות ובתוך מידות הבסיס');
    points.push({ x: x === 0 ? 0 : x, y: y === 0 ? 0 : y });
    minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  if (minX !== 0 || minY !== 0 || maxX !== width || maxY !== height) fail('גבולות קו המתאר חייבים להתאים בדיוק למידות הבסיס ומקורו באפס');
  simplePolygon(points);
  return { v: 1, id, name, baseWidthMm: width, baseHeightMm: height, resizeMode: input.resizeMode, points };
}

function trig(angle) {
  const quarter = Math.round(angle / (Math.PI / 2));
  if (Math.abs(angle - quarter * Math.PI / 2) < 1e-12) {
    return [[1, 0], [0, 1], [-1, 0], [0, -1]][((quarter % 4) + 4) % 4];
  }
  return [Math.cos(angle), Math.sin(angle)];
}

function arc(points, cx, cy, rx, ry, from, to) {
  const steps = Math.max(1, Math.ceil((to - from) / Math.min(Math.PI / 6, Math.sqrt(8 * CURVE_ERROR_MM / Math.max(rx, ry)))));
  if (points.length + steps > MAX_POINTS) fail('קו המתאר מורכב מדי');
  for (let i = 0; i <= steps; i++) {
    const [cos, sin] = trig(from + (to - from) * i / steps);
    const p = { x: cx + rx * cos, y: cy + ry * sin }, previous = points.at(-1);
    if (!previous || previous.x !== p.x || previous.y !== p.y) points.push(p);
  }
}

/**
 * The only outline consumed by the mirror face, reflector and halo.
 * Proportional templates use width as the scale anchor. Whole-mm input may
 * round the predicted height by <= 0.51 mm; fractional input must keep ratio.
 * Accepted rounding still fills the requested bounding box exactly.
 */
export function mirrorOutline({ shape, widthMm, heightMm, cornerRadiusMm = 0, template } = {}) {
  const width = dimension(widthMm), height = dimension(heightMm);
  if (shape === 'contour') {
    const model = validateMirrorTemplate(template);
    if (model.resizeMode === 'proportional') {
      const expectedHeight = width / model.baseWidthMm * model.baseHeightMm;
      const tolerance = Number.isInteger(width) && Number.isInteger(height) ? 0.51 : 1e-9;
      if (Math.abs(height - expectedHeight) > tolerance + Number.EPSILON * 32 * Math.max(height, expectedHeight)) {
        fail('יש לשמור על יחס רוחב וגובה של הדגם; מותר רק עיגול גובה עד 0.51 מ״מ במידות שלמות');
      }
    }
    return model.points.map(p => ({
      x: p.x === model.baseWidthMm ? width : p.x / model.baseWidthMm * width,
      y: p.y === model.baseHeightMm ? height : p.y / model.baseHeightMm * height
    }));
  }
  if (!['rect', 'round', 'oval'].includes(shape)) fail('צורת המראה אינה מוכרת');
  if (shape === 'round' && width !== height) fail('במראה עגולה הרוחב והגובה חייבים להיות שווים');
  const points = [];
  if (shape === 'rect') {
    if (typeof cornerRadiusMm !== 'number' || !Number.isFinite(cornerRadiusMm)
        || cornerRadiusMm < 0 || cornerRadiusMm > Math.min(width, height) / 2) fail('רדיוס הפינה חייב להיות בין אפס למחצית המידה הקטנה');
    if (cornerRadiusMm === 0) return [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }];
    const r = cornerRadiusMm;
    arc(points, width - r, r, r, r, -Math.PI / 2, 0);
    arc(points, width - r, height - r, r, r, 0, Math.PI / 2);
    arc(points, r, height - r, r, r, Math.PI / 2, Math.PI);
    arc(points, r, r, r, r, Math.PI, 3 * Math.PI / 2);
  } else {
    // Quarter splits include exact extrema regardless of the sample count.
    for (let q = 0; q < 4; q++) arc(points, width / 2, height / 2, width / 2, height / 2, q * TAU / 4, (q + 1) * TAU / 4);
  }
  const first = points[0], last = points.at(-1);
  if (last.x === first.x && last.y === first.y) points.pop();
  return points;
}
