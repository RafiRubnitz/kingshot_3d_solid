// =========================================================================
// 77. PHONE CAMERA (2026-12-29): a phone held upright saw a strip about 24 units wide, a quarter of what a computer
// shows, so the fight was nearly always off screen. The camera now stands further back on a tall screen (it still
// follows only the king), and two fingers pinch to zoom, remembered on the device. `?phonecam=0` = old.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || /[?&]phonecam=0\b/.test(location.search)) return;
  const wrap = document.getElementById('game-wrap'); if (!wrap) return;
  const MIN = 0.65, MAX = 1.8, KEY = 'kingshot_zoom', tall = () => window.innerHeight > window.innerWidth * 1.2;
  const saved = () => { try { const v = parseFloat(localStorage.getItem(KEY)); return v >= MIN && v <= MAX ? v : null; } catch (_) { return null; } };
  const P = GameEngine.prototype, base = P.update;
  let eng = null, pts = new Map(), d0 = 0, z0 = 1;
  P.update = function (dt) {
    if (!eng) { eng = this; const z = saved(), s = this.sceneMgr; if (tall()) { s.zoom = z || 1.4; } }
    return base.apply(this, arguments);
  };
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  wrap.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || e.target.closest('button, .overlay, #minimap-wrap')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && eng) { d0 = dist(); z0 = eng.sceneMgr.zoom; eng.input.ptr.active = false; }      // the walk stops while pinching
  });
  window.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 2 && d0 > 20 && eng) { eng.input.ptr.active = false; eng.sceneMgr.zoom = Math.max(MIN, Math.min(MAX, z0 * d0 / Math.max(20, dist()))); }
  });
  const up = e => { if (pts.delete(e.pointerId) && d0 && pts.size < 2) { d0 = 0; try { localStorage.setItem(KEY, eng.sceneMgr.zoom.toFixed(2)); } catch (_) {} } };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
})();
