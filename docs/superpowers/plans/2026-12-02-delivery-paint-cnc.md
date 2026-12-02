# Delivery readability + Paint stage + CNC track — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Delivery tab shows real quantities per glass type with sketches; Agan is a delivery client; paint gets its own stage/tab after chisum; CNC is its own track shown inside the triplex tab; paint/CNC views can also show OptyWay-only glass.

**Architecture:** One item-kind helper in firebase-db.js drives routing (station split, workday-left, lgNextStage, finish-check). Paint = new order stage `paint` (like `graphic`). CNC = third entry in workday's `LG_TRACK` (like `triplex`), never auto-broken. OptyWay-only rows come from `meta/optyRepBatches`, tracked in `meta/optyPaintCnc`.

**Tech Stack:** vanilla JS pages + Firebase RTDB; node vm/jsdom tests in `scripts/`.

**Spec:** `docs/superpowers/specs/2026-12-02-delivery-paint-cnc-design.md`

## Global Constraints

- Paint detection: SKU in `LG_PAINT_SKUS = ['6CC','8CMHC']` OR item name/glassFullName contains "צבע".
- CNC detection: SKU in `LG_CNC_SKUS = ['8CCNC','8SCNC']` OR name contains "CNC" or "סי אן סי" — EXCEPT name contains "גלגל" (גלגל סי אן סי = polish).
- CNC always goes to the chisum factory (station report), even without `item.chisum`.
- CNC never becomes broken automatically (chisum finish, triplex finish, delivery rule). Only manual 💥.
- No customer message on paint sent/back. "מוכן" only when the order reaches done/delivery (same path as completeGraphic).
- Mixed order waits whole for paint / CNC.
- Order with CNC and paint: CNC back → paint → graphic → final.
- `LG_DELIVERY_ACCOUNTS = ['07','3150']` in BOTH firebase-db.js and api/_invoice-deliver.js.
- Status text for stage paint: `'בצבע'`.
- Only check-station change: `patch.cncSentAt = Date.now()` when the order has CNC items.
- OptyWay-only tracking stored under `meta/optyPaintCnc/<key>` = `{sentAt, backAt}` (no rules change).
- Hebrew UI copy exactly: "נשלח לצבע", "חזר מצבע", "✓ חזר", "רק במערכת", "+ אופטי־ווי", "הכל", "רק באופטי־ווי", tag "במערכת, המק\"ט לא צבע" / "במערכת, המק\"ט לא CNC".

## Review Focus

1. Order already in chisum before release with a CNC item and no `cncSentAt` → still shown in CNC section (age from chisumReportId time/updatedAt), not broken at finish.
2. "גלגל סי אן סי" item → NOT CNC (stays polish).
3. Paint item without chisum flag → workday → paint directly.
4. Delivery-tab total with qty missing/"" → counts 1.
5. Order whose only factory glass is CNC → chisum tab shows nothing for it (no empty card), CNC section shows it.

---

### Task 1: Item kinds + routing helpers (firebase-db.js)

**Files:** Modify `firebase-db.js` (near :194, :418, :451, :470, :571, stage maps :120). Modify `api/_invoice-deliver.js:34`. Test: create `scripts/test-paint-cnc-routing.js`.

**Interfaces — Produces:**
- `lgItemIsPaint(item) -> bool`, `lgItemIsCnc(item) -> bool`, `lgItemGoesToFactory(item) -> bool` (= `!!item.chisum || lgItemIsCnc(item)`, mirrors still excluded except CNC is never a mirror rule — keep mirror skip).
- `lgSplitFactoryItems(items) -> {chisum, triplex, cnc}`: `chisum` still contains CNC entries (station prints them); `cnc` = the CNC subset `{item, idx}`.
- `lgNextStage`: adds `paint` per constraints.
- `lgFinishPlan(x)`: accepts `x.cncMissing` (number); action `'cnc'` when >0, checked before triplex; CNC idxs are never in `chisumMissing`.
- `LG_STAGE_TO_STATUS.paint = 'בצבע'`, `LG_STATUS_TO_STAGE['בצבע'] = 'paint'`.

- [ ] Step 1: tests (vm-load like test-stage-routing.js): `lgItemIsPaint({sku:'6CC'})` true; `({name:'8 מ"מ צבע לבן'})` true; `lgItemIsCnc({sku:'8SCNC'})` true; `({name:'גלגל סי אן סי'})` false; split of `[{sku:'8SCNC'},{chisum:true,name:'8 שקוף'},{name:'מראה',chisum:true}]` → chisum idxs [0,1], cnc [0]; `lgWorkdayLeft` counts 8SCNC as factory; `lgNextStage({stage:'workday',items:[{sku:'6CC'}]})==='paint'`; `({stage:'chisum',items:[{chisum:true,sku:'6CC'},{graphic:true}]})==='paint'`; `({stage:'paint',items:[{sku:'6CC'},{graphic:true}]})==='graphic'`; `({stage:'paint',items:[{sku:'6CC'}],customerId:'3150'})==='delivery'`; `lgFinishPlan({chisumMissing:[],cncMissing:1})` → action 'cnc', newBroken []. Existing tests test-stage-routing, test-delivery-by-account still pass.
- [ ] Step 2: run → fails. Step 3: implement. Step 4: `node scripts/test-paint-cnc-routing.js && node scripts/test-stage-routing.js && node scripts/test-delivery-by-account.js && node scripts/test-delivery-accounts-list.js` pass.
- [ ] Step 5: commit.

### Task 2: Paint stage everywhere + paint tab (workday.html)

