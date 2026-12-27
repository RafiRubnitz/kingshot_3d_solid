// =========================================================================
// 11c. FX — impact "juice": shockwave rings, additive flash balls and a
// reusable flash light. Visual only; nothing here touches gameplay.
// =========================================================================
class FX {
  constructor(engine) {
    this.e = engine;
    this.items = [];
    this.ringGeo = new THREE.RingGeometry(0.72, 1, 48);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ballGeo = new THREE.SphereGeometry(1, 16, 10);
    this.mats = {};
    // one permanent light that pulses at big impacts (adding lights at runtime would recompile shaders)
    this.light = new THREE.PointLight('#ffb35c', 0, 30, 2);
    this.light.position.set(0, -50, 0);
    engine.sceneMgr.scene.add(this.light);
    this.lightT = 0; this.lightMax = 0.001;
  }

  mat(hex, additive) {
    const key = hex + (additive ? '+' : '');
    if (!this.mats[key]) {
      this.mats[key] = new THREE.MeshBasicMaterial({
        color: hex, transparent: true, opacity: 1, depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
      });
    }
    return this.mats[key].clone();   // own opacity per effect
  }

  // Perf: finished rings and flash balls wait in a pool (per kind + colour) and are reused, their own material
  // clone reset to opacity 1 as a new clone has, instead of a new Mesh + material clone per effect. ?fxpool=0 = old.
  take(kind, hex, additive) {
    const pool = FX.POOL && this.pool && this.pool[kind + hex + (additive ? '+' : '')];
    const m = pool && pool.pop();
    if (!m) return new THREE.Mesh(kind === 'ring' ? this.ringGeo : this.ballGeo, this.mat(hex, additive));
    m.material.opacity = 1;
    return m;
  }

  ring(x, y, z, radius, hex = '#fde68a', life = 0.45) {
    const m = this.take('ring', hex, false);
    m.position.set(x, y + 0.15, z);
    m.scale.setScalar(0.2);
    this.e.sceneMgr.scene.add(m);
    this.items.push({ m, kind: 'ring', r: radius, life, max: life, pk: 'ring' + hex });
  }

  ball(x, y, z, radius, hex = '#fff1c1', life = 0.28) {
    const m = this.take('ball', hex, true);
    m.position.set(x, y, z);
    m.scale.setScalar(radius * 0.3);
    this.e.sceneMgr.scene.add(m);
    this.items.push({ m, kind: 'ball', r: radius, life, max: life, pk: 'ball' + hex + '+' });
  }

  pulse(x, y, z, power = 1, hex = '#ffb35c') {
    this.light.color.set(hex);
    this.light.position.set(x, y + 2.5, z);
    this.lightMax = 6 * power; this.lightT = 0.35;
  }

  // ready-made combos
  explosion(x, y, z, radius) {
    this.ball(x, y + 0.8, z, radius * 0.55, '#fff3c4', 0.3);
    this.ring(x, y, z, radius * 1.15, '#ff9a3c', 0.55);
    this.ring(x, y, z, radius * 0.7, '#ffe08a', 0.4);
    this.pulse(x, y, z, 1.4);
    this.e.sceneMgr.shake = Math.max(this.e.sceneMgr.shake || 0, 1.0);
  }

  kill(x, y, z, big, reward) {
    this.ring(x, y, z, big ? 3.2 : 1.6, big ? '#f87171' : '#fde68a', 0.32);
    this.ball(x, y + 0.9, z, big ? 1.6 : 0.8, '#ffe4c4', 0.18);
    if (reward > 0) this.e.spawnFloat(x, y + 2.2, z, `\u200E+${reward}`, '#fde047', big ? 20 : 14);
    if (big) { this.pulse(x, y, z, 1, '#fca5a5'); this.e.sceneMgr.shake = Math.max(this.e.sceneMgr.shake || 0, 0.5); }
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      const t = 1 - Math.max(0, it.life) / it.max;          // 0..1
      const ease = 1 - Math.pow(1 - t, 3);
      if (it.kind === 'ring') it.m.scale.setScalar(0.2 + it.r * ease);
      else it.m.scale.setScalar(it.r * (0.3 + 0.7 * ease));
      it.m.material.opacity = (1 - t) * (it.kind === 'ring' ? 0.9 : 0.75);
      if (it.life <= 0) {
        this.e.sceneMgr.scene.remove(it.m);
        const pool = FX.POOL ? ((this.pool || (this.pool = {}))[it.pk] || (this.pool[it.pk] = [])) : null;
        if (pool && pool.length < 64) pool.push(it.m); else it.m.material.dispose();
        this.items.splice(i, 1);
      }
    }
    if (this.lightT > 0) {
      this.lightT -= dt;
      this.light.intensity = Math.max(0, this.lightT / 0.35) * this.lightMax;
    } else if (this.light.intensity) this.light.intensity = 0;
  }
}
FX.POOL = new URLSearchParams(location.search).get('fxpool') !== '0';
