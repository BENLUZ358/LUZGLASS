// מידה סופית בשיפוע לעבודות שכבר נקלטו (בן, 8/12): meta/optyJobs/*/pieces/* → w/h סופי, ow/oh כללי.
// node scripts/backfill-opty-final-size.js          — רק מראה
// node scripts/backfill-opty-final-size.js --apply  — כותב
const path = require('path'), ROOT = process.env.LG_ROOT || path.join(__dirname, '..');
const { initializeApp, cert } = require(require.resolve('firebase-admin/app', { paths: [ROOT, process.cwd()] }));
const { getDatabase } = require(require.resolve('firebase-admin/database', { paths: [ROOT, process.cwd()] }));
global.lgOptyCutSize = require('../opty-shape.js').lgOptyCutSize;
const { lgOptyPieceFinal } = require('../opty-layout.js');
const app = initializeApp({ credential: cert(require(path.join(ROOT, 'scripts', 'serviceAccountKey.json'))),
  databaseURL: 'https://lussglass-default-rtdb.europe-west1.firebasedatabase.app' });
const db = getDatabase(app);
(async () => {
  const [jobs, geos] = (await Promise.all(['meta/optyJobs', 'meta/optyGeo'].map(p => db.ref(p).once('value')))).map(s => s.val() || {});
  const up = {}; let n = 0; const ex = [];
  Object.entries(jobs).forEach(([job, j]) => Object.entries((j && j.pieces) || {}).forEach(([pos, p]) => {
    if (!p || !p.shape || p.ow) return;
    const q = lgOptyPieceFinal(Object.assign({}, p), geos[p.shape]);
    if (!q.ow) return;
    n++; if (ex.length < 5) ex.push(`${job}/${pos} ${p.client} ${p.w}×${p.h} → ${q.w}×${q.h}`);
    const b = 'meta/optyJobs/' + job + '/pieces/' + pos + '/';
    Object.assign(up, { [b + 'w']: q.w, [b + 'h']: q.h, [b + 'ow']: q.ow, [b + 'oh']: q.oh });
  }));
  console.log('זכוכיות עם שיפוע לתיקון:', n); ex.forEach(x => console.log('  ' + x));
  if (process.argv.includes('--apply') && n) { await db.ref().update(up); console.log('✓ נכתב'); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
