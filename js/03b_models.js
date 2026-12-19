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

  preload(names) { names.forEach(n => this.load(n)); }
};

ModelLibrary.preload(['king', 'tower_frost', 'tower_barracks', 'enemy_shield', 'enemy_soldier', 'enemy_runner', 'enemy_sapper', 'enemy_boss', 'enemy_soldier_rig', 'enemy_soldier_ai']);
