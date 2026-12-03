// תצוגה מלאה של סקיצה עם הגדלה (בן, 3/12: "לראות את הסקיצות יותר בגדול").
// לחיצה על הסקיצה בתור → מסך מלא בגובה המסך. לחיצה על התמונה = הגדלה פי 2.5 בנקודה,
// לחיצה נוספת = חזרה. גלגלת = הגדלה/הקטנה. גרירה = הזזה. ✕ / Esc / לחיצה על הרקע = סגירה.
(function () {
  function open(src) {
    if (!src) return;
    var ov = document.createElement('div');
    ov.className = 'lgz-ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', 'סקיצה במסך מלא');
    ov.innerHTML = '<div class="lgz-stage"><img class="lgz-img" alt="סקיצה במסך מלא"></div>' +
      '<div class="lgz-bar"><button type="button" class="lgz-b" data-z="-1" aria-label="הקטן">−</button>' +
      '<button type="button" class="lgz-b" data-z="0">מלא</button>' +
      '<button type="button" class="lgz-b" data-z="1" aria-label="הגדל">+</button>' +
      '<button type="button" class="lgz-b lgz-x" aria-label="סגור">✕ סגור</button></div>';
    var stage = ov.querySelector('.lgz-stage'), img = ov.querySelector('.lgz-img');
    var z = 1, tx = 0, ty = 0, drag = null, moved = false;
    function apply() { img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + z + ')'; img.style.cursor = z > 1 ? 'grab' : 'zoom-in'; }
    function zoomAt(nz, cx, cy) {
      nz = Math.max(1, Math.min(6, nz));
      var r = stage.getBoundingClientRect(), ox = cx - r.left - r.width / 2, oy = cy - r.top - r.height / 2;
      tx = ox - (ox - tx) * nz / z; ty = oy - (oy - ty) * nz / z; z = nz;
      if (z === 1) { tx = 0; ty = 0; }
      apply();
    }
    function center() { var r = stage.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
    function close() { document.removeEventListener('keydown', key); ov.remove(); }
    function key(e) { if (e.key === 'Escape') close(); }
    img.onload = apply;
    img.src = src;
    stage.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(z * (e.deltaY < 0 ? 1.25 : 0.8), e.clientX, e.clientY); }, { passive: false });
    img.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, tx: tx, ty: ty }; moved = false; img.setPointerCapture(e.pointerId); e.preventDefault(); });
    img.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      if (moved && z > 1) { tx = drag.tx + dx; ty = drag.ty + dy; apply(); }
    });
    img.addEventListener('pointerup', function (e) {
      var d = drag; drag = null;
      if (!d || moved) return;
      if (z > 1) zoomAt(1, e.clientX, e.clientY); else zoomAt(2.5, e.clientX, e.clientY);
    });
    stage.addEventListener('click', function (e) { if (e.target === stage) close(); });
    ov.querySelector('.lgz-bar').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('lgz-x')) return close();
      var c = center(), d = Number(b.dataset.z);
      if (d === 0) zoomAt(1, c[0], c[1]); else zoomAt(z * (d > 0 ? 1.5 : 1 / 1.5), c[0], c[1]);
    });
    document.addEventListener('keydown', key);
    document.body.appendChild(ov);
  }
  window.lgSketchZoom = open;

  var css = document.createElement('style');
  css.textContent =
    '.lgz-ov{position:fixed;inset:0;z-index:2000;background:rgba(20,18,16,.94);display:flex;flex-direction:column;}' +
    '.lgz-stage{flex:1;min-height:0;overflow:hidden;display:flex;align-items:center;justify-content:center;touch-action:none;}' +
    '.lgz-img{max-width:100%;max-height:100%;object-fit:contain;background:#fff;transform-origin:center center;user-select:none;-webkit-user-drag:none;transition:transform 120ms ease;}' +
    '.lgz-bar{display:flex;gap:10px;justify-content:center;padding:10px 16px calc(10px + env(safe-area-inset-bottom));background:#1a1714;}' +
    '.lgz-b{min-width:52px;min-height:44px;padding:0 14px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#2a2622;color:#f7f4ef;font:700 18px Heebo,Arial,sans-serif;cursor:pointer;}' +
    '.lgz-x{background:#b8922a;color:#1a1714;border-color:#b8922a;}' +
    '#sqImg{cursor:zoom-in;}';
  document.head.appendChild(css);

  // התור: לחיצה על הסקיצה (או על צרופה שמוצגת במקומה — אותו img)
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t && t.id === 'sqImg' && t.src) open(t.currentSrc || t.src);
  });
})();
