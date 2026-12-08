# Mirala — אתר מכירה ללקוחות פרטיים · תכנית עבודה

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** אתר Mirala חי על השרת של LuzGlass. לקוח פרטי מזמין מראה או זכוכית לשולחן במחיר מיידי, משלם במצב בדיקה, וההזמנה נכנסת ללוח ההזמנות עם סקיצה, עדכוני וואטסאפ וביטול עד החיתוך.

**Architecture:**
- **מאגר ופרויקט:** אותו מאגר ואותו פרויקט Vercel. הדפים בתיקייה `mirala/`, ונגישים ב-`/mirala/`. כשהדומיין יירשם, כלל לפי שם המתחם מפנה אליהם.
- **השרת:** כל פעולות השרת עוברות דרך `api/wa-inbound.js?mirala=…`, כי כבר יש 12 פונקציות, וזו המגבלה.
- **לוגיקה משותפת:** קובץ אחד `mirala-core.js`, טהור, בלי DOM ובלי Firebase, משמש גם את הדפדפן וגם את השרת. כך השרת מחשב את המחיר בעצמו.
- **הגדרות ומחירים:** ב-`meta/mirala/*`. אין שינוי בכללי האבטחה.
- **הזמנה:** נוצרת רק בשרת, אחרי אישור תשלום, באותו מבנה כמו "+ הזמנה חדשה" (כרטיס 99 + `waMeta/manualOrders`).

**Tech Stack:**
- HTML/JS רגיל, כמו בשאר המערכת.
- Vercel serverless (Node).
- firebase-admin.
- `@napi-rs/canvas` לסקיצה, כבר מותקן.
- בדיקות: `node scripts/test-*.js`, `scripts/_fake-db.js`, jsdom (`npm i --no-save jsdom`).

**Spec:** `docs/superpowers/specs/2026-12-08-mirala-retail-site-design.md` · **עיצוב מאושר:** `docs/mirala/design-3.html` (בן אישר 8/12).

## Global Constraints
- אין שינוי ב-`database.rules.json`. נתוני אדמין חדשים ב-`meta/mirala/…` ו-`waMeta/mirala…`.
- לא מוסיפים קובץ פונקציה חדש תחת `api/` בלי קו תחתון. מסלול חדש = rewrite ב-`vercel.json` אל `/api/wa-inbound?mirala=<a>`.
- השם LuzGlass לא מופיע באתר ובנוסח ההודעות. החריג היחיד: שורת הפרטים החוקיים בתחתית, שהיא כרגע מקום שמור. בן עוד לא החליט עליה.
- המחיר שנגבה מחושב בשרת ב-`mirala-core.js`. מחיר מהדפדפן לא משמש לשום דבר.
- **מינימום שטח:** מלוטש 0.2 מ"ר, מחוסם 0.5 מ"ר.
- **מידות:** 10 עד 320×222 ס"מ, בצעדים של 0.5 ס"מ.
- **זמני ייצור:** 2 / 4 / 5 ימי עסקים, ועוד יום למראה צפה.
- **מראה צפה:** עד 35 ק"ג. משקל = מ"ר × מ"מ × 2.5.
- **ביטול:** מותר רק בשלבים `''`, `'pending'`, `'chash'`, `'drafter'`, כלומר לפני `opty`.
- **תשלום:** רק ספק בדיקה (`test`) עד שבן יבחר חברת סליקה. אין גבייה אמיתית בתכנית הזו.
- **מתג ראשי:** `meta/mirala/settings/on`. כשהוא כבוי, האתר מציג "בקרוב". `?preview=<meta/mirala/settings/previewKey>` עוקף אותו.
- הטקסטים בעברית פשוטה, כמו בעיצוב המאושר.

