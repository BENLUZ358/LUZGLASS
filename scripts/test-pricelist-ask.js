//  "ללקוח הזה אין מחירון" (בן, 2/12): node scripts/test-pricelist-ask.js
const S = require('../pricelist-ask.js');
let fail = 0; const check = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fail++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + (ok ? '' : '\n   got ' + JSON.stringify(a) + '\n   exp ' + JSON.stringify(b))); };
//  שמות אמיתיים מקובץ המחירונים של חשבשבת
const hs = { 16: { name: 'טום גלאס', n: 107 }, 23: { name: 'ויקטורי גלאס', n: 35 }, 5: { name: 'אונלי גלאס', n: 25 }, 31: { name: 'אביבי מטבחים', n: 4 },
  39: { name: 'יצחק ועקנין', n: 35 }, 22: { name: 'S GLASS', n: 38 }, 10: { name: 'פלג', n: 31 }, 36: { name: 'א.ש מקלחונים', n: 8 }, 29: { name: 'נמרוד טימסיט', n: 38 }, 1: { name: '1', n: 0 } };
const top = n => S.lgPriceListSuggest(n, hs).map(x => x.no);
check('S1 טום גלאס עם מספר ח.פ → 16 בלבד', top('טום גלאס  25701384'), ['16']);
check('S2 אן גלאס → כלום (גלאס לבד לא מספיק)', top('אן גלאס'), []);
check('S3 S GLASS → 22 (שם זהה)', top('S GLASS'), ['22']);
check('S4 אביבי → 31 ראשון', top("יצחק אביבי מטבחים יצור בע''מ 513951699")[0], '31');
check('S5 פלג מקלחונים בע"מ → 10 בלבד', top('פלג מקלחונים בע"מ'), ['10']);
check('S6 נמרוד טימסיט', top('נמרוד טימסיט'), ['29']);
check('S7 אגן ברזל → כלום', top('אגן ברזל טכנולוגיות בע"מ'), []);
check('N1 בלי מחירון → לשאול', S.lgPriceListNeedsAsk('978', { clients: { 7: {} }, clientKeys: { 7: 'x' } }), true);
check('N2 יש מחירון → לא', S.lgPriceListNeedsAsk('7', { clientKeys: { 7: 'טום' } }), false);
check('N3 אמרו "בלי מחירון" → לא', S.lgPriceListNeedsAsk('3150', { noListOk: { 3150: { at: 1 } } }), false);
check('N4 מחירון מהייבוא הישן → לא', S.lgPriceListNeedsAsk('450', { clientPriceList: { 450: { list: '31' } } }), false);
check('N5 בלי כרטיס → לא', S.lgPriceListNeedsAsk('', {}), false);
const a = S.lgPriceListAttach('978', 'נמרוד טימסיט', '29', { name: 'נמרוד טימסיט', prices: { '8CMH': 230 } }, 5);
check('A1 כותב מחירים + שם + שיוך', [a.change.clients['978']['8CMH'], a.change.clientKeys['978'], a.map.list, a.map.by], [230, 'נמרוד טימסיט', '29', 'קליטות']);
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
