// בדיקות לאיפוס סיסמה ללקוח (api/_user-reset.js) — בלי Firebase אמיתי
const { lgUserReset } = require('../api/_user-reset');
let fails = 0;
const check = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' got ' + JSON.stringify(got))); };
function deps(users, authUsers, admin = true) {
  const writes = [], upd = [];
  return { writes, upd,
    db: { ref: p => ({ once: async () => ({ val: () => users[p.split('/')[1]] || null }), update: async v => writes.push([p, v]) }) },
    auth: { getUserByEmail: async e => { if (!authUsers[e]) { const er = new Error('nf'); er.code = 'auth/user-not-found'; throw er; } return { uid: authUsers[e] }; },
            updateUser: async (uid, v) => upd.push([uid, v]) },
    verify: async () => admin ? { ok: true, phone: '0500000000' } : { ok: false, status: 403, error: 'not an admin' },
    now: () => 123 };
}
(async () => {
  const U = { '0507158600': { role: 'client' }, '0501111111': { role: 'admin' } };
  const A = { '0507158600@luzglass.local': 'uidAV' };
  let d = deps(U, A); let r = await lgUserReset({ method: 'POST', body: { phone: '050-7158600' } }, d);
  check('client reset ok', [r.status, r.body.username], [200, '0507158600']);
  check('password set to phone', d.upd, [['uidAV', { password: '0507158600', disabled: false }]]);
  check('reset logged', d.writes, [['users/0507158600', { pwResetAt: 123, pwResetBy: '0500000000' }]]);
  d = deps(U, A, false); r = await lgUserReset({ method: 'POST', body: { phone: '0507158600' } }, d);
  check('non-admin refused, nothing changed', [r.status, d.upd.length], [403, 0]);
  d = deps(U, A); r = await lgUserReset({ method: 'POST', body: { phone: '0501111111' } }, d);
  check('admin account refused', [r.status, d.upd.length], [403, 0]);
  d = deps(U, A); r = await lgUserReset({ method: 'POST', body: { phone: '0529999999' } }, d);
  check('unknown user 404', r.status, 404);
  d = deps({ '0521234567': { role: 'client' } }, {}); r = await lgUserReset({ method: 'POST', body: { phone: '0521234567' } }, d);
  check('no auth account 404', [r.status, d.upd.length], [404, 0]);
  d = deps(U, A); r = await lgUserReset({ method: 'POST', body: { phone: 'abc' } }, d);
  check('bad phone 400', r.status, 400);
  d = deps(U, A); r = await lgUserReset({ method: 'GET', body: {} }, d);
  check('GET refused', r.status, 405);
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
