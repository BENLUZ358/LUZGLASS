# הזנת פריטים מהירה בתור הסקיצות — תכנית

> For agentic workers: superpowers:executing-plans. Steps use `- [ ]`.

**Goal:** כפתורי מק"ט קבועים + מק"ט נשאר + רצף רוחב→גובה→הוסף, בטלפון ובמחשב.
**Architecture:** קובץ דף אחד `sq-quick-items.js` שעוטף את `iwAdd` ומוסיף שורת כפתורים; admin.html טוען אותו.
**Spec:** docs/superpowers/specs/2026-12-06-sq-quick-items-design.md

## Global Constraints
- כפתורים קבועים: `8SMH` ("8 שקוף"), `8CMH` ("8 קליר"); אחרונים: עד 3 מ-`lgSkuRecentList(skuCatalogMap)` בלי הקבועים.
- כפתורים 44px לפחות בטלפון (≤600px). עברית בלבד בטקסט.
- לא נוגעים ב-iwResolve / תמחור / lgMakeQuantityGroup / חשבשבת.

## Review Focus
1. הוספה שנכשלה (מידה שגויה) — המק"ט לא נמחק ולא "נאכל"; מה שהוקלד נשאר.
2. Enter ברוחב כשהבורר פתוח בשדה הקוד — לא מוסיף פעמיים.
3. מעבר בין הזמנות — המק"ט הנבחר נשאר ומוצג; כפתור צבוע תואם לשדה.
4. מק"ט שהוקלד ביד (לא מכפתור) — גם הוא נשאר אחרי הוספה.
5. כמות ששונתה — חוזרת ל-1 אחרי הוספה (כמו היום).

### Task 1: sq-quick-items.js
**Files:** Create `sq-quick-items.js`; Modify `admin.html` (תגית script אחרי sku-picker.js). Test: `scripts/test-sq-quick-items.js` (jsdom-free: מחקה DOM מינימלי) — או בדיקה בדפדפן מול admin.html עם הרתמה.
- [ ] כפתורים: `#sqQuickBar` לפני `.iw-input-row`; לחיצה → `iwCode.value=code; iwPreview(code); focus iwW`; הכפתור הפעיל = הקוד שבשדה.
- [ ] עטיפת `window.iwAdd`: שומר code, סופר `sqCurrentItems.length` לפני/אחרי; הצליח → מחזיר code, `iwPreview`, focus iwW, מצייר כפתורים מחדש.
- [ ] Enter ב-iwW → focus iwH; Enter ב-iwH → `iwAdd()`; `enterkeyhint` next/done.
- [ ] בדיקה ברוחב 390 בדפדפן: 3 שורות ברצף, מידה שגויה, מעבר הזמנה.
- [ ] Commit + push ל-main, בדיקה שהגרסה החיה עלתה.
