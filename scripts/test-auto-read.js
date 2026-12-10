// בדיקות: קריאה אוטומטית של סקיצות נאור (api/_auto-read.js, בן 10/12)
'use strict';
const { fakeDb } = require('./_fake-db');
const AR = require('../api/_auto-read');

let failed = 0;
const check = (name, actual, expected) => JSON.stringify(actual) === JSON.stringify(expected)
  ? console.log('ok    ' + name)
  : (failed++, console.error(`FAIL  ${name}\n        expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`));

process.env.OPENAI_API_KEY = 'k';
process.env.AGENT_MODEL = 'm';

const CAT = { c1: { code: '8CMH', name: "8 מ''מ קליר מחוסם", glass: 'קליר', mm: 8, proc: 'chisum' } };
const SEC = (label, pieces) => ({ glass: '8 מ״מ אקסטרה קליר', label, pieces });
const GOOD = { unclear: false, sections: [
  SEC('וילה שמאל 1', [{ top: 49, bottom: 49.7, side: 178 }, { top: null, bottom: 62.5, side: 176.5 }]),
  SEC('וילה שמאל 4', [{ top: null, bottom: 49, side: 144.2 }]),
] };
//  fetcher מדומה: מחזיר את התשובות לפי הסדר
const fetcherOf = answers => { let i = 0; return async () => {
  const a = answers[Math.min(i++, answers.length - 1)];
  return { ok: true, json: async () => ({ status: 'completed', usage: { input_tokens: 10, output_tokens: 5 },
    output: [{ content: [{ type: 'output_text', text: JSON.stringify(a) }] }] }) };
}; };
const base = (extra) => ({
  skuCatalog: CAT,
  waMeta: { autoReadOn: true },
  orders: { o1: { id: 'o1', orderNum: 'L1700', customerId: '9117', source: 'whatsapp', createdAt: 1, ...(extra || {}) } },
  sketches: { o1: 'data:image/jpeg;base64,AAAA' },
});
const sent = [];
const dispatch = async (db, ids) => { sent.push(ids); return { sent: true }; };

