// Sapper last dash (Milestone 5: each enemy asks for a different answer).
// A sapper walks with a small lit fuse. Once it has covered DASH_AT of the road it lights the fuse
// for real and sprints at SPEED_MULT toward the castle: a bright spark over its head, a smoke-and-ember trail,
// a hiss, and the first time in a game a banner. Frost slows a dashing sapper and the king's freeze stops it
// as usual, so the answer is "kill sappers early, or keep a tower / the king / the freeze near the gate".
// Patches GameEngine after load; numbers in GameConfig.SAPPER_DASH.
(function () {
  if (typeof GameEngine === 'undefined') return;
  const C = GameConfig.SAPPER_DASH = Object.assign({ DASH_AT: 0.7, SPEED_MULT: 1.45, TAU: 0.3, LEAN_MAX: 0.26 }, GameConfig.SAPPER_DASH || {});
  // Real sprint physics (?sapphys=0 = old instant jump): a runner can't change speed in zero time.
  // The fuse lights, the legs push, and speed rises like a body pushed against growing drag:
  //   v(t) = v0 + (v1 - v0)(1 - e^(-t/TAU))   (a = (v1 - v0)/TAU · e^(-t/TAU))
  // The body leans so the ground force points through its centre of mass: tan θ = a / g
  // (forward while it speeds up, back when frost or the freeze brakes it). a is measured from the real
  // ground speed (what the engine moved it), so slows and thaws lean too. Sparks from the fuse fly ballistic.
  const PHYS = !/[?&]sapphys=0\b/.test(location.search);

  let sparkTex = null;
  function sparkTexture() {
    if (sparkTex) return sparkTex;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,230,1)'); r.addColorStop(0.25, 'rgba(255,200,80,0.95)');
    r.addColorStop(0.55, 'rgba(255,110,20,0.45)'); r.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    sparkTex = new THREE.CanvasTexture(c);
    return sparkTex;
  }
  function addSpark(e) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTexture(), color: 0xffffff, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending }));
    s.renderOrder = 5;
    e.mesh.add(s);
    e._spark = s;
  }

  const G = GameConfig.GRAVITY || 115;
  const sparks = [];
  function physStep(eng, e, dt, frozen) {
    if (!(dt > 0)) return;
    if (e._dash && e._v0) {          // speed ramp toward the sprint speed (gameplay: same top speed, ~TAU·Δv less road)
      e._dashT += dt;
      e.speed = e._v0 * (1 + (C.SPEED_MULT - 1) * (1 - Math.exp(-e._dashT / C.TAU)));
    }
    // ground speed from how far the engine really moved it; acceleration low-passed (body can't snap)
    const v = e._lastDist == null ? 0 : (e.dist - e._lastDist) / dt;
    e._lastDist = e.dist;
    if (e._vPrev == null) { e._vPrev = v; e._acc = 0; return; }
    const aRaw = Math.max(-60, Math.min(60, (v - e._vPrev) / dt));
    e._vPrev = v;
    e._acc += (aRaw - e._acc) * (1 - Math.exp(-dt / 0.1));
    const lean = Math.max(-C.LEAN_MAX, Math.min(C.LEAN_MAX, Math.atan(e._acc / G)));
    if (e.mesh.rotation.order !== 'YXZ') e.mesh.rotation.order = 'YXZ';   // pitch about the body's own side axis
    e._lean = (e._lean || 0) + (lean - (e._lean || 0)) * (1 - Math.exp(-dt / 0.06));
    e.mesh.rotation.x = e._lean;
    // fuse sparks: thrown from the fuse tip with the body's own velocity, then only gravity + light drag
    if (e._dash && !frozen && e._spark) {
      e._sp = (e._sp || 0) - dt;
      while (e._sp <= 0) {
        e._sp += 0.035;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTexture(), color: 0xffd27a, transparent: true,
          depthWrite: false, blending: THREE.AdditiveBlending }));
        const fwdx = Math.sin(e.mesh.rotation.y), fwdz = Math.cos(e.mesh.rotation.y);
        sp.position.set(e.x + fwdx * 0.25, e.y + 2.15, e.z + fwdz * 0.25);
        sp.scale.setScalar(0.22);
        const ang = Math.random() * Math.PI * 2, up = 9 + Math.random() * 9, side = 4 + Math.random() * 5;
        const vx = fwdx * v, vz = fwdz * v;
        sparks.push({ s: sp, vx: vx + Math.cos(ang) * side, vy: up, vz: vz + Math.sin(ang) * side, t: 0, life: 0.35 + Math.random() * 0.25, y0: e.y });
        eng.sceneMgr.scene.add(sp);
      }
    }
  }
  function stepSparks(eng, dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]; p.t += dt;
      const k = Math.exp(-1.2 * dt);                 // light linear drag
      p.vx *= k; p.vz *= k; p.vy = p.vy * k - G * dt;
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
      if (p.s.position.y < p.y0 + 0.05) { p.s.position.y = p.y0 + 0.05; p.vy = -p.vy * 0.3; p.vx *= 0.6; p.vz *= 0.6; }
      const f = 1 - p.t / p.life;
      p.s.material.opacity = Math.max(0, f);
      p.s.scale.setScalar(0.22 * (0.4 + 0.6 * Math.max(0, f)));
      if (f <= 0) { eng.sceneMgr.scene.remove(p.s); p.s.material.dispose(); sparks.splice(i, 1); }
    }
  }

  const update = GameEngine.prototype.update;
  GameEngine.prototype.update = function (dt) {
    update.call(this, dt);
    if (sparks.length && this.sceneMgr) stepSparks(this, dt);
    if (!this.enemies || this.state !== 'playing') return;
    const len = this.worldMap.totalLen, t = this.globalTime || 0;
    for (const e of this.enemies) {
      if (e.type !== 'sapper' || e.dead) continue;
      if (!e._spark) addSpark(e);
      const vs = (GameConfig.ENEMY_VISUAL_SCALE || 1);
      const s = e._spark, frozen = e.freezeTimer > 0;
      if (!e._dash && e.dist >= len * C.DASH_AT) {
        e._dash = true;
        if (PHYS) { e._v0 = e.speed; e._dashT = 0; } else e.speed *= C.SPEED_MULT;
        if (e.anim && e.anim.walk) e.anim.stride = (e.anim.stride || 4.1) * 0.85;   // faster legs, not only faster feet
        this.audio.playTone(1400, 300, 0.35, 'sawtooth', 0.03);
        this.spawnParticles(e.x, e.y + 2.2, e.z, '#fbbf24', 8, 5);
        if (!this._sapperDashTold) {
          this._sapperDashTold = true;
          this.showBanner('🧨 חבלן הצית את הפתיל ורץ לשער! עצור אותו מוקדם, או עם כפור, הקפאה או המלך', 3.2);
        }
      }
      if (PHYS) physStep(this, e, dt, frozen);
      // spark: small and steady while walking, big and flickering while dashing, dim while frozen
      const base = e._dash ? 1.15 : 0.55;
      const flick = frozen ? 0.6 : (0.8 + Math.sin(t * 31 + e.wobble) * 0.2 + Math.random() * 0.15);
      s.scale.setScalar(base * flick / vs);
      s.position.set(0, (e._dash ? 2.15 : 1.95) / vs, 0.25 / vs);
      if (e._dash && !frozen) {
        e._trail = (e._trail || 0) - dt;
        if (e._trail <= 0) {
          e._trail = 0.09;
          this.spawnParticles(e.x, e.y + 2.0, e.z, Math.random() < 0.5 ? '#fb923c' : '#78716c', 1, 1.6);
        }
      }
    }
  };
})();
