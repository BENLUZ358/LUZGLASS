const m = require('../opty-match.js');
const A = (c, msg) => { if (!c) { console.log('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const orders = [
  { id: 'o1', items: [{ w: 500, h: 700 }, { w: 500, h: 702 }, { w: 300, h: 300, optyShape: '9' }] },
  { id: 'o2', items: [{ w: 739, h: 400 }, { w: 1000, h: 400 }] },
];
let r = m.lgOptyGuessLinks([{ shape: '1', w: 500, h: 702, qty: 1, cands: [{ orderId: 'o1', idx: 0 }, { orderId: 'o1', idx: 1 }, { orderId: 'o1', idx: 2 }] }], orders);
A(r.links.length === 1 && r.links[0].idx === 1 && r.links[0].fit, 'closest size wins, linked item skipped');
r = m.lgOptyGuessLinks([{ shape: '1', w: 500, h: 700, qty: 2, cands: [{ orderId: 'o1', idx: 0 }, { orderId: 'o1', idx: 1 }] }], orders);
A(r.links.length === 2 && !r.left.length, 'qty 2 → two items');
r = m.lgOptyGuessLinks([{ shape: '2', w: 717, h: 400, cands: [{ orderId: 'o2', idx: 0 }, { orderId: 'o2', idx: 1 }] }], orders);
A(r.links.length === 1 && r.links[0].idx === 0 && !r.links[0].fit, 'drafter changed 717→739 → guessed, not fit');
r = m.lgOptyGuessLinks([{ shape: '3', w: 200, h: 200, cands: [{ orderId: 'o2', idx: 0 }] }], orders);
A(!r.links.length && r.left[0] === '3', 'too far → left');
r = m.lgOptyGuessLinks([{ shape: 'a', w: 500, h: 690, cands: [{ orderId: 'o1', idx: 0 }, { orderId: 'o1', idx: 1 }] }, { shape: 'b', w: 500, h: 700, cands: [{ orderId: 'o1', idx: 0 }, { orderId: 'o1', idx: 1 }] }], orders);
A(r.links.find(x => x.shape === 'b').idx === 0 && r.links.find(x => x.shape === 'a').idx === 1, 'exact one picks first, no double');
