// Perf (2026-12-24): every skinned enemy owns a bone texture on the GPU, and removed enemies never freed it,
// so a long session kept piling up textures (~1 per frame mid-wave). Anything that leaves the entity layer now
// frees its skeletons' bone textures. Safe: three.js rebuilds a bone texture the next time a mesh draws, so an
// object that comes back (a corpse, a pooled mesh) looks exactly the same. No game numbers are touched.
(function () {
  if (typeof GameEngine === 'undefined') return;
  const release = o => o.traverse(c => { if (c.skeleton && c.skeleton.boneTexture) c.skeleton.dispose(); });
  // Some code takes a mesh out and puts it back (death animations, re-parenting), so only what is still out of
  // the scene at the next frame is released.
  const baseUpdate = GameEngine.prototype.update;
  GameEngine.prototype.update = function (dt) {
    const layer = this.entityLayer;
    if (layer && !layer.__releasing) {
      layer.__releasing = new Set();
      const rm = layer.remove, out = layer.__releasing;
      layer.remove = function (...objs) { const r = rm.apply(this, objs); for (const o of objs) if (o) out.add(o); return r; };
    }
    if (layer && layer.__releasing.size) {
      for (const o of layer.__releasing) { let p = o; while (p.parent) p = p.parent; if (!p.isScene) release(o); }
      layer.__releasing.clear();
    }
    return baseUpdate.call(this, dt);
  };
})();
