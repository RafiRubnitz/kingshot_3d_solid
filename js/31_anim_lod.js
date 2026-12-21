// Milestone 7 — animation LOD for crowds. Every skinned enemy runs an AnimationMixer each frame,
// which is the biggest CPU cost in heavy waves on phones. An enemy whose position is off screen
// (the camera follows only the king, so most of a big wave is often outside the view) now updates
// its mixer about 5 times a second with the summed time instead of every frame: the pose catches
// up exactly, so it looks right the moment it walks into view. On-screen characters, the king and
// frozen enemies (dt 0) are untouched. Purely visual, never touches positions or game numbers.
//   ?animlod=0   off (every mixer every frame)
(function () {
  if (typeof THREE === 'undefined' || typeof SceneManager === 'undefined') return;
  if (new URLSearchParams(location.search).get('animlod') === '0') return;
  const STEP = 0.2;        // seconds of animation an off-screen mixer may fall behind
  const MARGIN = 1.3;      // NDC margin so characters just past the edge still animate smoothly
  let cam = null;
  const baseRender = SceneManager.prototype.render;
  SceneManager.prototype.render = function (dt) { cam = this.camera; return baseRender.apply(this, arguments); };

  const v = new THREE.Vector3();
  const stats = { full: 0, skipped: 0 };
  const baseUpdate = THREE.AnimationMixer.prototype.update;
  THREE.AnimationMixer.prototype.update = function (dt) {
    const root = this.getRoot && this.getRoot();
    if (!cam || !dt || !root || !root.isObject3D) { stats.full++; return baseUpdate.call(this, dt); }
    v.setFromMatrixPosition(root.matrixWorld).project(cam);
    const off = v.z > 1 || Math.abs(v.x) > MARGIN || Math.abs(v.y) > MARGIN;
    if (!off) {
      const acc = this._lodAcc || 0; this._lodAcc = 0;
      stats.full++; return baseUpdate.call(this, dt + acc);
    }
    this._lodAcc = (this._lodAcc || 0) + dt;
    if (this._lodAcc < STEP) { stats.skipped++; return this; }
    const t = this._lodAcc; this._lodAcc = 0;
    stats.full++; return baseUpdate.call(this, t);
  };
  window.__animLod = stats;
})();