## Review Focus
1. **אישור תשלום שמגיע פעמיים**, או רענון של דף "תודה": נוצרת בדיוק הזמנה אחת. בדיקה ב-Task 4.
2. **לקוח ששולח סל עם מחיר, מידה או אפשרות מזויפים**, למשל מראה צפה של 60 ק"ג או מידה 500: השרת מחשב מחדש, ודוחה עם הודעה ברורה. בדיקה ב-Task 4.
3. **ביטול אחרי שההזמנה עברה ל-`opty`**: נדחה, וההזמנה לא משתנה. בדיקה ב-Task 5.
4. **הרכבה עם איסוף עצמי**, או עיר מחוץ לאזורי המשלוח: נדחה לפני תשלום. בדיקה ב-Task 4.
5. **מחיר שבן שינה באמצע הזמנה**: הלקוח משלם לפי המחיר בשרת ברגע התשלום, ואם הוא שונה מהמחיר שראה, הוא מקבל הודעה. בדיקה ב-Task 4.

---

### Task 1: `mirala-core.js` — חישוב טהור

**Files:**
- Create: `mirala-core.js` (שורש המאגר, כדי שגם הדפים וגם `api/` יטענו אותו)
- Test: `scripts/test-mirala-core.js`

**Interfaces:**
- Produces:
  - `MIRALA_SHAPES`: מערך `{id, nm, kind:'rect'|'shape', one:boolean}`, עם המזהים `arch|pebble|round|capsule|oval|rect`.
  - `miralaPath(shape, w, h) → string`: נתיב SVG, אותו ציור כמו ב-`design-3.html`.
  - `miralaSizeCheck(item, limits) → {ok, err}`:
    - מעגל את המידות ל-0.5.
    - בעגול `h=w`.
    - מחזיר err בעברית.
  - `miralaWeight(w, h, mm) → kg`, מעוגל.
  - `miralaLead(item, settings) → ימי עסקים`.
  - `miralaPrice(item, prices, settings) → {total, m2, charged_m2, lines:[{label, amount}]}`. `item` אחד משניים:
    - מראה: `{type:'mir', shape, w, h, thick, hang:'glue'|'float', led, install, flip}`
    - שולחן: `{type:'tbl', sku, lac, shape, w, h, corners, temp, under:'legs'|'top'}`
  - `miralaCartCheck(cart, ship, prices, settings) → {ok, errors:[], items:[{…item, price}], shipPrice, total}`.
  - CommonJS export וגם גלובלי בדפדפן, כמו `opty-report.js`.

**מבנה המחירים (`prices` = `meta/mirala/prices`)**
- `{ mir: { [thick]: {rect, shape} }, tbl: { [sku]: {plain, temp, shapeAdd} } }`. כל המספרים בש"ח למ"ר.
- `shapeAdd` הוא אחוז תוספת לצורה שאינה מלבן.

**ההגדרות (`settings` = `meta/mirala/settings`)**
- `{ on, previewKey, ledOn, floatM2, ledM2, install, cornersAdd, minPol:0.2, minTmp:0.5, limits:{min:10, maxW:320, maxH:222, floatMaxKg:35}, lead:{cut:2, shape:4, temp:5, floatExtra:1}, ship:{pickup:true, zones:[{name, price, cities:[…]}]}, lacobel:[{code, name, hex}], tblSkus:[…] }`

- [ ] **Step 1: לכתוב את הבדיקות שנכשלות.** `scripts/test-mirala-core.js` בסגנון `check(name, got, expected)` של `test-opty-report.js`:
  - `C1` קשת 60×90, 5 מ"מ, מודבקת: `m2 0.54`, `total = 0.54 × shape`.
  - `C2` מלבן 30×30: חיוב לפי 0.2 מ"ר.
  - `C3` מראה צפה: מוסיפה `charged_m2 × floatM2`, וזמן הייצור עולה ב-1.
  - `C4` מראה צפה 100×150×6 = 22.5 ק"ג: מותר. 150×200×6 = 45 ק"ג: `err` מכיל `35`.
  - `C5` מידה 60.3: נשמרת כ-60.5. מידה 9 או 321: `ok:false`.
  - `C6` מראה עגולה: `h` נקבע לפי `w`.
  - `C7` שולחן על רגליים עם `temp:false`: `ok:false`.
  - `C8` שולחן מחוסם 40×40: חיוב לפי 0.5 מ"ר.
  - `C9` `led:true` כש-`ledOn:false`: `ok:false`.
  - `C10` סל עם `install:true` ו-`ship:'pickup'`: `ok:false`.
  - `C11` עיר שלא נמצאת באף אזור: `ok:false`.
  - `C12` `total` של הסל שווה לסכום הפריטים ועוד המשלוח.
  - `C13` זמן הייצור בסל הוא המקסימום של הפריטים.
