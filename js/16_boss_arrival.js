// Boss arrival moment + off-screen boss pointer (Milestone 5 / art direction step 4).
// When a boss walks in: the screen edges go cold purple for ~3 s, the far haze turns lavender,
// a deep boom plays, the camera shakes and a banner names it. While a boss is alive and off screen,
// a red skull arrow at the screen edge points to it (the camera follows only the king).
// Visual only: no game numbers change. Patches GameEngine after all scripts have loaded.
(function () {
  const CFG = { overlayTime: 3.2, fogColor: '#bcb4c4', fogMix: 0.75, cooldown: 6 };

  const css = `
#boss-arrival-veil { position: absolute; inset: 0; pointer-events: none; z-index: 15; opacity: 0;
  background: radial-gradient(ellipse at center, rgba(70,30,120,0) 40%, rgba(60,24,110,0.32) 70%, rgba(28,8,58,0.66) 100%);
  transition: opacity 0.45s ease; }
#boss-arrival-veil.on { opacity: 1; }
#boss-pointer { position: absolute; left: 0; top: 0; width: 46px; height: 46px; margin: -23px 0 0 -23px;
  pointer-events: none; z-index: 14; display: none; }
#boss-pointer .bp-arrow { position: absolute; inset: 0; border-radius: 50%;
  background: radial-gradient(circle, rgba(185,28,28,0.95) 55%, rgba(127,29,29,0.0) 72%);
  box-shadow: 0 0 14px rgba(239,68,68,0.8); }
#boss-pointer .bp-tip { position: absolute; left: 50%; top: -9px; margin-left: -9px; width: 0; height: 0;
  border-left: 9px solid transparent; border-right: 9px solid transparent; border-bottom: 13px solid #fde047; }
#boss-pointer .bp-icon { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  font-size: 22px; line-height: 1; text-shadow: 0 1px 3px #000; }
#boss-pointer.pulse .bp-arrow { animation: bpPulse 0.7s ease-in-out infinite alternate; }
@keyframes bpPulse { from { transform: scale(0.9); } to { transform: scale(1.15); } }`;

  function install() {
    if (typeof GameEngine === 'undefined' || GameEngine.prototype.__bossArrival) return;
    GameEngine.prototype.__bossArrival = true;

    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    const origSpawn = GameEngine.prototype.spawnEnemy;
    GameEngine.prototype.spawnEnemy = function (type, ...rest) {
      const e = origSpawn.call(this, type, ...rest);
      if (e && e.def && e.def.isBoss && this.state === 'playing') bossArrives(this);
      return e;
    };

    const origUpdate = GameEngine.prototype.update;
    GameEngine.prototype.update = function (dt) {
      origUpdate.call(this, dt);
      tick(this, dt);
    };
  }

  function ui(engine) {
    if (engine.__bossUi) return engine.__bossUi;
    const host = engine.wrap || document.getElementById('canvas-host').parentElement || document.body;
    const veil = document.createElement('div');
    veil.id = 'boss-arrival-veil';
    const ptr = document.createElement('div');
    ptr.id = 'boss-pointer';
    ptr.innerHTML = '<div class="bp-rot" style="position:absolute;inset:0"><div class="bp-arrow"></div><div class="bp-tip"></div></div><div class="bp-icon">💀</div>';
    host.appendChild(veil);
    host.appendChild(ptr);
    engine.__bossUi = { veil, ptr, rot: ptr.querySelector('.bp-rot'), t: 0, cool: 0, baseFog: null, mix: 0 };
    return engine.__bossUi;
  }

  function bossArrives(engine) {
    const u = ui(engine);
    if (u.cool > 0) return;
    const alive = engine.enemies.filter(e => !e.dead && e.def && e.def.isBoss).length;
    u.t = CFG.overlayTime;
    u.cool = CFG.cooldown;
    u.veil.classList.add('on');
    engine.showBanner(alive > 1 ? `💀 ${alive} בוסים בדרך!` : '💀 הבוס הגיע!', 2.6);
    if (engine.sceneMgr) engine.sceneMgr.shake = Math.max(engine.sceneMgr.shake || 0, 1.1);
    if (engine.audio && engine.audio.play) {
      try { engine.audio.play('boom', 0.55); } catch (err) { /* sound is optional */ }
    }
  }

  function tick(engine, dt) {
    const u = engine.__bossUi;
    const scene = engine.sceneMgr && engine.sceneMgr.scene;
    if (u) {
      if (u.cool > 0) u.cool -= dt;
      if (u.t > 0) {
        u.t -= dt;
        if (u.t <= 0) u.veil.classList.remove('on');
      }
      // Far haze eases toward lavender during the arrival and back after.
      if (scene && scene.fog) {
        if (u.t > 0 && !u.baseFog) u.baseFog = scene.fog.color.clone();
        const target = u.t > 0 ? CFG.fogMix : 0;
        u.mix += (target - u.mix) * Math.min(1, dt * 2.5);
        if (u.baseFog) {
          scene.fog.color.copy(u.baseFog).lerp(new THREE.Color(CFG.fogColor), u.mix);
          if (u.t <= 0 && u.mix < 0.01) { scene.fog.color.copy(u.baseFog); u.baseFog = null; u.mix = 0; }
        }
      }
    }
    pointBoss(engine);
  }

  const PTR_CACHE = !/[?&]bpcache=0\b/.test(location.search);
  function pointBoss(engine) {
    // Perf: one pass, no filter() array per frame; pointer styles written only on change (?bpcache=0 = old).
    if (!PTR_CACHE) return pointBossOld(engine);
    const k = engine.king && engine.king.pos ? engine.king.pos : (engine.king || { x: 0, z: 0 });
    let b = null, best = Infinity;
    if (engine.state === 'playing') {
      for (const e of engine.enemies) {
        if (e.dead || !e.def || !e.def.isBoss) continue;
        // Nearest boss to the king (first wins ties, as before).
        const d = (e.x - (k.x || 0)) ** 2 + (e.z - (k.z || 0)) ** 2;
        if (b === null || d < best) { best = d; b = e; }
      }
    }
    if (!b && !engine.__bossUi) return;
    const u = ui(engine);
    if (!b) { setPtr(u, 'display', 'none'); return; }
    const W = engine.wrap.clientWidth, H = engine.wrap.clientHeight;
    const p = engine.projectToScreen(b.x, b.y + 2, b.z);
    let x = p.x, y = p.y;
    if (!p.inFront) { x = W - x; y = H - y; }
    const m = 34;
    const onScreen = p.inFront && x > m && x < W - m && y > m + 40 && y < H - m;
    if (onScreen) { setPtr(u, 'display', 'none'); return; }
    const cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy;
    const sx = (W / 2 - m) / Math.max(Math.abs(dx), 1e-3), sy = (H / 2 - m - 20) / Math.max(Math.abs(dy), 1e-3);
    const s = Math.min(sx, sy);
    setPtr(u, 'display', 'block');
    setPtr(u, 'transform', `translate(${cx + dx * s}px, ${cy + dy * s}px)`);
    const rot = `rotate(${Math.atan2(dy, dx) + Math.PI / 2}rad)`;
    if (u._rot !== rot) { u.rot.style.transform = rot; u._rot = rot; }
    const pulse = u.t > 0;
    if (u._pulse !== pulse) { u.ptr.classList.toggle('pulse', pulse); u._pulse = pulse; }
  }
  // Only this file writes the pointer, so the cached string is the live one.
  function setPtr(u, prop, v) {
    const c = u._ptr || (u._ptr = {});
    if (c[prop] !== v) { u.ptr.style[prop] = v; c[prop] = v; }
  }
  function pointBossOld(engine) {
    const bosses = engine.state === 'playing' ? engine.enemies.filter(e => !e.dead && e.def && e.def.isBoss) : [];
    if (!bosses.length && !engine.__bossUi) return;
    const u = ui(engine);
    if (!bosses.length) { u.ptr.style.display = 'none'; return; }
    // Nearest boss to the king.
    const k = engine.king && engine.king.pos ? engine.king.pos : (engine.king || { x: 0, z: 0 });
    let b = bosses[0], best = Infinity;
    for (const e of bosses) {
      const d = (e.x - (k.x || 0)) ** 2 + (e.z - (k.z || 0)) ** 2;
      if (d < best) { best = d; b = e; }
    }
    const W = engine.wrap.clientWidth, H = engine.wrap.clientHeight;
    const p = engine.projectToScreen(b.x, b.y + 2, b.z);
    let x = p.x, y = p.y;
    if (!p.inFront) { x = W - x; y = H - y; }
    const m = 34;
    const onScreen = p.inFront && x > m && x < W - m && y > m + 40 && y < H - m;
    if (onScreen) { u.ptr.style.display = 'none'; return; }
    const cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy;
    const sx = (W / 2 - m) / Math.max(Math.abs(dx), 1e-3), sy = (H / 2 - m - 20) / Math.max(Math.abs(dy), 1e-3);
    const s = Math.min(sx, sy);
    u.ptr.style.display = 'block';
    u.ptr.style.transform = `translate(${cx + dx * s}px, ${cy + dy * s}px)`;
    u.rot.style.transform = `rotate(${Math.atan2(dy, dx) + Math.PI / 2}rad)`;
    u.ptr.classList.toggle('pulse', u.t > 0);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})();
