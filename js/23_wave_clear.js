// =========================================================================
// 23. WAVE CLEAR MOMENT — when a wave is beaten: fireworks over the king,
// a short fanfare, and a grade for the wave ("perfect wave" when the castle
// took no damage). Visual/audio only: wraps GameEngine.update, never
// changes gold, damage or timing. ?fireworks=0 turns the fireworks off.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined') return;
  const P = GameEngine.prototype;
  const origUpdate = P.update;
  const off = /[?&]fireworks=0/.test(location.search);
  const low = /[?&]q=low/.test(location.search);
  const COLORS = ['#fde047', '#f97316', '#38bdf8', '#a3ff1a', '#f472b6', '#ffffff'];
  let sparkGeo = null; const sparkMats = {};

  function mat(hex) {
    return sparkMats[hex] || (sparkMats[hex] = new THREE.MeshBasicMaterial({
      color: hex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  }

  // Real physics (?fwphys=0 = old fake drift). One world gravity g; a rocket
  // burns its motor for tb seconds at net upward acceleration A, then coasts
  // to its apex, where the shell bursts (real shells are timed to the apex).
  // Given burst height H and time to apex T: vb = 2H/T, tb = T - vb/g, A = vb/tb.
  // Stars feel quadratic air drag, a = g - k|v|v: they fly out fast, slow
  // down within a few metres and sink at the terminal speed sqrt(g/k).
  const oldPhys = /[?&]fwphys=0/.test(location.search);
  const G = () => (typeof GameConfig !== 'undefined' && GameConfig.GRAVITY) || 115;
  const STAR_K = 0.4;            // drag per unit length: ~5 unit burst radius, 17 u/s terminal fall

  P.wcLaunch = function (x, y, z, delay) {
    const r = { x, y, z, vy: 15 + Math.random() * 4, t: -delay,
      fuse: 0.75 + Math.random() * 0.3, hex: COLORS[(Math.random() * COLORS.length) | 0], mesh: null };
    if (!oldPhys) {
      const g = G(), H = 14 + Math.random() * 2, T = 1.0 + Math.random() * 0.15;
      const vb = 2 * H / T, tb = Math.max(0.05, T - vb / g);
      r.vy = 0; r.acc = vb / tb + g; r.burn = tb; r.fuse = T;
    }
    this.wcRockets.push(r);
  };

  P.wcBurst = function (r) {
    const n = low ? 14 : 26;
    const hex2 = COLORS[(Math.random() * COLORS.length) | 0];
    for (let i = 0; i < n; i++) {
      // even spread on a sphere, a bit flattened so it reads from the top-down camera
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2,
        s = oldPhys ? 7 + Math.random() * 3 : 40 + Math.random() * 10;
      const k = Math.sqrt(1 - u * u);
      const m = new THREE.Mesh(sparkGeo, mat(i % 3 ? r.hex : hex2).clone());
      m.position.set(r.x, r.y, r.z);
      this.sceneMgr.scene.add(m);
      // real stars burst as a true sphere around the shell (old: flattened, +2 up)
      this.wcSparks.push(oldPhys
        ? { m, vx: Math.cos(a) * k * s, vy: u * s * 0.7 + 2, vz: Math.sin(a) * k * s, life: 1.1, max: 1.1 }
        : { m, vx: Math.cos(a) * k * s, vy: u * s, vz: Math.sin(a) * k * s, life: 0.85, max: 0.85 });
    }
    if (this.fx) { this.fx.ball(r.x, r.y, r.z, 2.2, r.hex, 0.25); this.fx.pulse(r.x, r.y - 2, r.z, 0.7, r.hex); }
    if (this.audio && this.audio.playTone) this.audio.playTone(300 + Math.random() * 200, 60, 0.35, 'sawtooth', 0.035);
  };

  P.wcFanfare = function () {
    const a = this.audio; if (!a || !a.playTone) return;
    [523, 659, 784, 1047].forEach((f, i) => a.playTone(f, f, i === 3 ? 0.45 : 0.14, 'triangle', 0.06, i * 0.12));
  };

  P.wcCelebrate = function (waveNo, hpLost, perfect) {
    const k = this.king;
    if (!off && k) {
      sparkGeo = sparkGeo || new THREE.SphereGeometry(0.22, 6, 4);
      const n = perfect ? 7 : 4;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = 6 + Math.random() * 5;
        this.wcLaunch(k.x + Math.cos(ang) * d, (k.y || 0) + 0.5, k.z + Math.sin(ang) * d, i * 0.22);
      }
    }
    this.wcFanfare();
    const msg = perfect ? `⭐ גל ${waveNo} מושלם! הטירה לא נפגעה`
      : `גל ${waveNo} נוצח · הטירה איבדה ${Math.round(hpLost)} חיים`;
    this.wcGradeT = 1.7; this.wcGradeMsg = msg;   // shown after the gold banner
  };

  P.wcStep = function (dt) {
    for (let i = this.wcRockets.length - 1; i >= 0; i--) {
      const r = this.wcRockets[i];
      r.t += dt;
      if (r.t < 0) continue;
      if (!r.mesh) {
        r.mesh = new THREE.Mesh(sparkGeo, mat('#fff7d6').clone());
        r.mesh.scale.setScalar(1.6);
        this.sceneMgr.scene.add(r.mesh);
      }
      if (oldPhys) { r.y += r.vy * dt; r.vy -= 6 * dt; }
      else {
        // exact over the step: thrust while the motor burns, free fall after
        const g = G(), t0 = r.t - dt, tb = r.burn;
        const a1 = Math.max(0, Math.min(tb, r.t) - Math.max(0, t0));   // burn time in this step
        const a2 = dt - a1, A = r.acc - g;
        r.y += r.vy * a1 + 0.5 * A * a1 * a1; r.vy += A * a1;
        r.y += r.vy * a2 - 0.5 * g * a2 * a2; r.vy -= g * a2;
      }
      r.mesh.position.set(r.x + Math.sin(r.t * 30) * 0.08, r.y, r.z);
      if (Math.random() < 0.6) this.spawnParticles(r.x, r.y - 0.3, r.z, '#ffd27a', 1, 1.5);
      if (r.t >= r.fuse) {
        this.sceneMgr.scene.remove(r.mesh); r.mesh.material.dispose();
        this.wcBurst(r);
        this.wcRockets.splice(i, 1);
      }
    }
    for (let i = this.wcSparks.length - 1; i >= 0; i--) {
      const s = this.wcSparks[i];
      s.life -= dt;
      if (oldPhys) {
        s.vy -= 7 * dt; s.vx *= 0.97; s.vz *= 0.97;
        s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
      } else {
        // quadratic drag, small substeps so it is stable and frame-rate independent
        const g = G(), n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
        for (let j = 0; j < n; j++) {
          const sp = Math.hypot(s.vx, s.vy, s.vz), d = 1 / (1 + STAR_K * sp * h);
          s.vy -= g * h;
          s.vx *= d; s.vy *= d; s.vz *= d;
          s.m.position.x += s.vx * h; s.m.position.y += s.vy * h; s.m.position.z += s.vz * h;
        }
      }
      const t = Math.max(0, s.life) / s.max;
      s.m.material.opacity = t;
      s.m.scale.setScalar(0.6 + t * 0.8);
      if (s.life <= 0) {
        this.sceneMgr.scene.remove(s.m); s.m.material.dispose();
        this.wcSparks.splice(i, 1);
      }
    }
    if (this.wcGradeT > 0) {
      this.wcGradeT -= dt;
      if (this.wcGradeT <= 0 && this.waveState === 'prep') this.showBanner(this.wcGradeMsg, 2.4);
    }
  };

  P.update = function (dt) {
    if (!this.wcSparks) { this.wcSparks = []; this.wcRockets = []; this.wcGradeT = 0; }
    const before = this.waveState, idx = this.waveIndex, hp = this.castleHp;
    const r = origUpdate.apply(this, arguments);
    // count only drops, so a castle upgrade's heal never hides damage
    if (before === 'active' && this.castleHp < hp) this.wcLost = (this.wcLost || 0) + (hp - this.castleHp);
    if (before === 'active' && this.waveState === 'prep' && this.waveIndex === idx + 1 && !this.endlessMode) {
      const lost = this.wcLost || 0;
      this.wcCelebrate(idx + 1, lost, lost < 0.5);
    }
    if (this.waveState !== 'active') this.wcLost = 0;
    if (dt > 0 && dt < 0.5) this.wcStep(dt);
    return r;
  };
})();
