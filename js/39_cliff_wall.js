// Plateau cliff as a real masonry wall (Milestone 1 "no code-built primitives in view"): the four sides of the
// plateau box were one stone texture stretched over ~45 units, so the front edge read as a flat dark slab.
// Now: cut-stone courses at true scale (~0.45 m blocks), mortar joints, lit top edges, a moss / sand / snow
// lip under the plateau rim per map kind, a dirt-stained foot, and stone pilasters on plinths along each face.
// Visual only (no obstacles, no raycast), patches WorldMap.buildEnvironment. `?cliff=0` = old look.
(function () {
  if (typeof WorldMap === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]cliff=0\b/.test(location.search)) return;

  const TW = 512, TH = 256; // one tile = 2·PLATEAU_Y wide, PLATEAU_Y tall
  const KIND = {
    green: { tint: '#efe0cb', lip: ['#6f7a33', '#86903f', '#58622a'], foot: '#5a4630' },
    dry:   { tint: '#f2dcc0', lip: ['#c8a46a', '#d8b77c', '#a9844f'], foot: '#7a5a38' },
    muted: { tint: '#d9d3ca', lip: ['#6d7458', '#7f8566', '#5a604a'], foot: '#4d463e' },
    snow:  { tint: '#e3e9f0', lip: ['#f4f8fc', '#ffffff', '#dfe7ef'], foot: '#6f7a88' },
    dark:  { tint: '#a79cb6', lip: ['#3d3550', '#4b4262', '#2e283d'], foot: '#1f1a2a' }
  };
  const cache = {};

  function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function wallTex(kind) {
    if (cache[kind]) return cache[kind];
    const k = KIND[kind], r = rnd(7 + kind.length * 31);
    const c = document.createElement('canvas'); c.width = TW; c.height = TH;
    const g = c.getContext('2d');
    g.fillStyle = '#3b342d'; g.fillRect(0, 0, TW, TH); // mortar
    const lipH = 26, footH = 40, rows = 6, rowH = (TH - lipH) / rows;
    for (let row = 0; row < rows; row++) {
      const y0 = lipH + row * rowH;
      let x = -r() * 60;
      while (x < TW) {
        const w = 58 + r() * 52;
        const v = 0.72 + r() * 0.3, warm = r() * 14 - 7;
        const R = Math.round(176 * v + warm), G = Math.round(166 * v), B = Math.round(152 * v - warm);
        const x0 = x + 2.5, y = y0 + 2.5, bw = w - 5, bh = rowH - 5;
        g.fillStyle = `rgb(${R},${G},${B})`;
        g.beginPath();
        const ch = 3 + r() * 3; // chipped corners
        g.moveTo(x0 + ch, y); g.lineTo(x0 + bw - ch, y); g.lineTo(x0 + bw, y + ch); g.lineTo(x0 + bw, y + bh - ch);
        g.lineTo(x0 + bw - ch, y + bh); g.lineTo(x0 + ch, y + bh); g.lineTo(x0, y + bh - ch); g.lineTo(x0, y + ch); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,240,215,0.32)'; g.fillRect(x0 + ch, y, bw - 2 * ch, 3);          // lit top edge
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x0 + ch, y + bh - 3, bw - 2 * ch, 3);      // shadowed bottom edge
        g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x0 + bw - 3, y + ch, 3, bh - 2 * ch);
        for (let i = 0; i < 14; i++) { // speckle + small cracks
          g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.08)';
          g.fillRect(x0 + r() * bw, y + r() * bh, 2 + r() * 4, 1 + r() * 2);
        }
        if (r() < 0.18) { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1; g.beginPath(); const cx = x0 + r() * bw;
          g.moveTo(cx, y + 2); g.lineTo(cx + r() * 10 - 5, y + bh * 0.5); g.lineTo(cx + r() * 12 - 6, y + bh - 2); g.stroke(); }
        x += w;
      }
    }
    // dirt-stained foot
    const fg = g.createLinearGradient(0, TH - footH, 0, TH);
    fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, k.foot);
    g.fillStyle = fg; g.fillRect(0, TH - footH, TW, footH);
    // lip under the rim: shadow band, then moss/sand/snow with drips
    const sg = g.createLinearGradient(0, lipH - 4, 0, lipH + 22);
    sg.addColorStop(0, 'rgba(0,0,0,0.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sg; g.fillRect(0, lipH - 4, TW, 26);
    for (let x = 0; x < TW; x += 3) {
      g.fillStyle = k.lip[(r() * 3) | 0];
      const d = lipH - 6 + r() * 8 + (r() < 0.12 ? 8 + r() * 22 : 0);
      g.fillRect(x, 0, 4, d);
    }
    // wrap seam: copy left 8px stripe blend is unnecessary since blocks tile by row offset; keep as is
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    return (cache[kind] = t);
  }

  const orig = WorldMap.prototype.buildEnvironment;
  WorldMap.prototype.buildEnvironment = function () {
    orig.apply(this, arguments);
    try { dressCliff(this); } catch (e) { console.warn('cliff wall', e); }
  };

  function dressCliff(wm) {
    const p = WorldLayout.plateau, H = p.y;
    const cliff = wm.group.children.find(o => o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry' &&
      o.material && o.material.map === wm.lib.stoneTex && Math.abs(o.geometry.parameters.height - H) < 1e-3);
    if (!cliff) return;
    const kind = WorldMap.themeKind(WorldLayout.theme);
    const base = wallTex(kind);
    const { width: W, depth: D } = cliff.geometry.parameters;
    const tileW = H * 2;
    const sideMat = (len, phase) => {
      const t = base.clone(); t.needsUpdate = true;
      t.repeat.set(len / tileW, 1); t.offset.set(phase, 0);
      return new THREE.MeshStandardMaterial({ map: t, color: KIND[kind].tint, roughness: 0.93 });
    };
    const top = cliff.material;
    // BoxGeometry groups: +x, -x, +y, -y, +z, -z
    cliff.material = [sideMat(D, 0.13), sideMat(D, 0.61), top, top, sideMat(W, 0.37), sideMat(W, 0.84)];

    // stone pilasters every ~8 units, kept off the ramp and the road
    const r = WorldLayout.ramp, roads = wm.roadSamples || [];
    const clear = (x, z) => {
      if (x > r.xCenter - r.halfWidth - 2 && x < r.xCenter + r.halfWidth + 2 && z > r.zTop - 2 && z < r.zBottom + 2) return false;
      for (const q of roads) if (Math.hypot(q.x - x, q.z - z) < 6.2) return false;
      return true;
    };
    const pilMat = sideMat(1.4, 0.5); pilMat.map.repeat.set(0.25, 1);
    const capMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(KIND[kind].tint).multiplyScalar(0.8), map: wm.lib.stoneTex, roughness: 0.9 });
    const pil = new THREE.BoxGeometry(1.3, H + 0.1, 0.55), cap = new THREE.BoxGeometry(1.7, 0.6, 0.9);
    const spots = [];
    const cx = cliff.position.x, cz = cliff.position.z, hx = W / 2, hz = D / 2;
    for (const s of [1, -1]) {
      for (let a = -hx + 4; a <= hx - 4; a += 8) spots.push({ x: cx + a, z: cz + s * hz, ry: 0, out: s, axis: 'z' });
      for (let a = -hz + 4; a <= hz - 4; a += 8) spots.push({ x: cx + s * hx, z: cz + a, ry: Math.PI / 2, out: s, axis: 'x' });
    }
    const grp = new THREE.Group(); grp.name = 'cliffPilasters';
    for (const sp of spots) {
      const ox = sp.axis === 'x' ? sp.out * 0.22 : 0, oz = sp.axis === 'z' ? sp.out * 0.22 : 0;
      if (!clear(sp.x + ox * 4, sp.z + oz * 4)) continue;
      const m = new THREE.Mesh(pil, pilMat); m.position.set(sp.x + ox, (H + 0.1) / 2 - 0.05, sp.z + oz); m.rotation.y = sp.ry;
      m.castShadow = true; m.receiveShadow = true; m.raycast = () => {};
      const c = new THREE.Mesh(cap, capMat); c.position.set(sp.x + ox * 1.6, 0.25, sp.z + oz * 1.6); c.rotation.y = sp.ry; c.raycast = () => {};
      c.castShadow = true;
      grp.add(m, c);
    }
    wm.group.add(grp);
  }
})();
