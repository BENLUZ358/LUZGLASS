// מידה סופית בשיפוע (בן, 8/12): בכל מקום המידה הסופית, ורק במדבקת שבר המלבן הכללי
const assert = require('assert');
global.lgOptyCutSize = require('../opty-shape.js').lgOptyCutSize;
const { lgOptyJobRecord } = require('../opty-layout.js');
const { lgOptyOverallDims } = require('../opty-shape.js');
const R = require('../opty-report.js');
const geo = { w: 624, h: 2002, c: [[[0, 604, 0, 601, 2002]]] };          // שיפוע מימין: 604→601
const rows = [{ CODCOM: 'M1', POSPZ: 1, CLIENTE: 'בריליין', ORDINE: 'דני', DIMXPZ: 624, DIMYPZ: 2002, QTAPZ: 1, SAGOMA: '500', MOLATURA: 0, NOTE: 'חיסום' },
              { CODCOM: 'M1', POSPZ: 2, CLIENTE: 'בריליין', ORDINE: 'דני', DIMXPZ: 502, DIMYPZ: 1002, QTAPZ: 1, SAGOMA: '501', MOLATURA: 0, NOTE: 'חיסום' }];
const rec = lgOptyJobRecord('M1', '', '2026-12-08', rows, 1, { 500: geo, 501: { w: 502, h: 1002, c: [] } });
assert.deepStrictEqual([rec.pieces[1].w, rec.pieces[1].h, rec.pieces[1].ow, rec.pieces[1].oh], [604, 2002, 624, 2002]);
assert.strictEqual(rec.pieces[2].ow, undefined); assert.strictEqual(rec.pieces[2].w, 502);
const noGeo = lgOptyJobRecord('M1', '', '2026-12-08', rows, 1);
assert.strictEqual(noGeo.pieces[1].w, 624);
const rr = R.lgOptyReportRows({ M1: rec }, '2026-12-08', {}, {});
const r1 = rr.find(r => r.key === 'M1_1');
assert.deepStrictEqual([r1.w, r1.h, r1.ow, r1.oh], [2000, 602, 2000, 622]);    // רוחב=Y, גובה=X — סופי 602, כללי 622
assert.strictEqual(rr.find(r => r.key === 'M1_2').ow, undefined);
const lab = R.lgOptyRepBreakLabel(Object.assign({}, r1, { client: 'בריליין' }), {});
assert.strictEqual(lab.dims, '2000 × 622');
assert.strictEqual(R.lgOptyRepBreakLabel({ w: 500, h: 1000, client: 'x' }, {}).dims, '500 × 1000');
// ידני / שבר שיובא שומר את הכללי
const man = R.lgOptyReportRows({}, '', {}, { manual: { a: { kind: 'chisum', src: 'broken', w: 2000, h: 602, ow: 2000, oh: 622 } } })[0];
assert.deepStrictEqual([man.w, man.h, man.ow, man.oh], [2000, 602, 2000, 622]);
const imp = R.lgOptyBrokenToImport([], {}, '', { k: { checkedAt: 5, w: 2000, h: 602, ow: 2000, oh: 622 } })[0];
assert.deepStrictEqual([imp.w, imp.ow, imp.oh], [2000, 2000, 622]);
// מדבקת שבר מהזמנה: אותו כיוון כמו הפריט
assert.strictEqual(lgOptyOverallDims(geo, '602 × 2000'), '622 × 2000');
assert.strictEqual(lgOptyOverallDims(geo, '2000 × 602'), '2000 × 622');
assert.strictEqual(lgOptyOverallDims({ w: 502, h: 1002, c: [] }, '500 × 1000'), null);
console.log('✓ test-opty-final-size: כל הבדיקות עברו');
