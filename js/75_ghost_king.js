// =========================================================================
// 75. GHOST KING: records the king's run and plays another run back beside him (data format in js/74).
// Visual only: the ghost shoots nothing, pays nothing and touches no gameplay dice. `?ghost=0` = off.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof Ghost === 'undefined' || !Ghost.ON || !Score.ON) return;
  const P = GameEngine.prototype;
  const fresh = () => ({ p: [], b: [], m: [] });

  // ---- recording ----
  function record(eng, dt) {
    const R = eng.run; if (!R || R.day === null || R.ended || eng.endlessMode) return;
    if (!R.rec) { R.rec = []; for (let i = 0; i < eng.waveIndex; i++) R.rec.push(fresh()); }
    const i = eng.waveIndex; if (i > 8) return;
    if (R.rec.length <= i) { while (R.rec.length <= i) R.rec.push(fresh()); eng._gT = 0; }
    const w = R.rec[i], t = eng._gT = (eng._gT || 0) + dt;
    while (w.p.length / 2 <= t * Ghost.HZ && w.p.length < 2400) w.p.push(Ghost.enc(eng.king.x), Ghost.enc(eng.king.z));
    const lv = eng._gLv || (eng._gLv = []);
    eng.pads.forEach((p, k) => { if (lv[k] !== undefined && p.level > lv[k]) w.b.push([Math.round(t * 10) / 10, k, p.level]); lv[k] = p.level; });
  }
  const baseCast = AbilitySystem.prototype.castMeteorAt;
  AbilitySystem.prototype.castMeteorAt = function (x, z) {
    const ok = baseCast.apply(this, arguments), e = this.engine, R = e.run;
    if (ok && R && R.rec && R.rec[e.waveIndex]) R.rec[e.waveIndex].m.push([Math.round((e._gT || 0) * 10) / 10, Math.round(x), Math.round(z)]);
    return ok;
  };

  // ---- playback ----
  const G = { root: null, mixer: null, run: null, idle: null, w: 0, x: null, z: 0, face: 0, wave: -1, t: 0, bi: 0, mi: 0, tag: null, busy: false };
  function build(eng) {
    if (G.root) return G.root;
    const entry = ModelLibrary.cache && ModelLibrary.cache.get('king_kk');
    if (!entry || (!entry.scene && !entry.failed)) return null;
    const root = new THREE.Group(), mat = sk => new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.55, roughness: 0.6, transparent: true, opacity: 0.5, skinning: sk });
    if (entry.scene && THREE.SkeletonUtils && (entry.animations || []).length) {
      const m = THREE.SkeletonUtils.clone(entry.scene), box = new THREE.Box3().setFromObject(entry.scene);
      m.scale.setScalar(2.3 / Math.max(0.01, box.max.y - box.min.y));
      const mats = [mat(false), mat(true)];
      m.traverse(o => { if (o.isMesh) { o.material = mats[o.isSkinnedMesh ? 1 : 0]; o.castShadow = o.receiveShadow = false; o.frustumCulled = false; o.raycast = () => {}; o.renderOrder = 3; } });
      G.mixer = new THREE.AnimationMixer(m);
      const clip = n => entry.animations.find(a => a.name === n);
      G.idle = G.mixer.clipAction(clip('Idle')); G.run = G.mixer.clipAction(clip('Run')); G.idle.play(); G.run.play(); G.run.setEffectiveWeight(0);
      root.add(m);
    } else { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 2.2, 8), mat(false)); c.position.y = 1.1; root.add(c); }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.05, 28), new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12; ring.raycast = () => {}; root.add(ring);
    G.root = root; return root;
  }
  function tag(eng) {
    if (!G.tag || !G.tag.isConnected) { G.tag = document.createElement('div'); G.tag.className = 'ghost-tag'; eng.labelsLayer.appendChild(G.tag); }
    return G.tag;
  }
  function hide() { if (G.root && G.root.parent) G.root.parent.remove(G.root); if (G.tag) G.tag.style.display = 'none'; G.x = null; G.wave = -1; }

  function playback(eng, dt) {
    const D = Ghost.data;
    if (!D || !eng.run || eng.run.official || eng.run.ended || eng.endlessMode || eng.state !== 'playing') { if (G.x !== null) hide(); return; }
    const w = D[eng.waveIndex];
    if (!w || !w.p.length) { if (G.x !== null) hide(); return; }
    const root = build(eng); if (!root) return;
    if (root.parent !== eng.sceneMgr.scene) eng.sceneMgr.scene.add(root);
    if (G.wave !== eng.waveIndex) { G.wave = eng.waveIndex; G.t = 0; G.bi = 0; G.mi = 0; }
    G.t += dt;
    const n = w.p.length / 2, f = Math.min(n - 1, G.t * Ghost.HZ), i = Math.floor(f), j = Math.min(n - 1, i + 1), k = f - i;
    const x = Ghost.dec(w.p[2 * i]) * (1 - k) + Ghost.dec(w.p[2 * j]) * k, z = Ghost.dec(w.p[2 * i + 1]) * (1 - k) + Ghost.dec(w.p[2 * j + 1]) * k;
    if (G.x === null) { G.x = x; G.z = z; }
    const s = Math.min(1, dt * 10), dx = (x - G.x) * s, dz = (z - G.z) * s, sp = Math.hypot(dx, dz) / Math.max(dt, 0.001);
    G.x += dx; G.z += dz;
    if (sp > 1.5) G.face = Math.atan2(dx, dz);
    root.position.set(G.x, eng.worldMap.getHeightAt(G.x, G.z), G.z);
    root.rotation.y += Math.atan2(Math.sin(G.face - root.rotation.y), Math.cos(G.face - root.rotation.y)) * Math.min(1, dt * 12);
    if (G.mixer) { G.w += ((sp > 2 ? 1 : 0) - G.w) * Math.min(1, dt * 8); G.run.setEffectiveWeight(G.w); G.idle.setEffectiveWeight(1 - G.w); G.mixer.update(dt); }
    while (G.bi < w.b.length && w.b[G.bi][0] <= G.t) {
      const [, pi, lv] = w.b[G.bi++], pad = eng.pads[pi]; if (!pad) continue;
      eng.fx.ring(pad.x, pad.y + 0.3, pad.z, 3.4, '#7dd3fc', 0.9);
      eng.spawnFloat(pad.x, pad.y + 3.4, pad.z, `${Ghost.name}: רמה ${lv}`, '#7dd3fc', 14);
    }
    while (G.mi < w.m.length && w.m[G.mi][0] <= G.t) { const [, mx, mz] = w.m[G.mi++]; eng.fx.ring(mx, eng.worldMap.getHeightAt(mx, mz) + 0.2, mz, GameConfig.ABILITIES.meteor.radius, '#7dd3fc', 0.9); }
    const el = tag(eng), sc = eng.projectToScreen(G.x, root.position.y + 3.1, G.z), on = sc.inFront && sc.x > -40 && sc.x < eng.wrap.clientWidth + 40;
    el.style.display = on ? '' : 'none';
    if (on) { if (el.textContent !== '👻 ' + Ghost.name) el.textContent = '👻 ' + Ghost.name; el.style.transform = `translate(${sc.x.toFixed(1)}px,${sc.y.toFixed(1)}px) translate(-50%,-50%)`; }
  }

  const baseUpdate = P.update;
  P.update = function (dt) { const r = baseUpdate.apply(this, arguments); if (this.state === 'playing') record(this, dt); playback(this, dt); return r; };
  const baseReset = P.resetGame;
  P.resetGame = function () { hide(); this._gT = 0; this._gLv = null; return baseReset.apply(this, arguments); };
})();
