//  🔍 חיפוש וסינון בתוך דוח (בן, 8/12) — lgOptyRepFilter
const m = require('../opty-report.js');
let bad = 0; const A = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; };
const rows = [{ client: 'אגן', name: 'a', glass: 'קליר 8', w: 500, h: 700, chisum: 1 }, { client: 'טום', name: 'b', glass: 'מראה 5', w: 300, h: 400, paint: 'צבע' },
  { client: 'טום', name: 'c', glass: 'קליר 8', w: 300, h: 401, src: 'broken', chisum: 1 }, { client: 'x', name: 'h', hidden: 1, glass: 'קליר 8' }];
const n = f => m.lgOptyRepFilter(rows, f).map(r => r.name).join(',');
A(n({}) === 'a,b,c', 'no filter → all but hidden');
A(n({ client: 'טום' }) === 'b,c', 'by client');
A(n({ glass: 'קליר 8' }) === 'a,c', 'by glass');
A(n({ kind: 'paint' }) === 'b' && n({ kind: 'broken' }) === 'c', 'by kind (paint, broken)');
A(n({ q: '700 500' }) === 'a', 'size either way');
A(n({ q: 'טום', glass: 'קליר 8' }) === 'c', 'text + glass together');
console.log(bad ? bad + ' failed' : 'all passed'); process.exitCode = bad ? 1 : 0;
