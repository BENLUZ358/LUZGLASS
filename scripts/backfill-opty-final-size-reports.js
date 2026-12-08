// מידה סופית בדוחות שכבר יצאו (בן, 8/12 "כן, תתקן"): meta/optyRepBatches/*/rows → w/h סופי, ow/oh כללי, לפי חתיכת העבודה.
// node scripts/backfill-opty-final-size-reports.js          — רק מראה
// node scripts/backfill-opty-final-size-reports.js --apply  — כותב (גיבוי לפני כן ב-scripts/backup-rep-batches-<time>.json)
const path = require('path'), fs = require('fs'), ROOT = process.env.LG_ROOT || path.join(__dirname, '..');
const { initializeApp, cert } = require(require.resolve('firebase-admin/app', { paths: [ROOT, process.cwd()] }));
const { getDatabase } = require(require.resolve('firebase-admin/database', { paths: [ROOT, process.cwd()] }));
const { lgOptyReportNet } = require('../opty-report.js');
const app = initializeApp({ credential: cert(require(path.join(ROOT, 'scripts', 'serviceAccountKey.json'))),
  databaseURL: 'https://lussglass-default-rtdb.europe-west1.firebasedatabase.app' });
const db = getDatabase(app);
(async () => {
  const [jobs, reps] = (await Promise.all(['meta/optyJobs', 'meta/optyRepBatches'].map(p => db.ref(p).once('value')))).map(s => s.val() || {});
  const up = {}, per = {}; const ex = [];
  Object.entries(reps).forEach(([no, b]) => {
    const rows = (b && b.rows) || {};
    Object.entries(rows).forEach(([ri, r]) => {
      if (!r || r.src !== 'opty' || r.ow || !r.key) return;
      const i = String(r.key).lastIndexOf('_'), job = String(r.key).slice(0, i), pos = String(r.key).slice(i + 1);
      const p = jobs[job] && jobs[job].pieces && jobs[job].pieces[pos];
      if (!p || !p.ow) return;
      const w = lgOptyReportNet(p.h, p.grind), h = lgOptyReportNet(p.w, p.grind), ow = lgOptyReportNet(p.oh, p.grind), oh = lgOptyReportNet(p.ow, p.grind);
      if (w === r.w && h === r.h) return;
      per[no] = (per[no] || 0) + 1;
      if (ex.length < 6) ex.push(`${no} ${r.client} ${r.w}×${r.h} → ${w}×${h}`);
      const base = 'meta/optyRepBatches/' + no + '/rows/' + ri + '/';
      Object.assign(up, { [base + 'w']: w, [base + 'h']: h, [base + 'ow']: ow, [base + 'oh']: oh });
    });
  });
  console.log('לפי דוח:', JSON.stringify(per), 'סה"כ', Object.values(per).reduce((a, b) => a + b, 0));
  ex.forEach(x => console.log('  ' + x));
  if (process.argv.includes('--apply') && Object.keys(up).length) {
    const bk = path.join(ROOT, 'scripts', 'backup-rep-batches-' + Date.now() + '.json');
    fs.writeFileSync(bk, JSON.stringify(reps)); console.log('גיבוי:', bk);
    await db.ref().update(up); console.log('✓ נכתב');
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