- [ ] **Step 2: להריץ.** `node scripts/test-mirala-core.js`. צפוי: נכשל, כי הקובץ לא קיים.
- [ ] **Step 3: לממש את `mirala-core.js`.** הנוסחאות כמו ב-`design-3.html` (`mirPrice`, `tPrice`, `kg`, `lead`), אבל המספרים מגיעים מ-`prices` ומ-`settings` ולא קבועים בקוד.
- [ ] **Step 4: להריץ.** צפוי: `all passed`.
- [ ] **Step 5: Commit:** `mirala: חישוב מחיר, משקל, זמן ומגבלות — קובץ משותף לאתר ולשרת`

### Task 2: הגדרות ומחירים בתוך LuzGlass (צד בן)

**Files:**
- Modify: `pricelists.html`. לשונית חדשה "🛒 Mirala", ליד לשונית 📐.
- Create: `mirala-admin.js` (לוגיקת הלשונית, טהורה ככל האפשר)
- Test: `scripts/test-mirala-admin.js`

**Interfaces:**
- Consumes: `MIRALA_SHAPES`, `miralaPrice` מ-Task 1.
- Produces:
  - `meta/mirala/prices` ו-`meta/mirala/settings`, במבנה שב-Task 1.
  - `miralaAdminDefaults() → {prices, settings}`: ברירות מחדל עם המספרים מהעיצוב (`rect 450`, `shape 650`, `floatM2 120`, `ledM2 300`, `install 250`, `cornersAdd 60`), ו-`on:false`.

**מה יש בלשונית** (כל שינוי נשמר בלחיצה על "שמור", כמו בלשונית 📐):
- טבלת מראה: לכל עובי (4, 5, 6) מחיר למ"ר למלבן ולצורה.
- טבלת זכוכית לשולחן:
  - שורה לכל מק"ט מ-`skuCatalog`, בלי גלינה (מסננים לפי שם שמכיל "גלינה").
  - לכל שורה: תיבת "מוצג באתר", מחיר רגיל, מחיר מחוסם, ותוספת לצורה.
- תוספות: מראה צפה למ"ר, לד למ"ר, מתג "לד מוצג", הרכבה, פינות מעוגלות.
- אזורי משלוח: שם, מחיר, רשימת ערים מופרדות בפסיק. וגם מתג "איסוף עצמי".
- צבעי לקובל: שם, קוד יצרן, צבע.
- המתג הראשי "האתר פתוח ללקוחות", וקישור תצוגה מקדימה עם `previewKey`.
- תצוגה חיה: מחיר לדוגמה של קשת 60×90 ושל שולחן 120×70.

- [ ] **Step 1: בדיקות שנכשלות.**
  - `A1` ברירות המחדל עוברות את `miralaCartCheck` על סל דוגמה.
  - `A2` `miralaAdminTblRows(catalog)` מוציא כל מק"ט ששמו מכיל "גלינה".
  - `A3` שמירה של מחיר לא מספרי נדחית, עם הודעה בעברית.
- [ ] **Step 2: להריץ.** צפוי: נכשל.
- [ ] **Step 3: לממש את `mirala-admin.js` ואת הלשונית ב-`pricelists.html`.** סגנון הלשונית כמו לשונית 📐 הקיימת. לטעון את `mirala-core.js?v=…`.
- [ ] **Step 4: להריץ** את הבדיקות ואת `node scripts/test-pricelists*.js`, אם קיים. צפוי: עובר.
- [ ] **Step 5: Commit:** `mirala: לשונית 🛒 Mirala במחירונים — מחירים, תוספות, משלוח, לקובל, מתג`

### Task 3: האתר עצמו (דפים)

