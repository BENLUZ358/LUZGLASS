#!/usr/bin/env node
//  /api/user-pwstate — מי עוד לא שינה סיסמה מעולם (בן, 6/12). node scripts/test-user-pwstate.js
const { lgUserPwState, lgPwNeverChanged } = require('../api/_user-pwstate');
let bad = 0;
const check = (n, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : `  got ${JSON.stringify(a)} want ${JSON.stringify(e)}`)); };
const T = s => new Date(s).toUTCString();
const rec = (created, valid) => ({ metadata: { creationTime: T(created) }, tokensValidAfterTime: T(valid) });

check('never touched', lgPwNeverChanged(rec('2026-11-15T10:23:46Z', '2026-11-15T10:23:46Z'), {}), true);
check('changed by the client', lgPwNeverChanged(rec('2026-11-12T07:25:18Z', '2026-11-24T14:58:10Z'), {}), false);
check('reset by Ben to the phone = like new', lgPwNeverChanged(rec('2026-11-22T12:48:58Z', '2026-11-30T10:25:30Z'), { pwResetAt: Date.parse('2026-11-30T10:25:30Z') }), true);
//  שמשון: איפוס 11:49, שינה בעצמו 11:52 → כבר בחר סיסמה
check('reset then changed himself', lgPwNeverChanged(rec('2026-11-15T10:23:46Z', '2026-12-02T11:52:47Z'), { pwResetAt: Date.parse('2026-12-02T11:49:46Z') }), false);
check('no data → ask', lgPwNeverChanged({}, {}), true);

const db = users => ({ ref: p => ({ once: async () => ({ val: () => users[p.split('/')[1]] || null }) }) });
const auth = r => ({ getUserByEmail: async () => { if (!r) { const e = new Error('x'); e.code = 'auth/user-not-found'; throw e; } return r; } });
const fresh = rec('2026-11-15T10:23:46Z', '2026-11-15T10:23:46Z');
(async () => {
  let r = await lgUserPwState({}, { verify: async () => ({ ok: false, status: 401, error: 'no' }), db: db({}), auth: auth(fresh) });
  check('not logged in → 401', r.status, 401);
  r = await lgUserPwState({}, { verify: async () => ({ ok: true, phone: '0500000000', role: 'admin' }), db: db({}), auth: auth(fresh) });
  check('admin never asked', r.body, { ok: true, ask: false });
  r = await lgUserPwState({}, { verify: async () => ({ ok: true, phone: '0500000000', role: 'client' }), db: db({ '0500000000': { role: 'client' } }), auth: auth(fresh) });
  check('client who never changed → ask', r.body, { ok: true, ask: true });
  r = await lgUserPwState({}, { verify: async () => ({ ok: true, phone: '0500000000', role: 'client' }), db: db({}), auth: auth(null) });
  check('no auth account → no window', r.body, { ok: true, ask: false });

  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
  const portal = fs.readFileSync(path.join(root, 'portal.html'), 'utf8');
  check('portal calls the window after login', /lgPwNudge\(session\.phone \|\| session\.id\)/.test(portal), true);
  const v = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  check('route exists', (v.rewrites || []).some(x => x.source === '/api/user-pwstate' && x.destination === '/api/wa-inbound?user=pwstate'), true);
  check('wa-inbound dispatches it', /user === 'pwstate'\) return require\('\.\/_user-pwstate'\)/.test(fs.readFileSync(path.join(root, 'api/wa-inbound.js'), 'utf8')), true);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
