// Tower roofs (art direction step 2b): every stone tower gets small corner turrets ("bartizans") hanging
// off its top rim, each with a conical roof in the tower's pennant colour (red pennant -> terracotta roof,
// blue pennant -> teal roof). They also make the level easier to read: level 1 has one turret, level 2 two,
// level 3 two taller ones with gold bands and a gold tip. They sit outside the rim, away from the flags and
// the weapon on top. Visual only. `?roofs=0` turns them off.
(() => {
  if (/[?&]roofs=0/.test(location.search)) return;
  if (typeof TowerRegistry === 'undefined' || typeof THREE === 'undefined') return;
  const std = (c, extra) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, metalness: 0, flatShading: true }, extra || {}));
  const M = {
    stone: std('#a08470'), trim: std('#7d6555'),
    red: std('#c57560'), teal: std('#3f8f93'),
    gold: std('#e0aa55', { metalness: 0.35, roughness: 0.4, emissive: '#5a3a10', emissiveIntensity: 0.35 })
  };
  const G = {
    body: new THREE.CylinderGeometry(0.34, 0.3, 0.8, 8),
    lip: new THREE.CylinderGeometry(0.42, 0.42, 0.1, 8),
    corbel: new THREE.ConeGeometry(0.3, 0.5, 8),
    roof: new THREE.ConeGeometry(0.5, 0.95, 8),
    band: new THREE.CylinderGeometry(0.36, 0.36, 0.08, 8),
    tip: new THREE.OctahedronGeometry(0.11, 0),
    window: new THREE.BoxGeometry(0.1, 0.22, 0.06)
  };
  const winMat = new THREE.MeshBasicMaterial({ color: '#2a1d16' });
  function bartizan(roofMat, big) {
    const t = new THREE.Group();
    const add = (geo, mat, y, rx) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; if (rx) m.rotation.x = rx; m.castShadow = true; m.receiveShadow = true; t.add(m); return m; };
    add(G.corbel, M.trim, -0.62, Math.PI);           // stone corbel under it, pointing down
    add(G.body, M.stone, 0);
    add(G.lip, M.trim, 0.42);
    add(G.roof, roofMat, 0.42 + 0.47 + (big ? 0.05 : 0));
    if (big) { add(G.band, M.gold, 0.25); const tip = add(G.tip, M.gold, 0.42 + 1.0); tip.scale.set(1, 1.6, 1); }
    const w = new THREE.Mesh(G.window, winMat); w.position.set(0, 0.05, 0.33); t.add(w);
    t.scale.setScalar(1.5); if (big) t.scale.set(1.7, 1.95, 1.7);
    return t;
  }
  // same order as PENNANT in 06_towers.js: index odd = blue pennant
  const ORDER = ['ballista', 'cannon', 'catapult', 'magic', 'mortar', 'frost', 'barracks'];
  ['ballista', 'cannon', 'catapult', 'mortar', 'magic', 'frost'].forEach(id => {
    const def = TowerRegistry.get(id); if (!def) return;
    const roofMat = ORDER.indexOf(id) % 2 ? M.teal : M.red;
    const orig = def.buildModel;
    def.buildModel = function (level, lib) {
      const g = orig.call(this, level, lib);
      try {
        const base = g && g.children[0];
        if (!base) return g;
        g.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(base);
        const h = box.max.y - box.min.y, w = box.max.x - box.min.x;
        if (h < 2 || w < 1.5 || w > 6) return g;        // not a KayKit stone body (fallback model): leave it
        const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
        const r = w * 0.5 * 0.92;
        // the camera looks from +z: turrets go front-left and front, clear of the flags at +x+z / -x-z
        const angles = level >= 2 ? [Math.PI * 0.8, Math.PI * 0.42] : [Math.PI * 0.8];
        for (const a of angles) {
          const t = bartizan(roofMat, level >= 3);
          t.position.set(cx + Math.cos(a) * r, box.max.y - 0.8, cz + Math.sin(a) * r);
          t.rotation.y = -a + Math.PI / 2;                // window faces outward
          g.add(t);
        }
      } catch (e) { /* keep the tower as it was */ }
      return g;
    };
  });
})();
