// ═══════════════════════════════════════════════════════════════════
//  "חסרה תמונה" בתור הסקיצות (אגן ברזל, בן 6/12).
//  הודעה עסקית "הפירוט מצורף בתמונה" — וואטסאפ לא העביר את התמונה.
//  בכרטיס: 🔄 נסה למשוך שוב (השרת מנסה שוב את כל הדרכים) ו-📷 צרף תמונה
//  (צילום מסך מהטלפון). שניהם מחליפים את הסקיצה בתמונה, בשרת
//  (wa-inbound-drain: tpl-retry / tpl-attach). הדף לא כותב למסד בעצמו.
// ═══════════════════════════════════════════════════════════════════
(function () {
  let busy = false;

  //  צילום מסך של טבלת מידות — צריך להישאר קריא: עד 1800 פיקסלים, JPEG 0.85
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const rd = new FileReader();
      rd.onerror = () => reject(new Error('הקובץ לא נקרא'));
      rd.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('הקובץ אינו תמונה'));
        img.onload = () => {
          const k = Math.min(1, 1800 / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
          g.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.85));
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }

  async function post(body) {
    const res = await _lgAuthPost('/api/wa-inbound-drain', body);
    const d = await res.json().catch(() => ({}));
    return res.ok && d.ok ? { ok: true } : { ok: false, msg: d.message || d.error || ('HTTP ' + res.status) };
  }

  function setBusy(box, on, text) {
    busy = on;
    box.querySelectorAll('button').forEach(b => { b.disabled = on; });
    const s = box.querySelector('.sqt-st'); if (s) s.textContent = text || '';
  }

  window.sqTplShow = function (o) {
    const box = document.getElementById('sqTplWrap');
    if (!box) return;
    if (!o || !o.waMissingImage) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = `<div class="sqt-t">⚠️ חסרה תמונה — וואטסאפ לא העביר את התמונה של ההודעה</div>
      <div class="sqt-b">
        <button type="button" class="sqt-btn" data-sqt="retry">🔄 נסה שוב</button>
        <label class="sqt-btn sqt-main">📷 צרף תמונה<input type="file" accept="image/*" hidden data-sqt="file"></label>
      </div>
      <div class="sqt-st" role="status"></div>`;
    const id = String(o.id);
    box.querySelector('[data-sqt="retry"]').onclick = async () => {
      if (busy) return;
      setBusy(box, true, 'מנסה למשוך…');
      try {
        const r = await post({ action: 'tpl-retry', orderId: id });
        setBusy(box, false, r.ok ? '' : r.msg);
        if (r.ok) showToast('✓ התמונה נמשכה והוכנסה לסקיצה');
      } catch (e) { setBusy(box, false, 'שגיאה: ' + ((e && e.message) || e)); }
    };
    box.querySelector('[data-sqt="file"]').onchange = async ev => {
      const f = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (!f || busy) return;
      setBusy(box, true, 'מעלה…');
      try {
        const r = await post({ action: 'tpl-attach', orderId: id, dataUrl: await shrink(f) });
        setBusy(box, false, r.ok ? '' : r.msg);
        if (r.ok) showToast('✓ התמונה צורפה לסקיצה');
      } catch (e) { setBusy(box, false, 'שגיאה: ' + ((e && e.message) || e)); }
    };
  };

  const css = document.createElement('style');
  css.textContent = `
#sqTplWrap{margin:0 14px 12px;padding:12px;border:1px solid rgba(224,180,0,.45);background:rgba(224,180,0,.10);border-radius:10px;}
#sqTplWrap .sqt-t{font-size:14px;font-weight:700;margin-bottom:10px;line-height:1.4;}
#sqTplWrap .sqt-b{display:flex;gap:8px;flex-wrap:wrap;}
#sqTplWrap .sqt-btn{flex:1 1 140px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:6px;
  border-radius:10px;border:1px solid rgba(0,0,0,.15);background:#fff;color:#1a1714;font:700 15px Heebo,sans-serif;cursor:pointer;padding:0 12px;}
#sqTplWrap .sqt-main{background:#b8922a;border-color:#b8922a;color:#1a1714;}
#sqTplWrap .sqt-btn:disabled{opacity:.5;}
#sqTplWrap .sqt-st{font-size:13px;margin-top:8px;color:#c0392b;min-height:0;}
#sqTplWrap .sqt-st:empty{display:none;}`;
  document.head.appendChild(css);
})();