**Files:**
- Create: `mirala/index.html`. אפליקציה של דף אחד, נגזרת מ-`docs/mirala/design-3.html`. מסירים את פס "דוגמת עיצוב" ואת הנתונים הקבועים.
- Create: `mirala/mirala-app.js`. כל ה-JS של המסכים יוצא מה-HTML לקובץ הזה.
- Create: `mirala/terms.html`, `mirala/privacy.html`, `mirala/accessibility.html`. נוסח בסיסי, ו-`[שם העסק החוקי] · ח.פ …` כמקום שמור.
- Modify: `vercel.json`. ה-rewrites:
  - `/api/mirala` → `/api/wa-inbound?mirala=1`
  - כלל `has:[{type:'host', value:'(www\\.)?mirala\\.co\\.il'}]` מ-`/(.*)` → `/mirala/$1` (מוכן לדומיין).
- Test: `scripts/test-mirala-ui.js` (jsdom)

**Interfaces:**
- Consumes:
  - `mirala-core.js`, נטען מ-`/mirala-core.js`.
  - `GET /api/mirala?a=catalog` מחזיר `{on, shapes, prices, settings (בלי previewKey), tblGlass:[{sku, nm, swatch}]}`. מוגדר ב-Task 4.
- Produces:
  - הסל נשמר ב-`localStorage['miralaCart']`, כך שרענון לא מוחק אותו.
  - `POST /api/mirala?a=checkout` נשלח עם `{cart, ship:{kind, city, street, floor, lift}, customer:{name, phone, email, biz:{name, id}|null}, seen_total}`.

- [ ] **Step 1: בדיקות שנכשלות** (jsdom עם `fetch` מדומה שמחזיר קטלוג):
  - `U1` אין גלילה לרוחב בתצוגת 375 פיקסלים, בכל המסכים.
  - `U2` שדות המידה ריקים, ו"המשך" בשלב 2 מציג שגיאה.
  - `U3` המחיר בפס התחתון שווה ל-`miralaPrice` של אותו פריט.
  - `U4` "הוסף לסל" פותח את החלון התחתון ולא מעביר לדף הסל. אחרי רענון, הסל נשמר.
  - `U5` כשאין `ledOn`, אין שורת לד.
  - `U6` כש-`on:false` ובלי `preview`, מוצג "בקרוב".
- [ ] **Step 2: להריץ.** צפוי: נכשל.
- [ ] **Step 3: לממש.** להעתיק את העיצוב המאושר אחד לאחד: צבעים, גופנים, מסכים, טקסטים. לחבר את המסכים ל-catalog. לשמור את תיקוני המועצה שכבר נמצאים ב-design-3.
- [ ] **Step 4: להריץ.** צפוי: עובר. בנוסף, לפתוח בדפדפן המובנה בגודל מובייל ולצלם מסך של כל אחד מ-8 המסכים.
- [ ] **Step 5: Commit:** `mirala: האתר — 8 מסכים לפי העיצוב המאושר, תקנון/פרטיות/נגישות`

### Task 4: שרת — קטלוג, קופה, תשלום בדיקה, יצירת הזמנה

**Files:**
- Create: `api/_mirala.js`. ניתוב הפעולות: `catalog`, `checkout`, `paytest`, `paid`, `status`, `cancel`.
- Create: `api/_mirala-pay.js`. ממשק ספק: `{create(pending) → {url}, verify(req) → {pendingId, ok, amount}}`. מימוש `test` בלבד.
- Create: `api/_mirala-sketch.js`. ציור PNG של הפריט עם `@napi-rs/canvas` ו-`api/_heebo.ttf`, כמו ב-`_drafter-batch.js`.
- Create: `mirala/pay-test.html`. דף "תשלום בדיקה" עם כפתורים "שלם" ו"בטל".
- Modify: `api/wa-inbound.js`. כש-`req.query.mirala` קיים, הבקשה עוברת ל-`_mirala.js` לפני כל דבר אחר.
- Test: `scripts/test-mirala-api.js` (`_fake-db.js`)

**Interfaces:**
- Consumes:
  - `miralaCartCheck` מ-Task 1.
  - `lgManualPhone` מ-`api/_manual-order.js`.
  - מונה ההזמנות `meta/orderCounter`, באותה טרנזקציה כמו `lgNextOrderNum` ב-`firebase-db.js`.
