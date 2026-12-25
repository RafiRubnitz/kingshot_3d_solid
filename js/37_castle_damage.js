// =========================================================================
// 37. CASTLE DAMAGE LOOK — the castle shows how hurt it is. Every hit on the
// gate throws a dust and stone puff; below 75% castle life a fire breaks out
// on the walls with a smoke column, a second below 50%, a third below 25%
// (darker smoke, sparks). A new game clears it. Visual only: wraps
// GameEngine.update and only reads castleHp. ?castlefx=0 turns it off.
// Physics (?castlephys=0 = old fake drift): gate sparks and stone chips are
// ballistic under the world gravity (launched with v = sqrt(2 g h) for a real
// peak height, bounce off the ground); the gate dust is a momentum puff that
// relaxes to the still air (tau 0.35 s) and settles slowly; fire smoke is a
// buoyant plume: buoyancy b = g*dT/T that fades as the hot gas mixes
// (e^(-t/1.2 s)), drag toward the breeze, and it widens as it rises (real
// plumes spread ~0.12 per unit of height); embers are carried by that plume
// minus their own terminal fall speed, so they rise, top out and sink.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]castlefx=0/.test(location.search)) return;
  const P = GameEngine.prototype;
  const origUpdate = P.update;
  const low = /[?&]q=low/.test(location.search);
  const SMOKE_MAX = low ? 26 : 56, SPARK_MAX = low ? 12 : 28;
  const PHYS = !/[?&]castlephys=0/.test(location.search);
  const G = () => (GameConfig.GRAVITY || 115);
  const BREEZE = { x: 0.6, z: 0.05 };      // the old fixed drift, now the air the smoke relaxes to
  const B0 = 14, TCOOL = 1.2, TAU_PLUME = 0.55, TAU_PUFF = 0.35, SPREAD = 0.24;  // plume peaks ~4 u/s at 0.9 s, smoke rises ~9.5 units in 3.2 s
  // plume rise speed after age t (exact for dv/dt = b(t) - v/tau, v(0)=0)
  function plumeW(t) {
    const a = 1 / TAU_PLUME, c = 1 / TCOOL;
    return B0 * (Math.exp(-c * t) - Math.exp(-a * t)) / (a - c);
  }
  // fire spots on the castle, as angle (0 = toward the camera, +z) and height share of the top
  const SPOTS = [[0.55, 0.82], [-0.9, 0.7], [2.4, 0.9]];

  let tex = null;
  function puffTex() {
    if (tex) return tex;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    tex = new THREE.CanvasTexture(c); return tex;
  }
  let ftex = null;
  function flameTex() {   // teardrop: round bottom, pointed top
    if (ftex) return ftex;
    const c = document.createElement('canvas'); c.width = 32; c.height = 64;
    const g = c.getContext('2d');
    for (let y = 0; y < 64; y++) {
      const t = y / 63, w = 15 * Math.sin(Math.PI * Math.pow(t, 0.75)) * (t > 0.5 ? 1 : 1);
      const gr = g.createLinearGradient(16 - w, 0, 16 + w, 0);
      const al = Math.min(1, t * 1.6);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${al})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(16 - w, y, 2 * w, 1);
    }
    ftex = new THREE.CanvasTexture(c); return ftex;
  }
  function sprite(hex, add, flame) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flame ? flameTex() : puffTex(), color: hex, transparent: true,
      depthWrite: false, opacity: 0, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.visible = false; return s;
  }

  function CastleFx(engine) {
    this.e = engine; this.root = new THREE.Group(); this.root.name = 'castleFx';
    engine.sceneMgr.scene.add(this.root);
    this.smoke = []; this.sparks = []; this.fires = [];
    for (let i = 0; i < SMOKE_MAX; i++) { const s = sprite('#4a4440', false); this.root.add(s); this.smoke.push({ s, life: 0 }); }
    for (let i = 0; i < SPARK_MAX; i++) { const s = sprite('#ffb347', true); this.root.add(s); this.sparks.push({ s, life: 0 }); }
    for (let i = 0; i < SPOTS.length; i++) {
      const f = { on: 0, flames: [], acc: Math.random(), x: 0, y: 0, z: 0 };
      for (let j = 0; j < 3; j++) { const s = sprite(['#ff6a10', '#ff9a2a', '#fff0a0'][j], true, true); this.root.add(s); f.flames.push(s); }
      this.fires.push(f);
    }
    this.lastHp = null; this.box = null; this.boxT = 0; this.t = 0;
  }

  CastleFx.prototype.measure = function () {
    const c = WorldLayout.castle, wm = this.e.worldMap;
    let top = 9, rad = 5, cx = c.x, cz = c.z, base = wm && wm.getHeightAt ? wm.getHeightAt(c.x, c.z) : 0;
    const g = wm && wm.castleParts && wm.castleParts.group;
    if (g) {
      const b = new THREE.Box3().setFromObject(g);
      if (isFinite(b.max.y) && b.max.y > b.min.y) {
        top = b.max.y; base = b.min.y; cx = (b.min.x + b.max.x) / 2; cz = (b.min.z + b.max.z) / 2;
        rad = Math.max(2, Math.min(b.max.x - b.min.x, b.max.z - b.min.z) * 0.36);
      }
    }
    this.box = { top, base, rad, cx, cz };
    // put the fires on the castle's real roofs: cast rays down over a grid, keep the hits in the upper
    // part of the castle, then pick 3 spread-out spots, front side (toward the camera, +z) first
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), hits = [];
    if (g) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      const x = cx + i * rad * 0.2, z = cz + j * rad * 0.2;
      ray.set(new THREE.Vector3(x, top + 4, z), down);
      const h = ray.intersectObject(g, true)[0];
      if (h && h.point.y > base + (top - base) * 0.35) hits.push({ x, z, y: h.point.y, s: j + h.point.y / (top - base) * 2 });
    }
    hits.sort((p, q) => q.s - p.s);
    const pick = [];
    for (const h of hits) { if (pick.every(p => Math.hypot(p.x - h.x, p.z - h.z) > rad * 0.45)) pick.push(h); if (pick.length === 3) break; }
    this.fires.forEach((f, i) => {
      const h = pick[i], [a, hh] = SPOTS[i];
      if (h) { f.x = h.x; f.z = h.z; f.y = h.y; }
      else { f.x = cx + Math.sin(a) * rad * 0.3; f.z = cz + Math.cos(a) * rad * 0.3; f.y = base + (top - base) * hh * 0.6; }
    });
  };



  // The 81-ray roof scan is costly (a periodic frame hitch). Re-run it only when the castle could have
  // moved or changed: same castle spot, ground height and every part's geometry + world matrix = same result.
  // ?castlecache=0 = old (scan every 2 s).
  const CASTLE_CACHE = !/[?&]castlecache=0/.test(location.search);
  CastleFx.prototype.measureIfChanged = function () {
    if (!CASTLE_CACHE) { this.measure(); return; }
    const c = WorldLayout.castle, wm = this.e.worldMap;
    const g = wm && wm.castleParts && wm.castleParts.group;
    let sig = c.x + ',' + c.z + ',' + (wm && wm.getHeightAt ? wm.getHeightAt(c.x, c.z) : 0) + '|' + (g ? g.id : 'none');
    if (g) {
      g.updateWorldMatrix(true, true);
      g.traverse(o => {
        sig += ';' + o.id + ':' + (o.geometry ? o.geometry.id : '') + ':' + (o.visible ? 1 : 0);
        const m = o.matrixWorld.elements; for (let k = 0; k < 16; k++) sig += ',' + m[k];
      });
    }
    if (this.box && sig === this._sig) return;
    this._sig = sig; this.measure();
  };

  CastleFx.prototype.emit = function (pool, x, y, z, o) {
    const p = pool.find(q => q.life <= 0); if (!p) return;
    p.x = x; p.y = y; p.z = z; p.vx = o.vx; p.vy = o.vy; p.vz = o.vz; p.life = p.max = o.life;
    p.size0 = o.size0; p.size1 = o.size1; p.op = o.op; p.grav = o.grav || 0;
    p.kind = PHYS ? (o.kind || '') : ''; p.y0 = y; p.vt = o.vt || 0; p.age = 0; p.floor = o.floor;
    p.s.material.color.set(o.hex); p.s.visible = true;
  };

  CastleFx.prototype.hit = function (amount) {
    const b = this.box; if (!b) return;
    const gx = b.cx, gz = b.cz + b.rad * 1.15, gy = b.base + 1.2;
    const n = Math.min(12, 5 + Math.round(amount / 6));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 3;
      this.emit(this.smoke, gx + Math.cos(a) * 0.8, gy, gz + Math.sin(a) * 0.5,
        { vx: Math.cos(a) * s * (PHYS ? 2.2 : 1), vy: (1.5 + Math.random() * 2.5) * (PHYS ? 1.8 : 1), vz: (Math.sin(a) * s * 0.6 + 1) * (PHYS ? 2.2 : 1),
          life: 0.9 + Math.random() * 0.5, size0: 1.2, size1: 3.4, op: 0.75, hex: '#9c8a6e', grav: -1.5, kind: 'puff' });
    }
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      if (PHYS) {   // real ejecta: pick a peak height 0.6-2 units and a 1.5-4 unit range, solve for the launch
        const h = 0.6 + Math.random() * 1.4, vy = Math.sqrt(2 * G() * h), T = 2 * vy / G();
        const R = 1.5 + Math.random() * 2.5, vh = R / T;
        this.emit(this.sparks, gx, gy + 0.6, gz,
          { vx: Math.cos(a) * vh, vy, vz: Math.abs(Math.sin(a)) * vh, life: 0.5 + Math.random() * 0.3,
            size0: 0.35, size1: 0.15, op: 1, hex: '#ffd08a', kind: 'ball', floor: b.base + 0.1 });
        continue;
      }
      this.emit(this.sparks, gx, gy + 0.6, gz,
        { vx: Math.cos(a) * 4, vy: 4 + Math.random() * 3, vz: Math.sin(a) * 3 + 1.5,
          life: 0.5, size0: 0.35, size1: 0.15, op: 1, hex: '#ffd08a', grav: 14 });
    }
  };

  CastleFx.prototype.reset = function () {
    this.fires.forEach(f => { f.on = 0; f.flames.forEach(s => { s.visible = false; }); });
    this.smoke.forEach(p => { p.life = 0; p.s.visible = false; });
    this.sparks.forEach(p => { p.life = 0; p.s.visible = false; });
  };

  CastleFx.prototype.step = function (dt) {
    const e = this.e; this.t += dt;
    const max = e.castleMaxHp || GameConfig.CASTLE_BASE_HP, hp = Math.max(0, e.castleHp);
    if (this.lastHp == null || hp > this.lastHp + 0.5) { if (this.lastHp != null) this.reset(); this.lastHp = hp; }
    this.boxT -= dt;
    if (!this.box || this.boxT <= 0) { this.measureIfChanged(); this.boxT = 2; }
    if (hp < this.lastHp - 0.01) this.hit(this.lastHp - hp);
    this.lastHp = hp;

    const frac = hp / max, want = frac < 0.25 ? 3 : frac < 0.5 ? 2 : frac < 0.75 ? 1 : 0;
    const heavy = frac < 0.25;
    this.fires.forEach((f, i) => {
      f.on = Math.max(0, Math.min(1, f.on + (i < want ? dt * 0.8 : -dt * 0.6)));
      const vis = f.on > 0.01;
      f.flames.forEach((s, j) => {
        s.visible = vis; if (!vis) return;
        const fl = 0.75 + 0.25 * Math.sin(this.t * (13 + j * 5) + i * 2 + j) + 0.12 * Math.sin(this.t * 31 + j);
        const sz = [1.25, 0.95, 0.55][j] * (0.5 + 0.5 * f.on) * fl * (heavy ? 1.3 : 1);
        s.scale.set(sz, sz * 2.0, 1);
        s.position.set(f.x + Math.sin(this.t * 7 + j) * 0.08, f.y + sz * 0.85, f.z + 0.15);
        s.material.opacity = f.on * [0.85, 0.9, 1][j];
      });
      if (!vis) return;
      f.acc += dt * (heavy ? 7 : 5) * f.on;
      while (f.acc >= 1) {
        f.acc -= 1;
        this.emit(this.smoke, f.x + (Math.random() - 0.5) * 0.6, f.y + 1.6, f.z + (Math.random() - 0.5) * 0.6,
          { vx: 0.6 + Math.random() * 0.5, vy: 2.6 + Math.random() * 1.2, vz: -0.2 + Math.random() * 0.4,
            life: 2.6 + Math.random() * 1.2, size0: 1.0, size1: heavy ? 5.2 : 4.2, op: heavy ? 0.8 : 0.7,
            hex: heavy ? '#3a3433' : '#7a716a', kind: 'plume' });
        if (Math.random() < (heavy ? 0.7 : 0.35))
          this.emit(this.sparks, f.x, f.y + 0.8, f.z,
            { vx: (Math.random() - 0.5) * 1.5, vy: 3 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 1.5,
              life: PHYS ? 2.2 + Math.random() * 1.2 : 0.9 + Math.random() * 0.5, size0: 0.28, size1: 0.08, op: 1, hex: '#ff9a3c', grav: -0.5,
              kind: 'ember', vt: 0.8 + Math.random() * 1.7, floor: f.y });
      }
    });

    const upd = (pool, fadeIn) => pool.forEach(p => {
      if (p.life <= 0) return;
      p.life -= dt;
      if (p.life <= 0) { p.s.visible = false; return; }
      const k = 1 - p.life / p.max;
      p.age += dt;
      if (p.kind === 'ball') {          // free flight: exact under constant g, bounce once or twice, then rest
        p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt - 0.5 * G() * dt * dt; p.vy -= G() * dt;
        if (p.y < p.floor) { p.y = p.floor; p.vy = Math.abs(p.vy) > 3 ? -p.vy * 0.3 : 0; p.vx *= 0.55; p.vz *= 0.55; }
      } else if (p.kind === 'puff' || p.kind === 'plume' || p.kind === 'ember') {
        const tau = p.kind === 'puff' ? TAU_PUFF : p.kind === 'plume' ? TAU_PLUME : 0.02;
        const r = Math.exp(-dt / tau);
        // air the particle relaxes to: still near the gate, breeze up on the walls
        const ux = p.kind === 'puff' ? 0 : BREEZE.x, uz = p.kind === 'puff' ? 0 : BREEZE.z;
        p.vx = ux + (p.vx - ux) * r; p.vz = uz + (p.vz - uz) * r;
        if (p.kind === 'puff') p.vy = -0.4 + (p.vy + 0.4) * r;          // dust settles at ~0.4 u/s
        else if (p.kind === 'plume') p.vy = plumeW(p.age) + 2.6 * Math.exp(-p.age / TAU_PLUME); // leaves the flames at ~3 u/s
        else p.vy = plumeW(p.age) - p.vt;                                 // ember: plume speed minus its own fall speed
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.floor != null && p.y < p.floor) { p.y = p.floor; p.life = Math.min(p.life, 0.15); }
      } else {
        p.vy -= p.grav * dt; p.vx *= 1 - dt * 0.3; p.vz *= 1 - dt * 0.3;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
      let sz = p.size0 + (p.size1 - p.size0) * k;
      if (p.kind === 'plume') sz = Math.min(p.size1 * 1.3, Math.max(p.size0, p.size0 + SPREAD * Math.max(0, p.y - p.y0)));
      p.s.scale.set(sz, sz, 1); p.s.position.set(p.x, p.y, p.z);
      p.s.material.opacity = p.op * Math.min(1, fadeIn ? k * 6 : 1) * (1 - k);
    });
    upd(this.smoke, true); upd(this.sparks, false);
  };

  P.update = function (dt) {
    const r = origUpdate.apply(this, arguments);
    try {
      if (!this.castleFx && this.sceneMgr && this.sceneMgr.scene) this.castleFx = new CastleFx(this);
      if (this.castleFx) this.castleFx.step(Math.min(0.1, dt || 0));
    } catch (err) { if (!this._castleFxErr) { this._castleFxErr = 1; console.warn('castle fx', err); } }
    return r;
  };
})();
