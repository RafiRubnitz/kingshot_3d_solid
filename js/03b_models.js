// =========================================================================
// 3b. GLB MODEL LIBRARY — Blender-made models from assets/models/<name>.glb
// See ASSETS.md for the model format. Every GLB model has a code fallback,
// so the game still works if a file is missing or fails to load.
// =========================================================================
const ModelLibrary = {
  cache: new Map(),
  // Fallback files are only shown when their primary model fails, so they only download then (perf, 2026-12-24:
  // ~1.3 MB that every visit downloaded and never showed). Until the primaries settle they count as loading,
  // which is what a not-yet-loaded fallback did before, so every model choice stays the same.
  FALLBACK_FOR: {
    enemy_soldier_rig: ['enemy_soldier_kk'], enemy_soldier: ['enemy_soldier_kk'], enemy_shield: ['enemy_shield_kk'],
    enemy_runner: ['enemy_runner_kk'], enemy_sapper: ['enemy_sapper_kk'], enemy_boss_kk: ['enemy_boss_ai'], enemy_boss: ['enemy_boss_kk'],
    king: ['king_kk'], tower_barracks: ['kk_barracks_blue', 'kk_barracks_red', 'kk_barracks_yellow']
  },

  FB_SKIP: typeof location === 'undefined' || !/[?&]fbskip=0/.test(location.search),

  load(name) {
    if (this.cache.has(name)) return this.cache.get(name);
    const entry = { scene: null, failed: false, waiters: [] };
    this.cache.set(name, entry);
    const done = () => entry.waiters.splice(0).forEach(fn => fn(entry));
    if (typeof THREE.GLTFLoader !== 'function') { entry.failed = true; return entry; }
    const primaries = this.FALLBACK_FOR[name];
    if (primaries) {
      const deps = primaries.map(n => this.load(n));
      const settle = () => {
        if (!deps.every(d => d.scene || d.failed)) return;
        // A dep that was itself skipped (its own primary is in) is no reason to fetch this one either (perf, Dec 27):
        // enemy_boss.glb (142 KB) downloaded on every visit behind enemy_boss_kk → enemy_boss_ai and was never shown,
        // because the AI boss always wins once it is in. `?fbskip=0` = old.
        if (deps.some(d => d.failed && !(d.skipped && ModelLibrary.FB_SKIP))) this.fetch(name, entry, done);
        else { entry.failed = true; entry.skipped = true; done(); }   // not needed: the primary is in
      };
      deps.forEach(d => { if (!(d.scene || d.failed)) d.waiters.push(settle); });
      settle();
      return entry;
    }
    this.fetch(name, entry, done);
    return entry;
  },

  fetch(name, entry, done) {
    // GLBs are packed with EXT_meshopt_compression (tools/glb_meshopt.mjs, exact bytes, ~30% smaller)
    const loader = new THREE.GLTFLoader();
    if (typeof MeshoptDecoder !== 'undefined') loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(`assets/models/${name}.glb`, gltf => {
      const converted = new Set(); // materials are shared between meshes: convert each once
      gltf.scene.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        // glTF colors are linear; the renderer outputs linear, so match the hex colors used in code
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
          if (converted.has(m)) return;
          converted.add(m);
          if (m.color) m.color.convertLinearToSRGB();
          if (m.emissive) m.emissive.convertLinearToSRGB();
          // textures are drawn like the hex colours in code (renderer output is not sRGB-encoded)
          if (m.map) { m.map.encoding = THREE.LinearEncoding; m.needsUpdate = true; }
          if (m.emissiveMap) { m.emissiveMap.encoding = THREE.LinearEncoding; m.emissiveIntensity = 2.2; m.needsUpdate = true; }
        });
      });
      if (/^enemy_.*_kk$/.test(name) && !/[?&]merge=0/.test(location.search)) ModelLibrary.mergeSkinned(gltf.scene);   // ?merge=0 off
      entry.scene = gltf.scene;
      entry.animations = gltf.animations || [];
      done();
    }, undefined, err => {
      console.warn(`ModelLibrary: could not load ${name}.glb, using code model`, err);
      entry.failed = true;
      done();
    });
  },

  // Returns a Group right away; the model (or the fallback) is added when ready.
  // onReady(obj, holder, fromGlb) lets the caller find named parts for animation.
  instance(name, fallback, onReady) {
    const holder = new THREE.Group();
    const fill = e => {
      const obj = e.scene ? e.scene.clone(true) : fallback();
      holder.add(obj);
      if (onReady) onReady(obj, holder, !!e.scene);
    };
    const entry = this.load(name);
    if (entry.scene || entry.failed) fill(entry); else entry.waiters.push(fill);
    return holder;
  },

  // Perf (2026-12-24): a KayKit character is ~10 skinned parts. Parts with the same material, bones, parent and
  // transforms become one mesh: same vertices, same skin weights, same draw, ~5x fewer draw calls per enemy
  // (and in the shadow pass). Groups that differ in anything are left as they were.
  mergeSkinned(root) {
    const groups = new Map();
    root.traverse(o => {
      if (!o.isSkinnedMesh || Array.isArray(o.material) || !o.geometry.index || Object.keys(o.geometry.morphAttributes).length || o.geometry.groups.length) return;
      const k = o.parent.uuid + '|' + o.material.uuid;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(o);
    });
    const sameMat = (a, b) => a.equals(b);
    groups.forEach(list => {
      if (list.length < 2) return;
      const a = list[0], attrs = Object.keys(a.geometry.attributes).sort().join();
      const ok = list.every(m => m.skeleton.bones.length === a.skeleton.bones.length && m.skeleton.bones.every((b, i) => b === a.skeleton.bones[i]) &&
        m.skeleton.boneInverses.every((b, i) => sameMat(b, a.skeleton.boneInverses[i])) && sameMat(m.matrix, a.matrix) && sameMat(m.bindMatrix, a.bindMatrix) &&
        m.bindMode === a.bindMode && m.visible && m.renderOrder === a.renderOrder && m.castShadow === a.castShadow && m.receiveShadow === a.receiveShadow &&
        Object.keys(m.geometry.attributes).sort().join() === attrs && Object.keys(a.geometry.attributes).every(n => {
          const x = m.geometry.attributes[n], y = a.geometry.attributes[n];
          return x.itemSize === y.itemSize && x.normalized === y.normalized && x.array.constructor === y.array.constructor; }));
      if (!ok) return;
      const geo = new THREE.BufferGeometry();
      Object.keys(a.geometry.attributes).forEach(n => {
        const parts = list.map(m => ModelLibrary.flatArray(m.geometry.attributes[n]));
        const out = new parts[0].constructor(parts.reduce((s, p) => s + p.length, 0));
        let off = 0; parts.forEach(p => { out.set(p, off); off += p.length; });
        const y = a.geometry.attributes[n]; geo.setAttribute(n, new THREE.BufferAttribute(out, y.itemSize, y.normalized));
      });
      let total = 0, vbase = 0; list.forEach(m => { total += m.geometry.index.count; });
      const idx = new (total > 65535 || list.reduce((s, m) => s + m.geometry.attributes.position.count, 0) > 65535 ? Uint32Array : Uint16Array)(total);
      let off = 0;
      list.forEach(m => { const ia = m.geometry.index.array; for (let i = 0; i < ia.length; i++) idx[off + i] = ia[i] + vbase; off += ia.length; vbase += m.geometry.attributes.position.count; });
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingBox(); geo.computeBoundingSphere();
      const merged = new THREE.SkinnedMesh(geo, a.material);
      merged.name = list.map(m => m.name).join('+');
      merged.position.copy(a.position); merged.quaternion.copy(a.quaternion); merged.scale.copy(a.scale);
      merged.castShadow = a.castShadow; merged.receiveShadow = a.receiveShadow; merged.renderOrder = a.renderOrder; merged.frustumCulled = a.frustumCulled;
      merged.bindMode = a.bindMode;
      const parent = a.parent, at = parent.children.indexOf(a);
      parent.children.splice(at, 0, merged); merged.parent = parent;
      merged.updateMatrixWorld(true);
      merged.bind(a.skeleton, a.bindMatrix);
      list.forEach(m => parent.remove(m));
    });
  },

  // an attribute's values as one plain array (GLB parts can share an interleaved buffer)
  flatArray(at) {
    if (!at.isInterleavedBufferAttribute) return at.array.length === at.count * at.itemSize ? at.array : at.array.subarray(0, at.count * at.itemSize);
    const out = new at.array.constructor(at.count * at.itemSize), get = ['getX', 'getY', 'getZ', 'getW'];
    for (let i = 0; i < at.count; i++) for (let k = 0; k < at.itemSize; k++) out[i * at.itemSize + k] = at[get[k]](i);
    return out;
  },

  // One Skeleton per character: SkeletonUtils.clone gives every skinned part its own copy of the same bones, so
  // the bone matrices were worked out and uploaded once per part. Parts with identical bone lists now share one.
  shareSkeletons(root) {
    const seen = [];
    root.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const s = o.skeleton;
      const hit = seen.find(t => t.bones.length === s.bones.length && t.bones.every((b, i) => b === s.bones[i]) && t.boneInverses.every((m, i) => m.equals(s.boneInverses[i])));
      if (hit) o.skeleton = hit; else seen.push(s);
    });
    return root;
  },

  preload(names) { names.forEach(n => this.load(n)); },
  // share of requested models that finished (loaded or failed), 0..1
  progress() {
    let n = 0, done = 0;
    this.cache.forEach(e => { n++; if (e.scene || e.failed) done++; });
    return n ? done / n : 1;
  }
};

ModelLibrary.preload(['kn_crystal_large', 'kn_weapon_ballista', 'kn_weapon_cannon', 'kk_prop_crate_long_A', 'kk_prop_crate_A_big', 'kk_prop_barrel', 'kk_prop_sack', 'kk_castle_blue', 'kk_tower_base_blue', 'kk_tower_base_red', 'kk_tower_base_yellow', 'kk_tower_catapult_blue', 'kk_tower_catapult_red', 'kk_tower_catapult_yellow', 'kk_barracks_blue', 'kk_barracks_red', 'kk_barracks_yellow', 'kk_flag_red', 'kk_flag_yellow', 'king_kk', 'tower_frost', 'tower_barracks', 'enemy_soldier_kk', 'enemy_shield_kk', 'enemy_runner_kk', 'enemy_sapper_kk', 'enemy_boss_kk', 'enemy_boss_ai', 'kk_flag_blue', 'kk_tree_A', 'kk_tree_B']);