- Produces:
  - `waMeta/miralaPending/<pid>` = `{cart, ship, customer, total, at, token, status:'open'|'paid'|'expired', orderId?}`
  - ההזמנה ב-`orders/<id>`:
    - `{source:'mirala', stage:'', orderNum, customerId:'99', orderClient:name, client:name, businessName:name, privateName:name, priceClient:'Mirala'}`
    - `{items:[{name, sku, w, h, quantity:1, price, miralaOpts}], sketch:<dataURL PNG>, sketches:{…} לכל פריט}`
    - `{mirala:{pid, token, total, ship, lead, paidAt}, manualNotify:{phone, original:'send'}}`
  - `waMeta/manualOrders/<orderId>` = `{phone, original:'send', customerId:'99', privateName:name, at, by:'mirala'}`, כדי שמנגנון "מוכן" והחשבונית הקיימים יעבדו.
  - `token`: 24 תווים אקראיים. משמש בקישור הפרטי `/mirala/#status/<token>`.
  - `waMeta/miralaToken/<token>` = `orderId`.

- [ ] **Step 1: בדיקות שנכשלות.**
  - `P1` `catalog` מחזיר מחירים בלי `previewKey`.
  - `P2` `checkout` עם מחיר מזויף בסל: המחיר שנשמר ב-pending מהשרת.
  - `P3` `checkout` עם מראה צפה של 45 ק"ג: 400, עם הודעה בעברית.
  - `P4` `checkout` עם הרכבה ואיסוף: 400.
  - `P5` `checkout` כש-`seen_total` שונה מסכום השרת: 409 עם `{total}` חדש.
  - `P6` `paid` פעמיים לאותו `pid`: נוצרת הזמנה אחת, והקריאה השנייה מחזירה את אותו `orderId`. הפתרון: טרנזקציה על `waMeta/miralaPending/<pid>/status`.
  - `P7` ההזמנה שנוצרה:
    - `customerId '99'`, `source 'mirala'`.
    - `manualOrders` עם הטלפון.
    - פריטים עם המק"ט הנכון: מראה = מק"ט המראה לפי עובי מהקטלוג, שולחן = `sku`.
    - יש `sketch`.
  - `P8` `paytest` עובד רק כשהספק הוא `test`.
- [ ] **Step 2: להריץ.** צפוי: נכשל.
- [ ] **Step 3: לממש.**
  - מק"ט מראה לפי עובי: מיפוי ב-`settings.mirSku = {4:'…', 5:'…', 6:'…'}`. בן ממלא אותו בלשונית מ-Task 2, וצריך להוסיף אותו שם.
  - הסקיצה: הצורה בקו, מידות בס"מ, ומתחת לה שורות טקסט: עובי, תליה, חור (לא קיים כאן), "הפוכה", הרכבה.
  - אחרי יצירת ההזמנה: הודעת וואטסאפ "ההזמנה התקבלה" דרך התור הקיים (`waOutbox`), בנוסח Mirala מ-Task 6.
- [ ] **Step 4: להריץ.** צפוי: עובר. וגם `node scripts/test-wa-*.js`, כדי לוודא שהקוד הקיים לא נשבר.
- [ ] **Step 5: Commit:** `mirala: קופה בשרת — מחיר מחושב בשרת, תשלום בדיקה, הזמנה בלוח עם סקיצה, פעם אחת בלבד`

### Task 5: מעקב הזמנה וביטול

**Files:**
- Modify: `api/_mirala.js` (`status`, `cancel`).
- Modify: `mirala/mirala-app.js` (מסך `#status/<token>`).
- Test: ממשיכים את `scripts/test-mirala-api.js`.

**Interfaces:**
- `status(token)` מחזיר `{orderNum, items, stageStep: 0..4, eta, canCancel}`. מיפוי השלבים:
  - 0 = התקבלה (`''`, `pending`)
  - 1 = בתור לייצור (`chash`, `drafter`)
  - 2 = בחיתוך ובליטוש (`opty`, `workday`, `chisum`, `check`)
  - 3 = מוכנה (`ready`)
  - 4 = יצאה או נאספה (`delivered`, `done`)
  - שלב לא מוכר נספר כ-1. **לאמת את שמות השלבים מול `api/_agent-act.js` ו-`board-stage`.**
