// =========================================================================
// 42. Hilltop watchtowers (art direction step 5 "far distance": "stone watchtowers on
// hilltops with conical red/teal roofs and flags", so the valley reads as part of a
// bigger kingdom). Visual only: placed on the highest hill crests far from the road,
// pads, plateau, ramp and spawn (keepOut ~1), no obstacles, no raycast.
// `?watch=0` turns them off.
// =========================================================================
(function () {
  if (typeof WorldMap === 'undefined') return;
  const q = new URLSearchParams(location.search);
  if (q.get('watch') === '0') return;

  const KIND_STYLE = {
    green: { stone: '#9d7c66', dark: '#846c5e', roofs: ['#c57560', '#4f8a8f'], wood: '#7a5638', snow: false, glow: 0 },
    dry:   { stone: '#a98a68', dark: '#8c6f55', roofs: ['#c57560', '#4f8a8f'], wood: '#7a5638', snow: false, glow: 0 },
    muted: { stone: '#8f7a6c', dark: '#76655a', roofs: ['#a9604f', '#4f7a84'], wood: '#6a4c33', snow: false, glow: 0.25 },
    snow:  { stone: '#a3958c', dark: '#857870', roofs: ['#b0604e', '#4d7f8f'], wood: '#6a4c33', snow: true,  glow: 0.2 },
    dark:  { stone: '#5e5450', dark: '#4a4240', roofs: ['#7a3a32', '#35565e'], wood: '#3e2e24', snow: false, glow: 1 }
  };

  const geoCache = {};
  function geos() {
    if (geoCache.ok) return geoCache;
    const flat = g => { g = g.toNonIndexed ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
    geoCache.plinth = flat(new THREE.CylinderGeometry(2.0, 2.4, 1.6, 8));
    geoCache.shaft = flat(new THREE.CylinderGeometry(1.35, 1.6, 5.2, 8));
    geoCache.band = flat(new THREE.CylinderGeometry(1.62, 1.62, 0.32, 8));
    geoCache.deck = flat(new THREE.CylinderGeometry(1.95, 1.55, 1.5, 8));
    geoCache.merlon = new THREE.BoxGeometry(0.42, 0.5, 0.36);
    geoCache.roof = flat(new THREE.ConeGeometry(2.25, 2.9, 8));
    geoCache.cap = flat(new THREE.ConeGeometry(0.95, 1.2, 8));
    geoCache.window = new THREE.BoxGeometry(0.34, 0.62, 0.12);
    geoCache.pole = new THREE.CylinderGeometry(0.05, 0.05, 1.9, 5);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.62, 0, 1.25, -0.3, 0], 3));
    fg.computeVertexNormals();
    geoCache.flag = fg;
    geoCache.rock = flat(new THREE.DodecahedronGeometry(1, 0));
    geoCache.ok = true;
    return geoCache;
  }

  const matCache = {};
  function mat(hex, opts) {
    const key = hex + JSON.stringify(opts || {});
    if (!matCache[key]) {
      matCache[key] = new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: 0.92, metalness: 0, flatShading: true }, opts || {}));
    }
    return matCache[key];
  }

  function buildTower(style, roofHex, flagHex, rnd) {
    const G = geos();
    const g = new THREE.Group();
    const stone = mat(style.stone), dark = mat(style.dark), wood = mat(style.wood);
    const add = (geo, m, y, sx, sy, sz) => {
      const o = new THREE.Mesh(geo, m); o.position.y = y;
      if (sx) o.scale.set(sx, sy || sx, sz || sx);
      o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
    };
    add(G.plinth, dark, 0.3);
    add(G.shaft, stone, 3.7);
    add(G.band, dark, 2.1);
    add(G.band, dark, 6.25);
    add(G.deck, wood, 7.0);
    // battlement merlons around the deck rim
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * Math.PI * 2;
      const mm = add(G.merlon, stone, 7.95);
      mm.position.x = Math.sin(a) * 1.82; mm.position.z = Math.cos(a) * 1.82; mm.rotation.y = a;
    }
    const roof = add(G.roof, mat(roofHex), 9.6);
    roof.rotation.y = Math.PI / 8;
    if (style.snow) { const c = add(G.cap, mat('#f1f4f7'), 10.45); c.rotation.y = Math.PI / 8; }
    // windows (warm glow on dark maps)
    const winMat = style.glow > 0
      ? new THREE.MeshStandardMaterial({ color: '#2a1d12', emissive: '#ffb45a', emissiveIntensity: 0.6 + style.glow * 1.4, flatShading: true })
      : mat('#2a2018');
    const wa = rnd() * Math.PI * 2;
    for (let i = 0; i < 2; i++) {
      const a = wa + i * Math.PI * 0.85;
      const w = new THREE.Mesh(G.window, winMat);
      w.position.set(Math.sin(a) * 1.5, 4.4 + i * 0.9, Math.cos(a) * 1.5); w.rotation.y = a;
      g.add(w);
    }
    // flag pole + pennant on the roof tip
    const pole = add(G.pole, wood, 11.7);
    pole.castShadow = false;
    const flagPivot = new THREE.Group(); flagPivot.position.y = 12.55;
    const flag = new THREE.Mesh(G.flag, new THREE.MeshStandardMaterial({ color: flagHex, side: THREE.DoubleSide, roughness: 0.8, flatShading: true }));
    flagPivot.add(flag); g.add(flagPivot);
    g.userData.flag = flagPivot;
    // a couple of boulders at the foot
    for (let i = 0; i < 3; i++) {
      const a = rnd() * Math.PI * 2, r = 2.3 + rnd() * 0.8, s = 0.45 + rnd() * 0.55;
      const b = add(G.rock, dark, s * 0.3, s, s * 0.8, s * 1.1);
      b.position.x = Math.sin(a) * r; b.position.z = Math.cos(a) * r; b.rotation.y = rnd() * 6;
    }
    return g;
  }

  // Perf (Dec 24): the towers never move (only the flag pivots swing), so after building, all
  // their static parts (4 towers × ~20 meshes) are baked into one mesh per material + shadow
  // flags, in the towers group's frame. Same triangles, materials and shadows; far fewer draw
  // calls in the main and shadow passes. ?watchmerge=0 keeps the separate parts.
  const MERGE = q.get('watchmerge') !== '0';
  function mergeStatics(g, list) {
    g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
    const buckets = new Map();
    list.forEach(o => {
      const k = o.material.uuid + (o.castShadow ? '|c' : '|n') + (o.receiveShadow ? 'r' : 'n');
      let b = buckets.get(k); if (!b) { b = { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, parts: [] }; buckets.set(k, b); }
      b.parts.push(o);
    });
    const m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
    buckets.forEach(b => {
      let nv = 0, ni = 0;
      b.parts.forEach(o => { const ge = o.geometry; nv += ge.attributes.position.count; ni += ge.index ? ge.index.count : ge.attributes.position.count; });
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
      const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let vo = 0, io = 0;
      b.parts.forEach(o => {
        m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4);
        const ge = o.geometry, P = ge.attributes.position, N = ge.attributes.normal, U = ge.attributes.uv;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(m4); pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
          if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z; }
          if (U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
        }
        if (ge.index) for (let i = 0; i < ge.index.count; i++) idx[io++] = ge.index.getX(i) + vo;
        else for (let i = 0; i < P.count; i++) idx[io++] = i + vo;
        vo += P.count;
        if (o.parent) o.parent.remove(o);   // geometries are shared (geoCache): don't dispose
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      const mm = new THREE.Mesh(geo, b.mat); mm.castShadow = b.cast; mm.receiveShadow = b.recv; mm.name = 'watchStatic';
      g.add(mm);
    });
  }
  function towerStatics(grp) {
    const list = [];
    grp.children.forEach(t => t.children.forEach(o => { if (o.isMesh) list.push(o); }));
    return list;
  }

  WorldMap.prototype.buildWatchtowers = function () {
    if (!this.keepOut || !this.rg) return;
    const kind = WorldMap.themeKind(WorldLayout.theme);
    const style = KIND_STYLE[kind] || KIND_STYLE.green;
    const rnd = WorldMap.rng((this.seed || 1) ^ 0x5bd1e995);
    const hw = WorldLayout.halfW, hd = WorldLayout.halfD;
    // candidate grid: far from everything gameplay touches, on high ground, inside the visible valley
    const cands = [];
    const step = 3;
    for (let x = -hw + 6; x <= hw - 6; x += step) {
      for (let z = -hd + 6; z <= hd - 6; z += step) {
        if (this.keepOut(x, z) < 0.97) continue;
        let lo = Infinity, hi = -Infinity;
        for (let k = 0; k < 8; k++) {
          const a = k / 8 * Math.PI * 2;
          const h = this.reliefAt(x + Math.sin(a) * 2.4, z + Math.cos(a) * 2.4);
          lo = Math.min(lo, h); hi = Math.max(hi, h);
        }
        const h0 = this.reliefAt(x, z);
        if (h0 < 1.6 || hi - lo > 2.2) continue;   // a crest, not a steep slope or a dip/river
        // keep out of the river channel and any water if a later part carved one
        if (this.riverDist && this.riverDist(x, z) < 9) continue;
        cands.push({ x, z, h: h0, lo, score: h0 + rnd() * 0.8 });
      }
    }
    cands.sort((a, b) => b.score - a.score);
    const picked = [];
    const want = 4;
    for (const c of cands) {
      if (picked.length >= want) break;
      if (picked.some(p => Math.hypot(p.x - c.x, p.z - c.z) < 30)) continue;
      picked.push(c);
    }
    const grp = new THREE.Group(); grp.name = 'watchtowers';
    this.watchFlags = [];
    picked.forEach((c, i) => {
      const roof = style.roofs[i % 2];
      const flagHex = i % 2 ? '#c8463c' : '#3d6fb0';
      const t = buildTower(style, roof, flagHex, rnd);
      const s = 0.85 + rnd() * 0.25;
      t.scale.setScalar(s);
      t.position.set(c.x, c.lo - 0.35, c.z);
      t.rotation.y = rnd() * Math.PI * 2;
      grp.add(t);
      this.watchFlags.push({ pivot: t.userData.flag, ph: rnd() * 6 });
    });
    this.group.add(grp);
    this.watchtowers = picked;
    this.watchGroup = grp;
    if (MERGE) mergeStatics(grp, towerStatics(grp));
  };

  WorldMap.prototype.__watchMerge = function () { if (this.watchGroup) mergeStatics(this.watchGroup, towerStatics(this.watchGroup)); };   // test hook

  const origClouds = WorldMap.prototype.updateClouds;
  WorldMap.prototype.updateClouds = function (time) {
    origClouds.apply(this, arguments);
    // The engine builds its world before this file loads, and every map change makes a new
    // relief grid, so build once per relief grid from the frame loop.
    if (this.rh && this._watchFor !== this.rh) {
      this._watchFor = this.rh;
      try { this.buildWatchtowers(); } catch (e) { console.warn('watchtowers', e); }
    }
    if (this.watchFlags) {
      for (const f of this.watchFlags) {
        f.pivot.rotation.y = Math.sin(time * 2.1 + f.ph) * 0.45 + 0.6;
        f.pivot.rotation.x = Math.sin(time * 3.7 + f.ph) * 0.08;
      }
    }
  };
})();
