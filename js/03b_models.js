// =========================================================================
// 3b. GLB MODEL LIBRARY — Blender-made models from assets/models/<name>.glb
// See ASSETS.md for the model format. Every GLB model has a code fallback,
// so the game still works if a file is missing or fails to load.
// =========================================================================
const ModelLibrary = {
  cache: new Map(),

  load(name) {
    if (this.cache.has(name)) return this.cache.get(name);
    const entry = { scene: null, failed: false, waiters: [] };
    this.cache.set(name, entry);
    const done = () => entry.waiters.splice(0).forEach(fn => fn(entry));
    if (typeof THREE.GLTFLoader !== 'function') { entry.failed = true; return entry; }
    new THREE.GLTFLoader().load(`assets/models/${name}.glb`, gltf => {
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
      entry.scene = gltf.scene;
      entry.animations = gltf.animations || [];
      done();
    }, undefined, err => {
      console.warn(`ModelLibrary: could not load ${name}.glb, using code model`, err);
      entry.failed = true;
      done();
    });
    return entry;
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

  preload(names) { names.forEach(n => this.load(n)); },
  // share of requested models that finished (loaded or failed), 0..1
  progress() {
    let n = 0, done = 0;
    this.cache.forEach(e => { n++; if (e.scene || e.failed) done++; });
    return n ? done / n : 1;
  }
};

ModelLibrary.preload(['kn_crystal_large', 'kn_weapon_ballista', 'kn_weapon_cannon', 'kk_prop_crate_long_A', 'kk_prop_crate_A_big', 'kk_prop_barrel', 'kk_prop_sack', 'kk_castle_blue', 'kk_tower_base_blue', 'kk_tower_base_red', 'kk_tower_base_yellow', 'kk_tower_catapult_blue', 'kk_tower_catapult_red', 'kk_tower_catapult_yellow', 'kk_barracks_blue', 'kk_barracks_red', 'kk_barracks_yellow', 'kk_flag_red', 'kk_flag_yellow', 'king_kk', 'tower_frost', 'tower_barracks', 'enemy_soldier_kk', 'enemy_shield_kk', 'enemy_runner_kk', 'enemy_sapper_kk', 'enemy_boss_kk', 'enemy_boss_ai', 'kk_flag_blue', 'kk_tree_A', 'kk_tree_B']);