- `cancel(token)`:
  - כשאפשר לבטל: `orders/<id>/stage='cancelled'`, `mirala.cancelAt`, הודעת וואטסאפ לבן "בוטלה — להחזיר ₪X ב[ספק]", והודעה ללקוח.
  - אחרת: 409.

- [ ] **Step 1: בדיקות שנכשלות.**
  - `S1` אסימון לא מוכר: 404.
  - `S2` `stage 'drafter'`: `canCancel:true`. `stage 'opty'`: `canCancel:false`, ו-`cancel` מחזיר 409 בלי לשנות דבר.
  - `S3` ביטול מוצלח: נוצרת הודעה לבן עם הסכום.
- [ ] **Step 2–4:** להריץ (נכשל), לממש, להריץ (עובר).
- [ ] **Step 5: Commit:** `mirala: מעקב הזמנה בקישור פרטי + ביטול עד החיתוך`

### Task 6: וואטסאפ בנוסח Mirala, ותג בלוח

**Files:**
- Modify: הקבצים ששולחים היום את הודעות "מוכן" ו"נכנס לייצור" להזמנה ידנית: `api/_wa-recipient.js` וקוד ההודעות שקורא ל-`lgManualRecFor`. אם `order.source==='mirala'`, משתמשים בנוסח Mirala:
  - "התקבלה"
  - "בייצור", כשנכנסת ל-`opty`
  - "מוכנה"
  - "יוצאת אליך", או "מוכנה לאיסוף"
  - בכל הודעה מופיע קישור המעקב, ולא מופיע השם LuzGlass.
- Modify: `admin.html`. תג "🛒 אתר" על כרטיס הזמנה ש-`source==='mirala'`. בחלון ההזמנה: פרטי משלוח, וטלפון עם קישור לוואטסאפ.
- Test: `scripts/test-mirala-wa.js`

- [ ] **Step 1: בדיקות שנכשלות.**
  - `W1` הזמנת Mirala במצב מוכנה: הטקסט מכיל "Mirala" ואת הקישור, ולא מכיל "LuzGlass" או "לוז".
  - `W2` הזמנה ידנית רגילה: הנוסח לא השתנה (snapshot של הטקסט הקיים).
- [ ] **Step 2–4:** להריץ, לממש, להריץ. וגם להריץ את כל `scripts/test-wa-*.js` ו-`scripts/test-manual*.js`.
- [ ] **Step 5: Commit:** `mirala: הודעות וואטסאפ בנוסח Mirala + תג 🛒 אתר בלוח`

### Task 7: שחרור במצב סגור, ובדיקה מקצה לקצה

- [ ] **Step 1:** להעלות את מספר הגרסה (`?v=`) של כל הקבצים ששונו, בכל דפי ה-HTML.
- [ ] **Step 2:** להריץ את כל `scripts/test-mirala-*.js` וגם את `scripts/test-opty*.js`. צפוי: הכל עובר. אגב, `test-opty-check-station` נכשל בשתי בדיקות עוד לפני השינויים האלה.
- [ ] **Step 3:** push ל-main. לחכות בלולאת רקע עד ש-`luzglass.vercel.app/mirala/` מחזיר את הגרסה החדשה.
- [ ] **Step 4:** במערכת האמיתית, כשהמתג הראשי כבוי, עם `?preview=`:
  - להזמין מראה קשת במצב בדיקה.
  - לוודא שההזמנה בלוח עם התג, הסקיצה והטלפון.
  - לוודא שהודעת "התקבלה" יצאה למספר הבדיקה של בן.
  - לבטל מהקישור.
  - למחוק את הזמנת הבדיקה, כמו שעשינו בעבר בהזמנות בדיקה.
- [ ] **Step 5:** לעדכן את הזיכרון ואת מסמך האפיון. מה שנשאר פתוח לבן:
  - חברת סליקה.
  - אזורי משלוח ומחירים.
  - מחירים אמיתיים בלשונית.
  - תמונות.
  - שורת הפרטים החוקיים.
  - רישום הדומיין.
  - Vercel Pro לפני גבייה אמיתית.