(async () => {
  /* ── reading one answer ─────────────────────────────────────────── */
  const cfg = AR.LG_AUTO_READ['9117'];
  check('slope → the wider side, cm → mm',
        AR.lgAutoReadPieces(GOOD, cfg).pieces, [{ sku: '8CMH', w: 497, h: 1780 }, { sku: '8CMH', w: 625, h: 1765 }, { sku: '8CMH', w: 490, h: 1442 }]);
  check('"8 מ"מ קליר" also counts', AR.lgAutoReadPieces({ unclear: false, sections: [{ glass: '8 מ"מ קליר', label: '', pieces: [{ top: 50, bottom: null, side: 145 }] }] }, cfg).ok, true);
  //  בן, 10/12 (L1657): "גלינה קליר זה מאסטר ליין קליר" → 8MCMH, לא 8CMH
  for (const t of ['8 מ״מ גלינה אקסטרה קליר', '8 מ"מ גלינה קליר', '8 מ״מ מאסטר ליין קליר'])
    check('"' + t + '" → 8MCMH', AR.lgAutoReadPieces({ unclear: false, sections: [{ glass: t, label: '', pieces: [{ top: 50, bottom: null, side: 200 }] }] }, cfg).pieces, [{ sku: '8MCMH', w: 500, h: 2000 }]);
  check('mixed clear + galina in one sketch', AR.lgAutoReadPieces({ unclear: false, sections: [SEC('a', [{ top: 50, bottom: null, side: 200 }]), { glass: '8 מ״מ גלינה קליר', label: 'b', pieces: [{ top: 40, bottom: null, side: 200 }] }] }, cfg).pieces.map(p => p.sku), ['8CMH', '8MCMH']);
  check('galina not clear → not sure', AR.lgAutoReadPieces({ unclear: false, sections: [{ glass: '8 מ״מ גלינה', label: '', pieces: [{ top: 50, bottom: null, side: 145 }] }] }, cfg).ok, false);
  check('other glass → not sure', AR.lgAutoReadPieces({ unclear: false, sections: [{ glass: '10 מ״מ שקוף', label: '', pieces: [{ top: 50, bottom: null, side: 145 }] }] }, cfg).ok, false);
  check('missing height → not sure', AR.lgAutoReadPieces({ unclear: false, sections: [SEC('x', [{ top: 50, bottom: null, side: null }])] }, cfg).ok, false);
  check('silly size → not sure', AR.lgAutoReadPieces({ unclear: false, sections: [SEC('x', [{ top: 5000, bottom: null, side: 145 }])] }, cfg).ok, false);
  check('model says unclear → not sure', AR.lgAutoReadPieces({ ...GOOD, unclear: true }, cfg).ok, false);
  check('same pieces in another order are the same', AR.lgAutoReadSame([{ sku: 'a', w: 1, h: 2 }, { sku: 'a', w: 3, h: 4 }], [{ sku: 'a', w: 3, h: 4 }, { sku: 'a', w: 1, h: 2 }]), true);

  /* ── the whole flow ─────────────────────────────────────────────── */
  {
    const db = fakeDb(base());
    sent.length = 0;
    const r = await AR.lgAutoReadFor(db, db._data.orders.o1, { now: 1000, fetcher: fetcherOf([GOOD, GOOD]), dispatch });
    const o = db._data.orders.o1;
    check('two equal reads → done', r.state, 'done');
    check('items written', o.items.map(i => [i.sku, i.w, i.h, i.chisum, i.name]), [['8CMH', 497, 1780, true, "8 מ''מ קליר מחוסם"], ['8CMH', 625, 1765, true, "8 מ''מ קליר מחוסם"], ['8CMH', 490, 1442, true, "8 מ''מ קליר מחוסם"]]);
    check('marked handled', [o.sketchSeenAt, o.sketchSeenBy], [1000, 'auto-read']);
    check('the customer gets "handled"', sent, [['o1']]);
    check('two calls counted', db._data.waMeta.autoReadUsage[Object.keys(db._data.waMeta.autoReadUsage)[0]].calls, 2);
  }
  {
    const other = { unclear: false, sections: [SEC('וילה שמאל 1', [{ top: 49, bottom: 49.7, side: 178 }, { top: null, bottom: 62.5, side: 175.5 }]), GOOD.sections[1]] };
    const db = fakeDb(base());
    sent.length = 0;
    const r = await AR.lgAutoReadFor(db, db._data.orders.o1, { now: 1000, fetcher: fetcherOf([GOOD, other]), dispatch });
    const o = db._data.orders.o1;
    check('reads differ → stays in the queue', [r.state, o.items, o.sketchSeenAt], ['failed', undefined, undefined]);
    check('…with a note saying why', /שתי הקריאות לא יצאו זהות/.test(o.notes), true);
    check('…and nothing sent', sent, []);
  }
  {
    const db = fakeDb(base({ items: [{ sku: '8SMH', w: 1, h: 1 }] }));
    const r = await AR.lgAutoReadFor(db, db._data.orders.o1, { now: 1000, fetcher: fetcherOf([GOOD, GOOD]), dispatch });
    check('items already there → never overwritten', [r.state, db._data.orders.o1.items.length], ['skip', 1]);
  }
  {
    const db = fakeDb({ ...base(), orders: { o1: { ...base().orders.o1, customerId: '450' } } });
    const r = await AR.lgAutoReadFor(db, db._data.orders.o1, { now: 1000, fetcher: fetcherOf([GOOD, GOOD]), dispatch });
    check('another customer → nothing', r.state, 'skip');
  }
  {
    //  ארבע סקיצות ברצף: ההודעה יוצאת רק כשאף אחת לא בקריאה / נכשלה
    const db = fakeDb({ ...base(), waMeta: { autoReadOn: true, autoRead: { '9117': { o0: { at: 900, state: 'reading' } } } } });
    sent.length = 0;
    await AR.lgAutoReadFor(db, db._data.orders.o1, { now: 1000, fetcher: fetcherOf([GOOD, GOOD]), dispatch });
    check('another sketch still reading → wait', sent, []);
    db._data.waMeta.autoRead['9117'].o0 = { at: 900, state: 'done' };
    db._data.orders.o2 = { id: 'o2', orderNum: 'L1701', customerId: '9117', source: 'whatsapp' };
    db._data.sketches.o2 = 'data:image/jpeg;base64,AAAA';
    await AR.lgAutoReadFor(db, db._data.orders.o2, { now: 1100, fetcher: fetcherOf([GOOD, GOOD]), dispatch });
    check('the last one sends for all of them', sent.map(x => x.slice().sort()), [['o0', 'o1', 'o2']]);
  }
  {
    //  אחת נכשלה → אין הודעה; בן מסמן אותה "נראה" → היא כבר לא חוסמת
    const db = fakeDb({ ...base(), waMeta: { autoReadOn: true, autoRead: { '9117': { o9: { at: 900, state: 'failed' } } } }, });
    db._data.orders.o9 = { id: 'o9', customerId: '9117' };
    sent.length = 0;
    await AR.lgAutoReadFor(db, db._data.orders.o1, { now: 1000, fetcher: fetcherOf([GOOD, GOOD]), dispatch });
    check('a failed one blocks the message', sent, []);
    db._data.orders.o9.sketchSeenAt = 950;
    db._data.orders.o3 = { id: 'o3', orderNum: 'L1702', customerId: '9117', source: 'whatsapp' };
    db._data.sketches.o3 = 'data:image/jpeg;base64,AAAA';
    await AR.lgAutoReadFor(db, db._data.orders.o3, { now: 1100, fetcher: fetcherOf([GOOD, GOOD]), dispatch });
    check('…once Ben handled it, the rest go out (without it)', sent.map(x => x.slice().sort()), [['o1', 'o3']]);
  }
  {
    const db = fakeDb({ ...base(), waMeta: {} });
    const r = await AR.lgAutoReadFor(db, db._data.orders.o1, { now: 1000, fetcher: fetcherOf([GOOD, GOOD]), dispatch });
    check('switch off → nothing at all', [r.state, db._data.orders.o1.items, db._data.waMeta.autoRead], ['skip', undefined, undefined]);
  }
  {
    delete process.env.OPENAI_API_KEY;
    const db = fakeDb(base());
    const r = await AR.lgAutoReadFor(db, db._data.orders.o1, { now: 1000, fetcher: fetcherOf([GOOD, GOOD]), dispatch });
    check('no key → stays in the queue', [r.state, db._data.orders.o1.items], ['failed', undefined]);
    process.env.OPENAI_API_KEY = 'k';
  }
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
