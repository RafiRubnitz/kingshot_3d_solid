// =========================================================================
// 40. RIVER + BRIDGES (Milestone 1, art step 3 "stream + bridge") — every map gets a river that
// winds through the valley and crosses the road under a wooden plank bridge (two bridges on the
// twin bridges map). The river carves a shallow channel in the relief only away from the road,
// pads, plateau, ramp and spawn, so the road, pads and every range stay exactly as before.
// Lava on the volcano map, murky water on dark maps, icy water on snow maps.
// Visual only: enemies walk the same road curve; props that would stand in the water are hidden.
// `?river=0` turns it off.
// =========================================================================
(function () {
  if (typeof WorldMap === 'undefined') return;
  if (/[?&]river=0\b/.test(location.search)) return;
  const P = WorldMap.prototype;
  const HW = 3.1;                 // river half width (water line)
  const ROAD_HALF = 4.8;          // road + shoulder half width: ground stays flat here
  const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  function rippleTex() {
    if (WorldMap.riverTex) return WorldMap.riverTex;
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#b9c2c6'; g.fillRect(0, 0, 128, 256);
    const rnd = WorldMap.rng(77);
    for (let i = 0; i < 260; i++) {           // long soft streaks along the flow
      const x = rnd() * 128, y = rnd() * 256, l = 10 + rnd() * 34, w = 1 + rnd() * 2.5;
      const a = 0.08 + rnd() * 0.22;
      g.fillStyle = rnd() < 0.55 ? `rgba(255,255,255,${a})` : `rgba(40,60,70,${a * 0.8})`;
      for (const oy of [-256, 0, 256]) g.fillRect(x, y + oy, w, l);
    }
    for (let i = 0; i < 70; i++) {            // glints
      const x = rnd() * 128, y = rnd() * 256;
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.fillRect(x, y, 2 + rnd() * 3, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    WorldMap.riverTex = t;
    return t;
  }

  // Pick a river: edge to edge with a gentle meander, crossing the road the wanted number of times,
  // at a steep angle, on a straight bit of road, far from pads, plateau, ramp and spawn.
  function pickRiver(w) {
    const hw = WorldLayout.halfW, hd = WorldLayout.halfD;
    const p = WorldLayout.plateau, r = WorldLayout.ramp;
    const pads = WorldLayout.initialPads.map(pd => [pd.bx * SCALE, pd.bz * SCALE]);
    const sp = w.curve.getPointAt(0);
    const RD = w.roadDense, NR = RD.length - 1;
    const twin = /bridges/.test(WorldLayout.activeMapId || '');
    const rnd = WorldMap.rng(w.seed ^ 0x51ee7);
    // coarse road-distance field (+ nearest road index) so each candidate is cheap to test
    const C = 1.5, gx0 = -hw - 16, gz0 = -hd - 16, gnx = Math.ceil((hw * 2 + 32) / C) + 1, gnz = Math.ceil((hd * 2 + 32) / C) + 1;
    if (!w._rdf) {
      const D = new Float32Array(gnx * gnz), K = new Uint16Array(gnx * gnz);
      for (let j = 0; j < gnz; j++) for (let i = 0; i < gnx; i++) {
        const x = gx0 + i * C, z = gz0 + j * C;
        let m = Infinity, kk = 0;
        for (let q = 0; q <= NR; q += 2) { const d = (x - RD[q].x) ** 2 + (z - RD[q].z) ** 2; if (d < m) { m = d; kk = q; } }
        D[j * gnx + i] = Math.sqrt(m); K[j * gnx + i] = kk;
      }
      w._rdf = { D, K };
    }
    const nearRoad = (x, z) => {
      const i = Math.max(0, Math.min(gnx - 1, Math.round((x - gx0) / C))), j = Math.max(0, Math.min(gnz - 1, Math.round((z - gz0) / C)));
      return { d: w._rdf.D[j * gnx + i], k: w._rdf.K[j * gnx + i] };
    };
    const rectD = (x, z, a) => Math.hypot(Math.max(a.minX - x, 0, x - a.maxX), Math.max(a.minZ - z, 0, z - a.maxZ));
    const ramp = { minX: r.xCenter - r.halfWidth, maxX: r.xCenter + r.halfWidth, minZ: r.zTop, maxZ: r.zBottom };
    const edgePt = (side, t) => {
      const X = hw + 14, Z = hd + 14;
      return side === 0 ? [-X, (t * 2 - 1) * hd] : side === 1 ? [X, (t * 2 - 1) * hd] : side === 2 ? [(t * 2 - 1) * hw, -Z] : [(t * 2 - 1) * hw, Z];
    };
    let best = null;
    for (let tries = 0; tries < 2500 && !best; tries++) {
      const s0 = Math.floor(rnd() * 4), s1 = (s0 + 1 + Math.floor(rnd() * 3)) % 4;   // any other edge
      const a = edgePt(s0, 0.1 + rnd() * 0.8), b = edgePt(s1, 0.1 + rnd() * 0.8);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
      const amp = 3 + rnd() * 7, per = 1 + rnd() * 1.5, ph = rnd() * 6.28, amp2 = rnd() * 2.5;
      const pts = [];
      const N = Math.ceil(len / 1.2);
      let ok = true;
      for (let i = 0; i <= N && ok; i++) {
        const t = i / N;
        const m = Math.sin(t * Math.PI * 2 * per + ph) * amp + Math.sin(t * Math.PI * 7.3 + ph * 2) * amp2;
        const x = a[0] + (b[0] - a[0]) * t + nx * m, z = a[1] + (b[1] - a[1]) * t + nz * m;
        if (rectD(x, z, p) < HW + 6 || rectD(x, z, ramp) < HW + 6) ok = false;
        else if (Math.hypot(x - sp.x, z - sp.z) < HW + 12) ok = false;
        else if (pads.some(([px, pz]) => Math.hypot(x - px, z - pz) < HW + 3.8)) ok = false;
        pts.push({ x, z });
      }
      if (!ok) continue;
      // road crossings = runs of samples inside the road band
      const cross = [];
      let run = null;
      for (let i = 0; i < pts.length; i++) {
        const q = nearRoad(pts[i].x, pts[i].z);
        if (q.d < ROAD_HALF + HW) {
          if (!run) run = { n: 0, best: null };
          run.n++;
          if (!run.best || q.d < run.best.d) run.best = { d: q.d, k: q.k, i };
        } else if (run) { cross.push(run); run = null; }
      }
      if (run) cross.push(run);
      if (twin ? cross.length !== 2 : (cross.length < 1 || cross.length > (tries < 1200 ? 1 : 3))) continue;
      const out = [];
      for (const c of cross) {
        const k = c.best.k, i = c.best.i;
        if (c.best.d > 2 || k < NR * 0.06 || k > NR * 0.9 || c.n > 16) { ok = false; break; }
        const k0 = Math.max(0, k - 14), k1 = Math.min(NR, k + 14);
        const tx0 = RD[k].x - RD[k0].x, tz0 = RD[k].z - RD[k0].z, tx1 = RD[k1].x - RD[k].x, tz1 = RD[k1].z - RD[k].z;
        const straight = (tx0 * tx1 + tz0 * tz1) / (Math.hypot(tx0, tz0) * Math.hypot(tx1, tz1) || 1);
        const i0 = Math.max(0, i - 2), i1 = Math.min(pts.length - 1, i + 2);
        const rx = pts[i1].x - pts[i0].x, rz = pts[i1].z - pts[i0].z;
        const sin = Math.abs(rx * (tz0 + tz1) - rz * (tx0 + tx1)) / (Math.hypot(rx, rz) * Math.hypot(tx0 + tx1, tz0 + tz1) || 1);
        if (straight < 0.88 || sin < 0.65) { ok = false; break; }
        if (pads.some(([px, pz]) => Math.hypot(RD[k].x - px, RD[k].z - pz) < 7.5)) { ok = false; break; }
        out.push({ k, sin });
      }
      if (!ok) continue;
      if (out.some((a, i) => out.some((b, j) => j > i && Math.abs(a.k - b.k) < NR * 0.12))) continue;
      best = { pts, cross: out };
    }
    return best;
  }

  function riverDistFn(pts) {
    return (x, z) => {
      let m = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const vx = b.x - a.x, vz = b.z - a.z, l2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / l2));
        const dx = x - a.x - vx * t, dz = z - a.z - vz * t, d = dx * dx + dz * dz;
        if (d < m) m = d;
      }
      return Math.sqrt(m);
    };
  }

  // 1) carve the channel into the relief grid right after it is built (before the ground mesh)
  const origRelief = P.buildRelief;
  P.buildRelief = function () {
    origRelief.call(this);
    this.river = null;
    if (WorldLayout.theme && WorldLayout.theme.noRiver) return;               // kingdoms (js/83)
    try { this.river = pickRiver(this); } catch (e) { this.river = null; }
    if (!this.river) return;
    const rd = riverDistFn(this.river.pts);
    this.river.dist = rd;
    const g = this.rg, RD = this.roadDense;
    const roadD = (x, z) => { let m = Infinity; for (const q of RD) { const d = (x - q.x) ** 2 + (z - q.z) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
    for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
      const x = g.x0 + i * g.cell, z = g.z0 + j * g.cell;
      const d = rd(x, z);
      if (d > HW + 12) continue;
      const k = j * g.nx + i;
      let h = this.rh[k] * ss(HW + 1, HW + 11, d);           // hills open into a valley
      const keepRoad = ss(ROAD_HALF - 0.2, ROAD_HALF + 1.2, roadD(x, z));
      h -= 1.05 * (1 - ss(HW - 0.8, HW + 1.6, d)) * keepRoad; // the channel
      this.rh[k] = h;
    }
  };

  function buildRiver(w) {
    const R = w.river, kind = WorldMap.themeKind(WorldLayout.theme);
    const lava = /volcano/.test(WorldLayout.activeMapId || '');
    const pts = R.pts, n = pts.length;
    // water ribbon
    const pos = [], uv = [], idx = [];
    let v = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      if (i > 0) v += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z) / 14;
      const W = HW + 1.4;
      pos.push(pts[i].x + nx * W, 0, pts[i].z + nz * W, pts[i].x - nx * W, 0, pts[i].z - nz * W);
      uv.push(0, v, 1, v);
      if (i < n - 1) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const col = lava ? '#b8360a' : { green: '#2c7487', dry: '#2f8091', muted: '#2a5a78', snow: '#5d9fb8', dark: '#22323f' }[kind] || '#2c7487';
    const mat = new THREE.MeshStandardMaterial({
      color: col, map: rippleTex(), roughness: lava ? 0.7 : 0.12, metalness: lava ? 0 : 0.15,
      transparent: !lava, opacity: 0.9, depthWrite: true,
      emissive: lava ? new THREE.Color('#ff4a0a') : new THREE.Color('#000000'), emissiveIntensity: lava ? 0.6 : 0
    });
    if (lava) mat.emissiveMap = mat.map;
    const water = new THREE.Mesh(geo, mat);
    water.position.y = -0.4;
    water.receiveShadow = true;
    water.raycast = () => {};
    water.renderOrder = 1;
    w.group.add(water);
    R.water = water;

    // reeds on green / dry maps, away from the road
    const rnd = WorldMap.rng(w.seed ^ 0x2ee1);
    if (kind === 'green' || kind === 'dry' || kind === 'muted') {
      const reeds = [];
      for (let t = 0; t < 1500 && reeds.length < 220; t++) {
        const i = Math.floor(rnd() * n), q = pts[i];
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
        const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
        const side = rnd() < 0.5 ? -1 : 1, off = HW + 0.3 + rnd() * 1.6;
        const x = q.x - tz / tl * off * side + (rnd() - 0.5), z = q.z + tx / tl * off * side + (rnd() - 0.5);
        if (Math.abs(x) > WorldLayout.halfW + 8 || Math.abs(z) > WorldLayout.halfD + 8) continue;
        if (w.roadDense.some(r => (x - r.x) ** 2 + (z - r.z) ** 2 < 49)) continue;
        reeds.push({ x, y: w.getHeightAt(x, z), z, s: 0.6 + rnd() * 0.8, r: rnd() * 6.3, l: (rnd() - 0.5) * 0.4 });
      }
      if (reeds.length) {
        const rg = new THREE.ConeGeometry(0.07, 1.6, 4); rg.translate(0, 0.8, 0);
        const im = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }), reeds.length * 3);
        const d = new THREE.Object3D(), c = new THREE.Color(), base = new THREE.Color(kind === 'dry' ? '#9c8a4a' : '#5f7a35');
        let k = 0;
        for (const r of reeds) for (let j = 0; j < 3; j++) {
          d.position.set(r.x + (j - 1) * 0.18, r.y, r.z + ((j * 7) % 3 - 1) * 0.15);
          d.rotation.set(r.l + (j - 1) * 0.15, r.r, (j - 1) * 0.2);
          d.scale.setScalar(r.s * (0.75 + j * 0.15)); d.updateMatrix(); im.setMatrixAt(k, d.matrix);
          im.setColorAt(k++, c.copy(base).multiplyScalar(0.8 + rnd() * 0.4));
        }
        im.raycast = () => {}; im.castShadow = false; im.receiveShadow = true;
        w.group.add(im);
      }
    }

    // bridges
    const stone = kind === 'dark';
    const wood = new THREE.Color('#8a5f3a').lerp(new THREE.Color('#9a6b40'), WorldMap.goldenK(WorldLayout.theme));
    const deckCol = stone ? new THREE.Color('#6b6560') : wood;
    const plankMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true });
    const NRd = w.roadDense.length - 1;
    for (const c of R.cross) {
      const dist = c.k / NRd * w.totalLen;
      const span = Math.min(20, 2 * (HW + 2.2) / Math.max(0.8, c.sin) + 2);
      const planks = [], posts = [], rails = [], piles = [];
      const step = stone ? 0.9 : 0.46;
      for (let s = -span / 2; s <= span / 2 + 1e-3; s += step) {
        const q = w.sampleCurve(dist + s);
        planks.push({ x: q.x, y: q.y + 0.12, z: q.z, yaw: q.yaw, j: rnd() });
      }
      const pstep = span / Math.max(2, Math.round(span / 2.2));
      for (const side of [-1, 1]) {
        let prev = null;
        for (let s = -span / 2; s <= span / 2 + 1e-3; s += pstep) {
          const q = w.sampleCurve(dist + s, side * 4.75);
          posts.push({ x: q.x, y: q.y, z: q.z, yaw: q.yaw });
          if (prev) rails.push({ a: prev, b: q });
          prev = q;
          if (Math.abs(s) < span / 2 - 0.5) piles.push({ x: q.x, z: q.z, yaw: q.yaw });
        }
      }
      const d = new THREE.Object3D(), col2 = new THREE.Color();
      const add = (geo, list, fn, shadow) => {
        const im = new THREE.InstancedMesh(geo, plankMat, list.length);
        list.forEach((it, k) => { fn(it, d); d.updateMatrix(); im.setMatrixAt(k, d.matrix); im.setColorAt(k, col2.copy(deckCol).multiplyScalar(0.78 + (it.j !== undefined ? it.j : rnd()) * 0.32)); });
        im.castShadow = shadow; im.receiveShadow = true; im.raycast = () => {};
        w.group.add(im);
      };
      add(new THREE.BoxGeometry(10, stone ? 0.3 : 0.16, step * 0.92), planks, (it, o) => { o.position.set(it.x, it.y, it.z); o.rotation.set(0, it.yaw, 0); o.scale.set(1, 1, 1); }, true);
      add(new THREE.BoxGeometry(stone ? 0.6 : 0.32, 1.25, stone ? 0.6 : 0.32), posts, (it, o) => { o.position.set(it.x, it.y + 0.75, it.z); o.rotation.set(0, it.yaw, 0); o.scale.set(1, 1, 1); }, true);
      add(new THREE.BoxGeometry(stone ? 0.45 : 0.18, stone ? 0.35 : 0.16, 1), rails, (it, o) => {
        const len = Math.hypot(it.b.x - it.a.x, it.b.z - it.a.z);
        o.position.set((it.a.x + it.b.x) / 2, it.a.y + 1.25, (it.a.z + it.b.z) / 2);
        o.rotation.set(0, Math.atan2(it.b.x - it.a.x, it.b.z - it.a.z), 0); o.scale.set(1, 1, len);
      }, true);
      add(new THREE.CylinderGeometry(0.22, 0.26, 1.6, 7), piles, (it, o) => { o.position.set(it.x, -0.7, it.z); o.rotation.set(0, it.yaw, 0); o.scale.set(stone ? 2.4 : 1, 1, stone ? 2.4 : 1); }, false);
      // stone abutments where the bridge meets the banks
      const ab = [];
      for (const e of [-1, 1]) { const q = w.sampleCurve(dist + e * (span / 2 + 0.4)); ab.push({ x: q.x, y: q.y, z: q.z, yaw: q.yaw }); }
      const abMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#8f7766').lerp(new THREE.Color('#8b8f94'), 1 - WorldMap.goldenK(WorldLayout.theme)), roughness: 0.95, flatShading: true });
      for (const it of ab) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.9, 1.1), abMat);
        m.position.set(it.x, it.y - 0.18, it.z); m.rotation.y = it.yaw;
        m.castShadow = true; m.receiveShadow = true; m.raycast = () => {};
        w.group.add(m);
      }
    }
  }

  // hide props (rocks, bushes, tufts, fences, boulders, trees) that would stand in the water
  function clearWaterProps(w) {
    const R = w.river, rd = R.dist, lim = HW + 1.3;
    const v = new THREE.Vector3(), m4 = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const skip = new Set([R.water]);
    for (const ch of w.group.children.slice()) {
      if (skip.has(ch) || ch.userData.river) continue;
      if (ch.isInstancedMesh) {
        let hit = false;
        for (let k = 0; k < ch.count; k++) {
          ch.getMatrixAt(k, m4); v.setFromMatrixPosition(m4);
          if (rd(v.x, v.z) < lim && !nearRoad(w, v.x, v.z, ROAD_HALF)) { ch.setMatrixAt(k, zero); hit = true; }
        }
        if (hit) ch.instanceMatrix.needsUpdate = true;
      } else if (ch.isMesh || ch.isGroup) {
        if (ch.geometry) { if (!ch.geometry.boundingSphere) ch.geometry.computeBoundingSphere(); if (ch.geometry.boundingSphere.radius > 6) continue; }
        const x = ch.position.x, z = ch.position.z;
        if (ch !== R.water && rd(x, z) < lim && !nearRoad(w, x, z, ROAD_HALF)) ch.visible = false;
      }
    }
  }
  function nearRoad(w, x, z, d) { return w.roadDense.some(r => (x - r.x) ** 2 + (z - r.z) ** 2 < d * d); }

  const origRebuild = P.rebuild;
  P.rebuild = function () {
    origRebuild.apply(this, arguments);
    if (!this.river) return;
    try {
      const before = new Set(this.group.children);
      clearWaterProps(this);
      buildRiver(this);
      for (const ch of this.group.children) if (!before.has(ch)) ch.userData.river = true;
      // models that load later (trees, KayKit props) get the same check once, a few seconds in
      this._riverClearAt = 1;
    } catch (e) { console.warn('river', e); }
  };

  const origClouds = P.updateClouds;
  P.updateClouds = function (time) {
    if (origClouds) origClouds.call(this, time);
    const R = this.river;
    if (!R || !R.water) return;
    R.water.material.map.offset.y = -time * 0.09;
    R.water.position.y = -0.4 + Math.sin(time * 0.8) * 0.025;
    if (this._riverClearAt && time > 4) { this._riverClearAt = 0; try { clearWaterProps(this); } catch (e) {} }
  };
})();
