// =========================================================================
// 33. IMPACT FX — big hits leave a mark. Cannon, mortar and catapult shells
// and the meteor now throw dirt and stone chunks that fly real ballistic ejecta
// arcs under GameConfig.GRAVITY and bounce/slide on the terrain with restitution and friction,
// puff brown smoke that rises and spreads, and burn a dark scorch mark that
// fades over a few seconds. Frost shells crack into ice shards and leave a
// pale frost patch instead. Visual only: wraps GameEngine.splashDamage and
// FX.explosion after they run, never changes damage, targets or timing.
// Pools are fixed size (no allocation per hit). ?impact=0 turns it off.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof FX === 'undefined') return;
  if (/[?&]impact=0/.test(location.search)) return;
  const low = /[?&]q=low/.test(location.search);
  const N_DEB = low ? 70 : 150, N_SMOKE = low ? 18 : 36, N_MARK = low ? 10 : 22;
  // Draw only up to the highest live debris slot, and skip the mesh (main + shadow pass) when none
  // is live: dead slots sit at y -99 with scale 0.001, so they never showed a pixel. ?impcnt=0 = old.
  const CNT = !/[?&]impcnt=0/.test(location.search);

  function radialTex(stops, size) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(s => gr.addColorStop(s[0], s[1]));
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return g;
  }
  function scorchTex(frost) {
    const S = 128;
    const g = radialTex(frost
      ? [[0, 'rgba(235,250,255,0.95)'], [0.45, 'rgba(190,232,255,0.75)'], [0.8, 'rgba(160,215,245,0.3)'], [1, 'rgba(160,215,245,0)']]
      : [[0, 'rgba(18,10,6,0.92)'], [0.35, 'rgba(32,20,12,0.8)'], [0.7, 'rgba(60,40,24,0.35)'], [1, 'rgba(60,40,24,0)']], S);
    // ragged splatter so it does not read as a perfect disc
    let seed = frost ? 7 : 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) {
      const a = rnd() * 6.283, r = S * (0.22 + rnd() * 0.24), s = 2 + rnd() * 7;
      g.fillStyle = frost ? 'rgba(225,245,255,0.7)' : 'rgba(25,15,8,0.7)';
      g.beginPath(); g.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, s, 0, 6.283); g.fill();
    }
    if (frost) { // crack lines
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.5;
      for (let i = 0; i < 9; i++) {
        let x = S / 2, y = S / 2, a = rnd() * 6.283; g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 4; k++) { a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * 11; y += Math.sin(a) * 11; g.lineTo(x, y); }
        g.stroke();
      }
    } else { // glowing embers in the middle
      for (let i = 0; i < 10; i++) {
        const a = rnd() * 6.283, r = S * rnd() * 0.18;
        g.fillStyle = 'rgba(255,120,40,0.55)';
        g.beginPath(); g.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, 1.5 + rnd() * 2.5, 0, 6.283); g.fill();
      }
    }
    const t = new THREE.CanvasTexture(g.canvas); return t;
  }

  class ImpactFX {
    constructor(engine) {
      this.e = engine; const scene = engine.sceneMgr.scene;
      this.dummy = new THREE.Object3D();
      // debris: one instanced mesh, per-instance colour
      const dg = new THREE.DodecahedronGeometry(0.22, 0);
      this.deb = new THREE.InstancedMesh(dg, new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, flatShading: true }), N_DEB);
      this.deb.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.deb.castShadow = !low; this.deb.frustumCulled = false; this.deb.raycast = () => {};
      this.debS = [];
      const col = new THREE.Color();
      for (let i = 0; i < N_DEB; i++) {
        this.debS.push({ life: 0, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, gy: 0, rx: 0, ry: 0, sp: 0, s: 1 });
        this.dummy.position.set(0, -99, 0); this.dummy.scale.setScalar(0.001); this.dummy.updateMatrix();
        this.deb.setMatrixAt(i, this.dummy.matrix); this.deb.setColorAt(i, col.set('#6b5440'));
      }
      scene.add(this.deb); this.debNext = 0;
      // smoke: sprite pool
      const sg = radialTex([[0, 'rgba(255,255,255,0.9)'], [0.5, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']], 64);
      const smokeTex = new THREE.CanvasTexture(sg.canvas);
      this.smoke = [];
      for (let i = 0; i < N_SMOKE; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0, color: '#7a6a5a' }));
        sp.visible = false; sp.raycast = () => {}; scene.add(sp);
        this.smoke.push({ sp, life: 0, max: 1, vx: 0, vy: 0, vz: 0, s0: 1, s1: 3, op: 0.6 });
      }
      this.smokeNext = 0;
      // scorch / frost marks on the ground
      const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
      this.texBurn = scorchTex(false); this.texFrost = scorchTex(true);
      this.marks = [];
      for (let i = 0; i < N_MARK; i++) {
        const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: this.texBurn, transparent: true, depthWrite: false, opacity: 0,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        m.visible = false; m.renderOrder = 1; m.raycast = () => {}; scene.add(m);
        this.marks.push({ m, life: 0, max: 1 });
      }
      this.markNext = 0;
    }

    groundY(x, z) { const w = this.e.worldMap; return w && w.getHeightAt ? w.getHeightAt(x, z) : 0; }

    hit(x, z, radius, kind) { // kind: 'shell' | 'frost' | 'meteor'
      const gy = this.groundY(x, z);
      const frost = kind === 'frost', big = kind === 'meteor';
      // ground mark
      const mk = this.marks[this.markNext++ % N_MARK];
      mk.m.material.map = frost ? this.texFrost : this.texBurn;
      mk.m.position.set(x, gy + 0.06, z); mk.m.rotation.y = Math.random() * 6.283;
      const ms = radius * (big ? 2.1 : 1.5) * (0.9 + Math.random() * 0.2); mk.m.scale.set(ms, 1, ms);
      mk.max = mk.life = big ? 9 : frost ? 3.5 : 6; mk.m.visible = true; mk.m.material.opacity = 0.9;
      // debris
      const n = big ? (low ? 14 : 26) : (low ? 5 : 9);
      const col = new THREE.Color();
      const pal = frost ? ['#e8f7ff', '#bfe6ff', '#9fd4f5'] : ['#5c4632', '#7a5e42', '#8d8170', '#4a3a2a', '#a08c74'];
      // Real ejecta: each chunk leaves the crater rim on a cone 35-60 deg above the ground (crater
      // ejecta fly at ~45 deg), with the launch speed that lifts it to a peak height h under the
      // world gravity: v0 = sqrt(2 g h) / sin(elev). Bigger blasts (more energy) throw higher.
      const G = GameConfig.GRAVITY || 115;
      for (let i = 0; i < n; i++) {
        const k = this.debNext++ % N_DEB, d = this.debS[k];
        const a = Math.random() * 6.283, el = (35 + Math.random() * 25) * Math.PI / 180;
        const h = (big ? 2.4 : 1.3) * (0.4 + Math.random() * 0.8) * Math.min(1.4, Math.max(0.7, radius / 3.5));
        const v0 = Math.sqrt(2 * G * h) / Math.sin(el), vh = v0 * Math.cos(el);
        d.x = x + Math.cos(a) * 0.3; d.z = z + Math.sin(a) * 0.3; d.y = gy + 0.3; d.gy = gy;
        d.vx = Math.cos(a) * vh; d.vz = Math.sin(a) * vh; d.vy = v0 * Math.sin(el);
        d.rx = Math.random() * 6; d.ry = Math.random() * 6; d.sp = 6 + Math.random() * 10;
        d.s = (big ? 1.4 : 0.9) * (0.5 + Math.random() * 0.9) * (frost ? 0.8 : 1);
        d.life = d.max = 1.1 + Math.random() * 0.6; d.bounce = 0; d.rest = false;
        d.e = frost ? 0.2 : 0.35;          // coefficient of restitution (ice shatters, stone bounces a bit)
        d.mu = frost ? 0.15 : 0.6;         // Coulomb friction with the ground
        this.deb.setColorAt(k, col.set(pal[(Math.random() * pal.length) | 0]));
      }
      if (this.deb.instanceColor) this.deb.instanceColor.needsUpdate = true;
      // smoke
      const ns = big ? (low ? 6 : 10) : frost ? 2 : (low ? 2 : 4);
      for (let i = 0; i < ns; i++) {
        const s = this.smoke[this.smokeNext++ % N_SMOKE];
        const a = Math.random() * 6.283, r = Math.random() * radius * 0.4;
        s.sp.position.set(x + Math.cos(a) * r, gy + 0.8, z + Math.sin(a) * r);
        s.vx = Math.cos(a) * 0.8; s.vz = Math.sin(a) * 0.8; s.vy = 1.4 + Math.random() * 1.2;
        s.s0 = radius * (big ? 0.5 : 0.45); s.s1 = radius * (big ? 1.5 : 1.15) * (0.8 + Math.random() * 0.4);
        s.max = s.life = (big ? 2.2 : 1.4) * (0.8 + Math.random() * 0.4);
        s.op = frost ? 0.45 : 0.62;
        s.sp.material.color.set(frost ? '#e6f6ff' : (Math.random() < 0.5 ? '#8f8070' : '#a89884'));
        s.sp.visible = true;
      }
    }

    // One chunk under real physics: world gravity, then on touching the terrain an impulse along the
    // local ground normal (restitution e) and Coulomb friction along the surface (the tangential
    // change is capped at mu * (1+e) * |normal speed|). Once slow it rolls: spin = speed / radius.
    // Visual only: chunks never touch enemies, damage or timing.
    stepChunk(d, dt) {
      const G = GameConfig.GRAVITY || 115, r = 0.22 * d.s;
      const sub = dt > 1 / 45 ? 2 : 1, h = dt / sub;
      for (let q = 0; q < sub; q++) {
        d.vy -= G * h; d.x += d.vx * h; d.y += d.vy * h; d.z += d.vz * h;
        const gy = this.groundY(d.x, d.z);
        if (d.y < gy + r) {
          // ground normal from the height field (central differences)
          const e2 = 0.5, hx = this.groundY(d.x + e2, d.z) - this.groundY(d.x - e2, d.z);
          const hz = this.groundY(d.x, d.z + e2) - this.groundY(d.x, d.z - e2);
          let nx = -hx / (2 * e2), ny = 1, nz = -hz / (2 * e2); const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
          d.y = gy + r;
          const vn = d.vx * nx + d.vy * ny + d.vz * nz;
          if (vn < 0) {
            let tx = d.vx - vn * nx, ty = d.vy - vn * ny, tz = d.vz - vn * nz;
            const vt = Math.hypot(tx, ty, tz), dvt = Math.min(vt, d.mu * (1 + d.e) * -vn);
            const keep = vt > 1e-6 ? (vt - dvt) / vt : 0;
            const bn = -vn * d.e < 1.2 ? 0 : -vn * d.e; // below ~1.2 u/s it stops hopping and slides
            d.vx = tx * keep + bn * nx; d.vy = ty * keep + bn * ny; d.vz = tz * keep + bn * nz;
            d.bounce++;
          }
          if (Math.hypot(d.vx, d.vz) < 0.15 && Math.abs(d.vy) < 1.2) { d.vx = d.vz = d.vy = 0; d.rest = true; }
          d.sp = Math.hypot(d.vx, d.vz) / Math.max(0.05, r); // rolling: omega = v / r
        }
      }
      d.rx += d.sp * dt; d.ry += d.sp * 0.7 * dt;
    }

    update(dt) {
      let any = false, top = -1;
      const D = this.dummy;
      for (let k = 0; k < N_DEB; k++) {
        const d = this.debS[k]; if (d.life <= 0) continue; any = true;
        d.life -= dt;
        if (!d.rest) this.stepChunk(d, dt);
        const shrink = d.life < 0.35 ? Math.max(0, d.life / 0.35) : 1;
        D.position.set(d.x, d.y, d.z); D.rotation.set(d.rx, d.ry, 0); D.scale.setScalar(Math.max(0.001, d.s * shrink));
        if (d.life <= 0) { D.position.y = -99; D.scale.setScalar(0.001); }
        D.updateMatrix(); this.deb.setMatrixAt(k, D.matrix);
        if (d.life > 0) top = k;
      }
      if (CNT) { this.deb.visible = top >= 0; this.deb.count = Math.max(1, top + 1); }
      if (any || this.debDirty) { this.deb.instanceMatrix.needsUpdate = true; this.debDirty = any; }
      for (const s of this.smoke) {
        if (s.life <= 0) continue;
        s.life -= dt; const t = 1 - Math.max(0, s.life) / s.max;
        s.sp.position.x += s.vx * dt; s.sp.position.y += s.vy * dt * (1 - t * 0.6); s.sp.position.z += s.vz * dt;
        const e = 1 - Math.pow(1 - t, 2); s.sp.scale.setScalar(s.s0 + (s.s1 - s.s0) * e);
        s.sp.material.opacity = s.op * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
        if (s.life <= 0) s.sp.visible = false;
      }
      for (const mk of this.marks) {
        if (mk.life <= 0) continue;
        mk.life -= dt; const t = 1 - Math.max(0, mk.life) / mk.max;
        mk.m.material.opacity = 0.9 * (t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4);
        if (mk.life <= 0) mk.m.visible = false;
      }
    }
  }

  function imp(fx) { return fx.__impact || (fx.__impact = new ImpactFX(fx.e)); }

  const origSplash = GameEngine.prototype.splashDamage;
  GameEngine.prototype.splashDamage = function (x, z, radius, dmg, slowDur) {
    const r = origSplash.apply(this, arguments);
    try { if (this.fx) imp(this.fx).hit(x, z, radius, slowDur ? 'frost' : 'shell'); } catch (err) { /* visual only */ }
    return r;
  };
  const origExpl = FX.prototype.explosion;
  FX.prototype.explosion = function (x, y, z, radius) {
    const r = origExpl.apply(this, arguments);
    try { imp(this).hit(x, z, radius, 'meteor'); } catch (err) { /* visual only */ }
    return r;
  };
  const origUpd = FX.prototype.update;
  FX.prototype.update = function (dt) {
    const r = origUpd.apply(this, arguments);
    if (this.__impact) this.__impact.update(dt);
    return r;
  };
  window.ImpactFX = ImpactFX;
})();
