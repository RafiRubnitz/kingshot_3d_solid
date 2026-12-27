// Perf (2026-12-24): the world and the towers are hundreds of small meshes that never move (fence posts, rocks,
// cliff pilasters, watchtowers, tower bodies), and each one cost a draw call, twice with its shadow.
// Meshes that stay put are drawn as merged copies instead: same triangles baked to world space, same material
// object (so anything that tweaks the material still shows), one draw per material and map tile.
// It never changes what is drawn: right before every frame each merged original is checked (position, visibility,
// material, geometry edits, shadow flags, still in the scene). If anything changed, that whole batch is dropped in
// that same frame and its originals draw themselves again, and the changed mesh is never batched again.
// The originals stay in the scene graph (game code and raycasts see them as before); only their draw is moved to
// the batch, by putting them on a layer the cameras don't render (raycasters are told to include that layer).
//   ?batch=0   turn it off (for comparing)
(function () {
  if (typeof SceneManager === 'undefined' || typeof THREE === 'undefined') return;
  if (new URLSearchParams(location.search).get('batch') === '0') return;
  const HIDE = 30, SCAN_EVERY = 60, TILE = 60;
  ['intersectObject', 'intersectObjects'].forEach(k => {
    const base = THREE.Raycaster.prototype[k];
    THREE.Raycaster.prototype[k] = function (...a) { this.layers.enable(HIDE); return base.apply(this, a); };
  });
  const defaultOBR = THREE.Object3D.prototype.onBeforeRender, defaultOAR = THREE.Object3D.prototype.onAfterRender;
  // A shader patch can read object-space positions or modelMatrix (tower pennants sway along their own x), which
  // a mesh baked to world space would change. Only unpatched materials, or ones with just the world-space cloud
  // shadow patch (js/07_world.js), are batched.
  const defaultOBC = THREE.Material.prototype.onBeforeCompile;
  const shaderSafe = m => m.onBeforeCompile === defaultOBC || (m.userData.cloudOnly === true && m.onBeforeCompile === m.userData.cloudFn);
  const info = new WeakMap();      // mesh -> { snap: Float64Array(16), stableScans }
  const banned = new WeakSet();    // moved or changed once: drawn by itself from then on
  const member = new WeakMap();    // mesh -> batch

  // Perf: same test as Object.keys(o).length > 0 without a new array per mesh per scan (?batchkeys=0 = old)
  const KEYS_OLD = new URLSearchParams(location.search).get('batchkeys') === '0';
  function hasKey(o) { if (KEYS_OLD) return Object.keys(o).length > 0; for (const k in o) if (Object.prototype.hasOwnProperty.call(o, k)) return true; return false; }
  function chainVisible(o, root) { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === root) return true; } return false; }
  function sig(o) {
    const g = o.geometry, m = o.material, a = g.attributes;
    return m.uuid + '|' + o.castShadow + o.receiveShadow + '|' + o.renderOrder + '|' + Object.keys(a).sort().map(n => n + a[n].itemSize).join() + '|' + !!g.index;
  }
  function eligible(o, root) {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || banned.has(o) || member.has(o)) return false;
    const m = o.material, g = o.geometry;
    if (!m || Array.isArray(m) || !shaderSafe(m) || m.transparent || m.depthWrite === false || m.depthTest === false || m.morphTargets || m.skinning) return false;
    if (!g || !g.isBufferGeometry || hasKey(g.morphAttributes) || g.attributes.tangent || !g.attributes.position) return false;
    if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
    if (o.onBeforeRender !== defaultOBR || o.onAfterRender !== defaultOAR || o.layers.mask !== 1) return false;
    for (const n in g.attributes) { const at = g.attributes[n]; if (at.isInterleavedBufferAttribute || !(at.array instanceof Float32Array) || at.normalized) return false; }
    return chainVisible(o, root);
  }
  const versions = g => { let s = g.index ? g.index.version : 0; for (const n in g.attributes) s += g.attributes[n].version * 7 + 1; return s; };

  function build(sm, members) {
    const out = {}; let vcount = 0, icount = 0;
    const first = members[0].geometry, names = Object.keys(first.attributes);
    members.forEach(o => { vcount += o.geometry.attributes.position.count; icount += o.geometry.index ? o.geometry.index.count : 0; });
    names.forEach(n => { out[n] = new Float32Array(vcount * first.attributes[n].itemSize); });
    const index = first.index ? new (vcount > 65535 ? Uint32Array : Uint16Array)(icount) : null;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    let vo = 0, io = 0;
    members.forEach(o => {
      const g = o.geometry, mw = o.matrixWorld, n = g.attributes.position.count, flip = mw.determinant() < 0;
      nm.getNormalMatrix(mw);
      names.forEach(name => {
        const src = g.attributes[name].array, size = g.attributes[name].itemSize, dst = out[name];
        if (name === 'position') for (let i = 0; i < n; i++) { v.fromArray(src, i * 3).applyMatrix4(mw); v.toArray(dst, (vo + i) * 3); }
        else if (name === 'normal') for (let i = 0; i < n; i++) { v.fromArray(src, i * 3).applyMatrix3(nm).normalize(); v.toArray(dst, (vo + i) * 3); }
        else dst.set(src.subarray(0, n * size), vo * size);
      });
      if (index) {
        const ia = g.index.array, c = g.index.count;
        for (let i = 0; i < c; i += 3) {
          index[io + i] = ia[i] + vo;
          index[io + i + 1] = ia[flip ? i + 2 : i + 1] + vo;
          index[io + i + 2] = ia[flip ? i + 1 : i + 2] + vo;
        }
        io += c;
      } else if (flip) { // non-indexed mirrored mesh: swap two corners of every triangle
        names.forEach(name => { const size = first.attributes[name].itemSize, d = out[name];
          for (let i = vo; i < vo + n; i += 3) for (let k = 0; k < size; k++) { const t = d[(i + 1) * size + k]; d[(i + 1) * size + k] = d[(i + 2) * size + k]; d[(i + 2) * size + k] = t; } });
      }
      vo += n;
    });
    const geo = new THREE.BufferGeometry();
    names.forEach(n => geo.setAttribute(n, new THREE.BufferAttribute(out[n], first.attributes[n].itemSize)));
    if (index) geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const a = members[0];
    const mesh = new THREE.Mesh(geo, a.material);
    mesh.castShadow = a.castShadow; mesh.receiveShadow = a.receiveShadow; mesh.renderOrder = a.renderOrder;
    mesh.matrixAutoUpdate = false; mesh.name = 'staticBatch';
    const batch = { mesh, members: members.map(o => ({ o, mw: Float64Array.from(o.matrixWorld.elements), ver: versions(o.geometry), geo: o.geometry, mat: o.material,
      cs: o.castShadow, rs: o.receiveShadow, ro: o.renderOrder, obc: o.material.onBeforeCompile })), root: null };
    sm.__batchGroup.add(mesh); sm.__builds = (sm.__builds || 0) + 1;
    batch.members.forEach(m => { member.set(m.o, batch); m.o.layers.set(HIDE); });
    return batch;
  }

  function dissolve(sm, batch, culprit) {
    batch.members.forEach(m => { member.delete(m.o); if (m.o.layers.mask === 1 << HIDE) m.o.layers.set(0); });
    if (culprit) { banned.add(culprit); sm.__dissolves = (sm.__dissolves || 0) + 1; }
    sm.__batchGroup.remove(batch.mesh); batch.mesh.geometry.dispose();
    sm.__batches.splice(sm.__batches.indexOf(batch), 1);
  }

  function changed(m, root) {
    const o = m.o, e = o.matrixWorld.elements;
    for (let i = 0; i < 16; i++) if (e[i] !== m.mw[i]) return true;
    if (o.material !== m.mat || o.geometry !== m.geo || o.castShadow !== m.cs || o.receiveShadow !== m.rs || o.renderOrder !== m.ro) return true;
    if (o.layers.mask !== 1 << HIDE || o.onBeforeRender !== defaultOBR) return true;
    if (versions(o.geometry) !== m.ver || m.mat.transparent || m.mat.depthWrite === false || m.mat.onBeforeCompile !== m.obc) return true;
    return !chainVisible(o, root);
  }

  function roots(sm) {
    const e = sm.__engine, r = [];
    if (e && e.worldMap && e.worldMap.group) r.push(e.worldMap.group);
    if (e && e.pads) e.pads.forEach(p => { if (p.group) r.push(p.group); });
    return r;
  }

  function scan(sm) {
    const fresh = new Map();
    for (const root of roots(sm)) {
      if (!chainVisible(root, sm.scene) && root.parent) { /* hidden root: its meshes stay as they are */ }
      root.traverse(o => {
        if (!eligible(o, sm.scene)) return;
        const e = o.matrixWorld.elements, inf = info.get(o), ver = versions(o.geometry);
        if (!inf) { info.set(o, { snap: Float64Array.from(e), ver, scans: 0 }); return; }
        let same = inf.ver === ver; for (let i = 0; i < 16 && same; i++) if (inf.snap[i] !== e[i]) same = false;
        if (!same) { inf.snap.set(e); inf.ver = ver; inf.scans = 0; return; }
        if (++inf.scans < 2) return;                       // unchanged across 2 scans (~2 s) before it is batched
        const c = o.matrixWorld.elements, tile = Math.floor(c[12] / TILE) + ',' + Math.floor(c[14] / TILE);
        const k = sig(o) + '|' + tile;
        if (!fresh.has(k)) fresh.set(k, []);
        fresh.get(k).push(o);
      });
    }
    fresh.forEach((list, k) => {
      // fold an existing batch with the same key into the new one, so one key keeps one draw
      const old = sm.__batches.find(b => b.key === k);
      if (old) { const keep = old.members.map(m => m.o); dissolve(sm, old, null); list = keep.concat(list); }
      if (list.length < 2) return;
      const b = build(sm, list); b.key = k; sm.__batches.push(b);
    });
  }

  const baseRender = SceneManager.prototype.render;
  SceneManager.prototype.render = function (dt) {
    const sc = this.scene;
    if (!this.__batchGroup) {
      this.__batchGroup = new THREE.Group(); this.__batchGroup.name = 'staticBatches'; sc.add(this.__batchGroup);
      this.__batches = []; this.__frame = 0;
    }
    if (!this.__engine) return baseRender.call(this, dt);
    sc.updateMatrixWorld();
    for (let i = this.__batches.length - 1; i >= 0; i--) {
      const b = this.__batches[i];
      for (const m of b.members) if (changed(m, sc)) { dissolve(this, b, m.o); break; }
    }
    if (++this.__frame % SCAN_EVERY === 0) scan(this);
    const au = sc.autoUpdate; sc.autoUpdate = false;     // matrices were just updated above
    try { return baseRender.call(this, dt); } finally { sc.autoUpdate = au; }
  };
  // the scene manager doesn't know the engine; the engine's first update tells it
  if (typeof GameEngine !== 'undefined') {
    const baseUpdate = GameEngine.prototype.update;
    GameEngine.prototype.update = function (dt) { if (this.sceneMgr && !this.sceneMgr.__engine) this.sceneMgr.__engine = this; return baseUpdate.call(this, dt); };
  }
})();
