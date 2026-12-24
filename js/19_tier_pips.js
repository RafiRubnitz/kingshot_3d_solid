// 19. TOWER TIER PIPS — gold gems on the front edge of each built pad show its level (1–3).
// Visual only. Patches GameEngine.rebuildPadMesh after load; one shared geometry + 3 shared materials.
(function () {
  if (typeof GameEngine === 'undefined' || typeof THREE === 'undefined') return;
  const P = GameEngine.prototype;
  const origRebuild = P.rebuildPadMesh;
  let geo = null, matOn = null, matOff = null, matMax = null;
  function mats() {
    if (geo) return;
    geo = new THREE.OctahedronGeometry(0.34, 0);
    geo.scale(1, 1.35, 1);
    matOn = new THREE.MeshStandardMaterial({ color: '#f5c542', emissive: '#a86b00', emissiveIntensity: 0.55, metalness: 0.6, roughness: 0.3, flatShading: true });
    matMax = new THREE.MeshStandardMaterial({ color: '#ffe27a', emissive: '#ffb300', emissiveIntensity: 1.1, metalness: 0.5, roughness: 0.25, flatShading: true });
    matOff = new THREE.MeshStandardMaterial({ color: '#4b5563', emissive: '#000000', roughness: 0.8, flatShading: true });
  }
  P.rebuildPadMesh = function (pad) {
    origRebuild.call(this, pad);
    if (pad.pipGroup) { pad.group.remove(pad.pipGroup); pad.pipGroup = null; }
    if (pad.level <= 0 || pad.type === 'castle_upgrade' || !pad.maxLevel) return;
    mats();
    const g = new THREE.Group();
    const n = pad.maxLevel, gap = 0.95, full = pad.level >= n;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, i < pad.level ? (full ? matMax : matOn) : matOff);
      m.position.set((i - (n - 1) / 2) * gap, 0.62, 1.9);
      m.castShadow = false;
      m.userData.lit = i < pad.level;
      g.add(m);
    }
    g.userData.full = full;
    pad.group.add(g);
    pad.pipGroup = g;
    if (pad.level > 1) this.tierPipPop = Object.assign(this.tierPipPop || {}, { [pad.id]: 0.6 });
  };
  // spin the lit gems slowly; a short bounce right after an upgrade
  const origUpdate = P.update;
  if (typeof origUpdate === 'function') {
    P.update = function (dt) {
      const r = origUpdate.apply(this, arguments);
      const t = performance.now() / 1000, pops = this.tierPipPop || {};
      if (this.pads) for (const pad of this.pads) {
        const g = pad.pipGroup; if (!g) continue;
        const pop = pops[pad.id] || 0;
        if (pop > 0) pops[pad.id] = Math.max(0, pop - (dt || 0.016));
        // perf: plain loop, no closure made per pad per frame (same math, same order)
        const ch = g.children, full = g.userData.full;
        for (let i = 0; i < ch.length; i++) {
          const m = ch[i];
          if (!m.userData.lit) continue;
          m.rotation.y = t * 1.6 + i * 0.7;
          m.position.y = 0.62 + Math.sin(t * 3 + i) * 0.05 + pop * 0.9 * Math.sin((0.6 - pop) * 10);
          if (full) m.scale.setScalar(1 + 0.12 * Math.sin(t * 4 + i));
        }
      }
      return r;
    };
  }
})();