**Files:** workday.html (tab bar ~:493, panels ~:642-650, setTab :1433, LG_STAGE_VIEW :3192, completeGraphic :3314); stage lists: admin.html, stage-move.js, lg-health.js, lg-layout.js, order-attachments.js, portal.html, api/_drafter-batch.js, api/_attach-suggest.js, api/_order-attachments.js, api/_zgagi-items.js — wherever `'graphic'` is listed as a stage, add `'paint'` beside it (portal label "בצבע"). Test: `scripts/test-paint-tab.js` (jsdom, pattern of test-workday-tabs.js).

**Interfaces — Produces:** order fields `paintSentAt`, `paintBackAt` (order-level; all paint glass of the order together — my call). `completePaint(orderId)` = completeGraphic flow with `lgNextStage` from stage paint.

- [ ] Step 1: tests: tab `tab-paint` exists and renders orders with stage 'paint' into `#paintOrders`; card lists only paint items with qty; button "נשלח לצבע" writes `paintSentAt`; after that button "חזר מצבע" calls completePaint → order to done (pickup) / delivery; card shows "בחוץ N ימים" from paintSentAt; grep test: every file listed above contains `'paint'`.
- [ ] Steps 2–4: fail → implement (LG_STAGE_VIEW.paint, accent `#c2410c`, chip "🎨 צבע") → pass, plus test-workday-tabs, test-stage-move.
- [ ] Step 5: commit.

### Task 3: CNC track inside triplex tab + station cncSentAt

**Files:** workday.html (LG_TRACK :2673, _factoryDoneState :4094, confirmResetChisum :4257, _brokenPlanOf, renderTriplexTab :3783, toggleArrived :2778); check-station.html :1349. Test: `scripts/test-cnc-track.js` (jsdom; reuse setup of test-chisum-tab-triplex.js).

**Interfaces — Consumes:** `lgSplitFactoryItems().cnc`, `lgFinishPlan` action 'cnc'. **Produces:** `LG_TRACK.cnc` {idxsField:'cncArrivedIdxs', closedField:'cncClosedIdxs', flagField:'cncArrived', label:'CNC', color:'#7c3aed', idxsOf: CNC idxs, render: renderTriplexTab}; `LG_TRACK.chisum.idxsOf` excludes CNC idxs. `_advanceFromFactory(o, broken)` — the advance block extracted from confirmResetChisum, reused.

- [ ] Step 1: tests: order in chisum with items [8SCNC, 8 שקוף chisum] → chisum card shows 1 item, CNC section (under triplex tab, own border, title "CNC") shows 1 with "בחוץ N ימים" (from cncSentAt, fallback updatedAt); chisum finish with chisum item marked → order stays in chisum, NO brokenChisum written for the CNC idx; "✓ חזר" on the CNC item when chisum part already closed → order advances (stage done) and ready message queued; order with only CNC → absent from chisum tab; station patch contains cncSentAt when CNC present (unit test on extracted patch builder or grep-level assertion). Existing test-chisum-tab-triplex, test-broken-redo, test-broken-chisum pass.
- [ ] Steps 2–4: fail → implement → pass.
- [ ] Step 5: commit.

### Task 4: Delivery tab readability

**Files:** workday.html `_stageTabHTML` / `_renderStageTab` (:3203-3300). firebase-db.js: `lgQtyByGlass(items, skuMap) -> [{label, qty}]` (label via lgGlassLabelOf, fallback item.name; qty = Number(item.quantity)||1), sorted by qty desc. Test: extend `scripts/test-paint-cnc-routing.js` + `scripts/test-delivery-tab.js` (jsdom).

- [ ] Step 1: tests: grand line "N יחידות" = sum of quantities across tab (Avivi excluded as today) + per-glass chips; each order row shows sketchName/orderNum big, "N יחידות", per-glass breakdown, sizes `w×h ×q`; "🖼 סקיצה" button loads sketch only on click; qty "" counts 1.
- [ ] Steps 2–4. Step 5: commit.

### Task 5: OptyWay switch for paint + CNC

**Files:** new `paint-cnc-opty.js` (pure): `lgOptyPaintCncRows(batches, orders, jobs, kind, now) -> {inSystem:[...], optyOnly:[{row, mismatch:bool}]}` — rows from batches of last 14 days with `row.paint` (kind 'paint') or `row.cnc` (kind 'cnc'); linked = some order item whose `_lgMissKey(item, jobs)` === row.key; linked item is paint/CNC → skip (shown in system section); linked but item kind differs → optyOnly with mismatch true; unlinked → optyOnly. workday.html: switch (3 buttons, default "רק במערכת", saved in localStorage `lgPcView`) atop paint tab and CNC section; opty section dashed border `2px dashed #94a3b8`, title "רק באופטי־ווי", rows client/name/size/qty/report no, buttons "נשלח"/"חזר" → `meta/optyPaintCnc/<key>`. workday loads opty-report.js if not loaded, reads `meta/optyRepBatches` + optyJobs once on opening. Test: `scripts/test-paint-cnc-opty.js`.

- [ ] Step 1: tests for lgOptyPaintCncRows: unlinked paint row → optyOnly; linked to 6CC item → not in optyOnly; linked to plain 8 שקוף item → optyOnly mismatch; batch older than 14 days ignored; cnc kind filters cnc rows.
- [ ] Steps 2–4. Step 5: commit.

### Task 6: Verify + release

- [ ] Run all touched tests + `node scripts/test-opty-report.js`.
- [ ] Render workday with fake data in browser (preview) for paint tab, triplex tab CNC section, delivery tab; screenshot to Ben.
- [ ] Ben's go → push HEAD:main; mark Agan delivery is by code (3150).
