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

  P.wcLaunch = function (x, y, z, delay) {
    this.wcRockets.push({ x, y, z, vy: 15 + Math.random() * 4, t: -delay,
      fuse: 0.75 + Math.random() * 0.3, hex: COLORS[(Math.random() * COLORS.length) | 0], mesh: null });
  };

  P.wcBurst = function (r) {
    const n = low ? 14 : 26;
    const hex2 = COLORS[(Math.random() * COLORS.length) | 0];
    for (let i = 0; i < n; i++) {
      // even spread on a sphere, a bit flattened so it reads from the top-down camera
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = 7 + Math.random() * 3;
      const k = Math.sqrt(1 - u * u);
      const m = new THREE.Mesh(sparkGeo, mat(i % 3 ? r.hex : hex2).clone());
      m.position.set(r.x, r.y, r.z);
      this.sceneMgr.scene.add(m);
      this.wcSparks.push({ m, vx: Math.cos(a) * k * s, vy: u * s * 0.7 + 2, vz: Math.sin(a) * k * s, life: 1.1, max: 1.1 });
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
      r.y += r.vy * dt; r.vy -= 6 * dt;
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
      s.vy -= 7 * dt; s.vx *= 0.97; s.vz *= 0.97;
      s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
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
