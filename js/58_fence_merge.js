// Perf (Dec 24): the ~40 world-border fence posts never move and share one material, yet each
// was its own draw call. Once per world build, after the river has hidden the posts that stand
// in water (its second pass runs ~4 s in), the visible posts are baked into one mesh in the
// world group's frame. Same triangles, material and (no) shadows. ?fencemerge=0 keeps them apart.
(function () {
  if (typeof WorldMap === 'undefined') return;
  const OFF = new URLSearchParams(location.search).get('fencemerge') === '0';
  const P = WorldMap.prototype;

  function mergePosts(w) {
    const posts = w.group.children.filter(o => o.isMesh && o.userData.borderPost && o.visible);
    if (posts.length < 2) return;
    const mat = posts[0].material;
    if (posts.some(o => o.material !== mat)) return;
    let nv = 0, ni = 0;
    posts.forEach(o => { nv += o.geometry.attributes.position.count; ni += o.geometry.index.count; });
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const idx = new Uint16Array(ni);
    const m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
    let vo = 0, io = 0;
    posts.forEach(o => {
      o.updateMatrix(); m4.copy(o.matrix); nm.getNormalMatrix(m4);
      const g = o.geometry, Pa = g.attributes.position, Na = g.attributes.normal, Ua = g.attributes.uv, I = g.index;
      for (let i = 0; i < Pa.count; i++) {
        v.fromBufferAttribute(Pa, i).applyMatrix4(m4); pos.set([v.x, v.y, v.z], (vo + i) * 3);
        v.fromBufferAttribute(Na, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (vo + i) * 3);
        uv[(vo + i) * 2] = Ua.getX(i); uv[(vo + i) * 2 + 1] = Ua.getY(i);
      }
      for (let i = 0; i < I.count; i++) idx[io++] = I.getX(i) + vo;
      vo += Pa.count;
      w.group.remove(o); g.dispose();   // each post had its own BoxGeometry
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const mm = new THREE.Mesh(geo, mat);
    mm.castShadow = posts[0].castShadow; mm.receiveShadow = posts[0].receiveShadow;
    mm.name = 'fenceStatic'; mm.userData.river = true;   // the river's later passes leave it alone
    w.group.add(mm);
  }

  const orig = P.updateClouds;
  P.updateClouds = function (time) {
    if (orig) orig.call(this, time);
    if (OFF || this._riverClearAt || !(time > 4.2)) return;
    const key = this.group && this.group.children[0];
    if (!key || this._fenceKey === key) return;
    this._fenceKey = key;
    try { mergePosts(this); } catch (e) { console.warn('fence merge', e); }
  };
  P.__fenceMerge = function () { mergePosts(this); };   // test hook (tools/merge_check.mjs)
})();
