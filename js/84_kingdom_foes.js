// =========================================================================
// 84. THE CREATURES ON THE FIELD (2027-01-01): registers a kingdom's creatures as enemy types and draws them.
// One InstancedMesh per body part per creature type: a hundred chickens cost a dozen draw calls. Every frame the joints are
// posed by Clay.pose (js/81) and written as plain matrices, so no custom shaders and no downloads.
// The engine keeps its own view of an enemy (an empty group it moves, tilts and removes); the painter here just follows it,
// so stagger, ice, death push and everything else the game does to a body keeps working.
// Loaded before js/12_engine.js, which registers the map while it starts. Powers are in js/85.
// =========================================================================
const KFoes = (() => {
  const sets = {}, live = [], M16 = new THREE.Matrix4(), C = new THREE.Color(); let layer = null;
  class Crowd {                                             // all creatures that share one figure
    constructor(fig) { this.fig = fig; this.cap = 0; this.m = []; this.geos = fig.parts.map(p => KLand.geo(p.k)); this.list = []; }
    grow(n) { const cap = Math.max(16, Math.ceil(n * 1.5)); this.m.forEach(m => { layer.remove(m); m.dispose && m.dispose(); }); this.m = this.geos.map(g => { const m = new THREE.InstancedMesh(g, KFoes.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.userData.noBatch = true; m.count = 0; layer.add(m); return m; }); this.cap = cap; }
  }
  const B = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, s: 1, sq: 1 }, ONE = new Float32Array(16), G = new THREE.Matrix4(), E = new THREE.Matrix4();
  const api = { mat: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72 }), crowds: sets };
  // kingdom -> enemy types
  api.register = function (K) {
    for (const t of K.T.units.concat([K.T.boss])) {
      const fig = Clay.of(t.f, t.boss), c = KW.C[t.f.id], scale = t.tall / fig.h; t.fig = fig; t.scale = scale;
      let pic = null; const def = { name: (t.young ? 'גורי ' : '') + (t.boss ? KW.one(t.f.id) : c.hp), role: t.pw.map(p => KW.T[p] && KW.T[p].ht).filter(Boolean).join(', '), hp: t.hp, speed: t.speed, dmg: t.dmg, reward: t.reward, radius: t.radius, scale: t.tall / 2.19, isBoss: t.boss, explodeOnHitCastle: t.pw.includes('boom'), clay: t,
        get portrait() { return pic || (pic = Clay.portrait(t.f, t.boss).toDataURL()); },
        buildModel() { const g = new THREE.Group(), v = GameConfig.ENEMY_VISUAL_SCALE || 1; g.scale.setScalar(scale / v); const b = { g, t, fig, ph: Math.random() * 6.28, t0: Math.random() * 9, tint: null, sq: 1, e: null }; g.userData.clay = b; live.push(b); return { group: g, parts: {}, anim: null }; } };
      if (!EnemyRegistry.has || !EnemyRegistry.has(t.key)) EnemyRegistry.register(t.key, def);
    }
  };
  // who: { g: group the engine moves, ph: walking phase, sq: squash, tint, air } ; called once per drawn frame
  api.draw = function (eng, time) {
    layer = eng.entityLayer; for (const k in sets) sets[k].list.length = 0; let w = 0;
    for (const b of live) { if (b.e && !b.g.parent && b.e.dead) continue; live[w++] = b; if (!b.g.parent || !b.g.visible) continue; (sets[b.fig.key] || (sets[b.fig.key] = new Crowd(b.fig))).list.push(b); } live.length = w;
    for (const k in sets) {
      const s = sets[k], n = s.list.length; if (!n && !s.m.length) continue; if (n > s.cap) s.grow(n); const P = s.fig.parts;
      for (let j = 0; j < n; j++) {
        const b = s.list[j], g = b.g, e = b.e, fly = b.t.air && !(e && e.dead) ? { w: s.fig.w } : null; g.updateMatrix(); G.copy(g.matrix); B.x = 0; B.y = s.fig.hover ? Math.sin(time * 2.4 + b.ph) * 0.07 : 0; B.z = 0; B.yaw = 0; B.pitch = fly ? 0.12 : 0; B.roll = 0; B.s = 1; B.sq = b.sq; Clay.aim(B);
        const ph = e ? e.wobble / Math.max(0.55, b.t.scale * 0.8) + b.ph : b.ph, flash = e && !e.dead && e.hitFlash > 0;
        if (flash) C.setRGB(2.3, 2.1, 1.9); else if (e && !e.dead && e.freezeTimer > 0) C.setRGB(0.6, 0.95, 1.5); else if (e && !e.dead && e.slowTimer > 0) C.setRGB(0.72, 0.95, 1.25); else if (b.tint) C.setRGB(b.tint[0], b.tint[1], b.tint[2]); else C.setRGB(1, 1, 1);
        for (let i = 0; i < P.length; i++) { Clay.pose(P[i], B, ph, time + b.t0, fly, ONE, 0); E.fromArray(ONE); M16.multiplyMatrices(G, E); const a = s.m[i].instanceMatrix.array; for (let q = 0; q < 16; q++) a[j * 16 + q] = M16.elements[q]; const c = s.m[i].instanceColor.array; c[j * 3] = C.r; c[j * 3 + 1] = C.g; c[j * 3 + 2] = C.b; }
      }
      for (const m of s.m) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; if (m.parent !== layer) layer.add(m); }
    }
  };
  api.live = live; api.reset = () => { live.length = 0; for (const k in sets) { sets[k].m.forEach(m => m.parent && m.parent.remove(m)); sets[k].m = []; sets[k].cap = 0; } };
  Kingdom.onMake = api.register; return api;
})();
