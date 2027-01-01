// =========================================================================
// 7. WORLD MAP (3x Expanded Free-Roam Terrain & Path Provider)
// =========================================================================
class WorldMap {
  constructor(scene, lib) {
    this.scene = scene;
    this.lib = lib;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.obstacles = []; // {x, z, r}
    this.rebuild();
  }

  rebuild() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.obstacles = [];
    const pts = WorldLayout.roadWaypointsBase.map(
      ([bx, bz]) => new THREE.Vector3(bx * SCALE, 0.12, bz * SCALE)
    );
    // Smoothly raise final ramp points onto the plateau height
    pts[pts.length - 3].y = WorldLayout.plateau.y * 0.45;
    pts[pts.length - 2].y = WorldLayout.plateau.y + 0.08;
    pts[pts.length - 1].y = WorldLayout.plateau.y + 0.08;

    this.curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
    this.totalLen = this.curve.getLength();
    this.roadSamples = [];
    for (let i = 0; i <= 120; i++) {
      this.roadSamples.push(this.curve.getPointAt(i / 120));
    }
    this.buildRelief();
    this.buildEnvironment();
    this.buildProps();
    this.buildCourtyard();
    this.castleParts = this.buildCastle();
    // KayKit castle (CC0) replaces the code keep once loaded; the code keep stays if the file is missing
    const kc = ModelLibrary.load('kk_castle_blue');
    const swapCastle = e => {
      if (!e.scene) return;
      const grp = this.castleParts.group, m = e.scene.clone(true);
      m.scale.setScalar(3.3);
      m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      grp.children.slice().forEach(c => grp.remove(c)); grp.add(m);
    };
    if (kc.scene || kc.failed) swapCastle(kc); else kc.waiters.push(swapCastle);
    this.cloudK = { green: 0.26, dry: 0.24, muted: 0.2, snow: 0.16, dark: 0.12 }[WorldMap.themeKind(WorldLayout.theme)];
    this.patchClouds();
  }

  // Drifting cloud shadows (art direction: golden-hour diorama). One shared tileable
  // soft-blob texture, sampled in world XZ inside the fragment shader of every world
  // material and scrolled by the wind; darkens toward warm brown. Visual only.
  static cloudTex() {
    if (WorldMap._cloudTex) return WorldMap._cloudTex;
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
    const rnd = WorldMap.rng(9137);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 7; k++) {                       // 7 clouds, each a cluster of puffs
      const cx = rnd() * N, cy = rnd() * N, n = 5 + Math.floor(rnd() * 5);
      for (let j = 0; j < n; j++) {
        const x = cx + (rnd() - 0.5) * 70, y = cy + (rnd() - 0.5) * 38, r = 16 + rnd() * 26;
        for (let ox = -N; ox <= N; ox += N) for (let oy = -N; oy <= N; oy += N) {   // wrap so it tiles
          const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          gr.addColorStop(0, 'rgba(255,255,255,0.42)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
        }
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    WorldMap._cloudTex = t;
    WorldMap.cloudU = { uCloudMap: { value: t }, uCloudOff: { value: new THREE.Vector2() }, uCloudK: { value: 0.24 } };
    return t;
  }

  static patchCloudMat(mat) {
    if (!mat || mat.userData.cloud || !(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial || mat.isMeshPhongMaterial)) return;
    if (mat.transparent && mat.opacity < 0.95) return;   // holograms, glows, water
    mat.userData.cloud = true;
    WorldMap.cloudTex();
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      Object.assign(sh.uniforms, WorldMap.cloudU);
      sh.vertexShader = 'varying vec2 vCloudXZ;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 cWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cWp = instanceMatrix * cWp;
        #endif
        cWp = modelMatrix * cWp; vCloudXZ = cWp.xz;`);
      sh.fragmentShader = 'uniform sampler2D uCloudMap; uniform vec2 uCloudOff; uniform float uCloudK; varying vec2 vCloudXZ;\n' +
        sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { float cd = texture2D(uCloudMap, vCloudXZ * 0.0085 + uCloudOff).r;
          cd = smoothstep(0.32, 0.72, cd) * uCloudK;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.58, 0.56), cd / 0.4); }`);
    };
    mat.customProgramCacheKey = () => 'cloud' + (prev ? prev.toString().length : 0);
    // js/58_static_batch.js may bake meshes with this material to world space: the cloud patch only reads world
    // positions, so that is safe unless another shader patch came before it
    mat.userData.cloudOnly = prev === THREE.Material.prototype.onBeforeCompile; mat.userData.cloudFn = mat.onBeforeCompile;
    mat.needsUpdate = true;
  }

  // Patch every material under the world group (GLB props arrive later, so the
  // engine loop calls this again for a while).
  patchClouds() {
    this.group.traverse(o => {
      if (!o.isMesh || !o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(WorldMap.patchCloudMat);
    });
  }

  updateClouds(time) {
    if (!WorldMap.cloudU) return;
    WorldMap.cloudU.uCloudK.value = this.cloudK || 0.2;
    WorldMap.cloudU.uCloudOff.value.set(time * 0.0085 * 1.3, time * 0.0085 * 0.55);   // ~1.4 units/s breeze
    if (time - (this._cloudPatchT || -9) > 1 && (this._cloudPatches = (this._cloudPatches || 0) + 1) < 20) {
      this._cloudPatchT = time; this.patchClouds();
    }
  }

  sampleCurve(dist, laneOffset = 0, road = 0) {
    if (road && this.roadAt) return this.roadAt(dist, laneOffset, road);     // a kingdom's second gate or flight path (js/83)
    const u = Math.max(0, Math.min(1, dist / this.totalLen));
    const p = this.curve.getPointAt(u);
    const t = this.curve.getTangentAt(u);
    const nx = -t.z, nz = t.x;
    const nl = Math.hypot(nx, nz) || 1;
    return {
      x: p.x + (nx / nl) * laneOffset,
      y: p.y,
      z: p.z + (nz / nl) * laneOffset,
      yaw: Math.atan2(t.x, t.z),
      u
    };
  }

  // Seamless height query across the ENTIRE 3x map so the King can roam everywhere!
  getHeightAt(x, z) {
    const p = WorldLayout.plateau;
    const r = WorldLayout.ramp;
    const inPlateau = x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ;
    if (inPlateau) return p.y;

    // Smooth ramp transition on the west side
    if (Math.abs(x - r.xCenter) <= r.halfWidth && z >= r.zTop && z <= r.zBottom) {
      const t = (r.zBottom - z) / (r.zBottom - r.zTop);
      return Math.max(0, Math.min(p.y, t * p.y));
    }
    // Gentle cliff skirt drop-off outside plateau
    const dx = Math.max(p.minX - x, 0, x - p.maxX);
    const dz = Math.max(p.minZ - z, 0, z - p.maxZ);
    const d = Math.hypot(dx, dz);
    if (d < 3.6) return p.y * (1 - d / 3.6);
    return this.reliefAt(x, z);
  }

  // Organic rock / bush shapes for the scattered props (instead of bare dodecahedra / icosahedra).
  // kind 'rock': noise-dented icosahedron with flat base, ledges and vertex light (lit tops, dark feet);
  // kind 'bush': three overlapping lumpy blobs with dark inner shade. variant 0..2 changes the shape.
  static propGeo(kind, variant) {
    const key = kind + variant;
    WorldMap._propGeo = WorldMap._propGeo || {};
    if (WorldMap._propGeo[key]) return WorldMap._propGeo[key];
    const rnd = WorldMap.rng(0x51c0de + variant * 977 + (kind === 'bush' ? 4242 : 0));
    const ph = [rnd() * 9, rnd() * 9, rnd() * 9, rnd() * 9, rnd() * 9, rnd() * 9];
    const noise = (x, y, z) => Math.sin(x * 2.3 + ph[0]) * Math.sin(y * 2.9 + ph[1]) * Math.sin(z * 2.1 + ph[2]) * 0.6
      + Math.sin(x * 5.1 + z * 3.7 + ph[3]) * Math.sin(y * 4.3 + ph[4]) * 0.25 + Math.sin((x - z) * 7.3 + y * 6.1 + ph[5]) * 0.12;
    const pos = [], colr = [];
    const blob = (cx, cy, cz, r, detail, amp, flatBase) => {
      const g = new THREE.IcosahedronGeometry(1, detail);
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        let x = a.getX(i), y = a.getY(i), z = a.getZ(i);
        let d = 1 + noise(x, y, z) * amp;
        if (kind === 'rock') {
          // ledges: squash bands so the rock reads as layered stone
          y = Math.round(y * 3.2) / 3.2 * 0.35 + y * 0.65;
          if (flatBase && y < -0.35) y = -0.35 - (y + 0.35) * 0.15;
        }
        pos.push(cx + x * d * r, cy + y * d * r, cz + z * d * r);
      }
      g.dispose();
    };
    if (kind === 'rock') {
      const sx = 0.85 + rnd() * 0.3, sz = 0.85 + rnd() * 0.3;
      blob(0, 0, 0, 1, 1, 0.32, true);
      for (let i = 0; i < pos.length; i += 3) { pos[i] *= sx; pos[i + 2] *= sz; }
      if (variant === 2) blob(0.7, -0.2, 0.3, 0.55, 1, 0.3, true);   // a chipped-off chunk leaning on it
    } else {
      blob(0, 0, 0, 0.8, 1, 0.22, false);
      blob(0.55, -0.15, 0.2 + rnd() * 0.2, 0.6, 1, 0.25, false);
      blob(-0.45, -0.2, -0.35 + rnd() * 0.2, 0.55 + variant * 0.05, 1, 0.25, false);
    }
    // per-face colour (flat look): light from above, dark feet, a little speckle
    for (let i = 0; i < pos.length; i += 9) {
      const ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2];
      const bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const up = ny / (Math.hypot(nx, ny, nz) || 1);
      const my = (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3;
      let v;
      if (kind === 'rock') v = 0.78 + Math.max(0, up) * 0.3 + (my < -0.2 ? -0.18 : 0) + (rnd() - 0.5) * 0.1;
      else v = 0.62 + Math.max(0, up) * 0.42 + my * 0.2 + (rnd() - 0.5) * 0.12;
      for (let k = 0; k < 3; k++) colr.push(v, v, v);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    geo.computeVertexNormals();
    return (WorldMap._propGeo[key] = geo);
  }

  // ---- Terrain relief: gentle hills away from the road. Exactly 0 on and near the road, pads,
  // plateau, ramp, spawn gate and pond, so gameplay (path, pads, ranges) stays identical. ----
  static rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  buildRelief() {
    const key = (WorldLayout.activeMapId || 'map') + JSON.stringify(WorldLayout.roadWaypointsBase[0]);
    let seed = 2166136261;
    for (let i = 0; i < key.length; i++) seed = Math.imul(seed ^ key.charCodeAt(i), 16777619);
    this.seed = seed >>> 0;
    const rnd = WorldMap.rng(this.seed);

    // value-noise lattice (smooth, seeded)
    const L = 16, lat = [];
    for (let i = 0; i < L * L; i++) lat.push(rnd());
    const vn = (x, z) => {
      const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
      const g = (i, j) => lat[((((zi + j) % L) + L) % L) * L + ((((xi + i) % L) + L) % L)];
      const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
      const a = g(0, 0) + (g(1, 0) - g(0, 0)) * sx, b = g(0, 1) + (g(1, 1) - g(0, 1)) * sx;
      return a + (b - a) * sz;
    };
    const ox = rnd() * 50, oz = rnd() * 50;
    const noise = (x, z) => vn(x / 15 + ox, z / 15 + oz) * 0.72 + vn(x / 6.5 + oz, z / 6.5 + ox) * 0.28;

    // dense road samples for distance tests
    this.roadDense = [];
    for (let i = 0; i <= 360; i++) this.roadDense.push(this.curve.getPointAt(i / 360));
    if (this.moreRoads) this.moreRoads();                                    // kingdoms (js/83): roads from other gates
    const roadDist = (x, z) => {
      let m = Infinity;
      for (const r of this.roadDense) { const d = (x - r.x) * (x - r.x) + (z - r.z) * (z - r.z); if (d < m) m = d; }
      return Math.sqrt(m);
    };
    const p = WorldLayout.plateau, r = WorldLayout.ramp;
    const sp = this.curve.getPointAt(0);
    const pads = WorldLayout.initialPads.map(pd => [pd.bx * SCALE, pd.bz * SCALE]);
    const pondX = -14 * SCALE, pondZ = 11 * SCALE;
    this.hasPond = this.roadSamples.reduce((m, rs) => Math.min(m, Math.hypot(pondX - rs.x, pondZ - rs.z)), Infinity) >= 11.5 && !(WorldLayout.theme && WorldLayout.theme.noRiver);
    const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    this.keepOut = (x, z) => {
      let m = ss(6.2, 15, roadDist(x, z));
      const dx = Math.max(p.minX - x, 0, x - p.maxX), dz = Math.max(p.minZ - z, 0, z - p.maxZ);
      m *= ss(4.5, 11, Math.hypot(dx, dz));
      const rx = Math.max(Math.abs(x - r.xCenter) - r.halfWidth, 0), rz = Math.max(r.zTop - z, 0, z - r.zBottom);
      m *= ss(3, 8, Math.hypot(rx, rz));
      m *= ss(10, 18, Math.hypot(x - sp.x, z - sp.z));
      for (const [px, pz] of pads) m *= ss(5, 10, Math.hypot(x - px, z - pz));
      if (this.hasPond) m *= ss(11, 16, Math.hypot(x - pondX, z - pondZ));
      return m;
    };
    const amp = 6.5;
    const hw = WorldLayout.halfW, hd = WorldLayout.halfD;
    const W = hw * 2 + 28, D = hd * 2 + 28, cell = 1.5;
    this.rg = { x0: -W / 2, z0: -D / 2, cell, nx: Math.ceil(W / cell) + 1, nz: Math.ceil(D / cell) + 1 };
    this.rh = new Float32Array(this.rg.nx * this.rg.nz);
    for (let j = 0; j < this.rg.nz; j++) {
      for (let i = 0; i < this.rg.nx; i++) {
        const x = this.rg.x0 + i * cell, z = this.rg.z0 + j * cell;
        const edge = ss(0.72, 1.12, Math.max(Math.abs(x) / hw, Math.abs(z) / hd));
        const n = (noise(x, z) - 0.47) * 2.2;   // roughly -1..1: hills and dips
        this.rh[j * this.rg.nx + i] = Math.max(-2.6, amp * (n * 0.85 + edge * 0.6)) * this.keepOut(x, z);
      }
    }
    if (this.shapeLand) this.shapeLand();                                    // kingdoms (js/83): seas, islands, high mountains
  }

  reliefAt(x, z) {
    const g = this.rg;
    if (!g) return 0;
    const fx = Math.max(0, Math.min(g.nx - 1.001, (x - g.x0) / g.cell));
    const fz = Math.max(0, Math.min(g.nz - 1.001, (z - g.z0) / g.cell));
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const h = this.rh, n = g.nx;
    const a = h[j * n + i] + (h[j * n + i + 1] - h[j * n + i]) * tx;
    const b = h[(j + 1) * n + i] + (h[(j + 1) * n + i + 1] - h[(j + 1) * n + i]) * tx;
    return a + (b - a) * tz;
  }

  // Low-poly instanced props (rocks, bushes, grass tufts, road-edge stones), colored from the map theme.
  buildProps() {
    const rnd = WorldMap.rng(this.seed ^ 0x9e3779b9);
    const theme = WorldLayout.theme;
    const base = new THREE.Color(theme && theme.valleyColor ? theme.valleyColor : '#267f3b');
    const mix = (hex, k) => base.clone().lerp(new THREE.Color(hex), k);
    const p = WorldLayout.plateau;
    const hw = WorldLayout.halfW - 3, hd = WorldLayout.halfD - 3;
    const onPlateau = (x, z, pad = 0) => x >= p.minX - pad && x <= p.maxX + pad && z >= p.minZ - pad && z <= p.maxZ + pad;
    const nearRoad = (x, z, d) => this.roadDense.some(r => (x - r.x) * (x - r.x) + (z - r.z) * (z - r.z) < d * d);
    const nearPad = (x, z, d) => WorldLayout.initialPads.some(pd => Math.hypot(x - pd.bx * SCALE, z - pd.bz * SCALE) < d);
    const wet = (x, z) => !!(theme && (theme.noBush || theme.liquid && this.reliefAt(x, z) < theme.liquid.y));
    const sp = this.curve.getPointAt(0);
    const c = WorldLayout.castle;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    const place = (geo, mat, list, shadow, tint) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, k) => {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(it.rx || 0, it.ry, it.rz || 0);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        im.setMatrixAt(k, dummy.matrix);
        col.copy(tint).multiplyScalar(0.85 + rnd() * 0.3);
        im.setColorAt(k, col);
      });
      im.castShadow = shadow; im.receiveShadow = true;
      im.raycast = () => {};   // keep meteor aiming on the ground
      this.group.add(im);
    };
    const flat = c0 => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true });
    // Rocks and bushes: three shape variants each, vertex-lit (?rocks=code = old dodecahedra)
    const codeRocks = /[?&]rocks=code/.test(location.search);
    const propMat = () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true, vertexColors: true });
    const place3 = (kind, oldGeo, list, shadow, tint) => {
      if (codeRocks) return place(oldGeo, flat(), list, shadow, tint);
      const mat = propMat();
      for (let v = 0; v < 3; v++) place(WorldMap.propGeo(kind, v), mat, list.filter((_, k) => k % 3 === v), shadow, tint);
    };

    // Rocks and boulders (away from road)
    const rocks = [];
    for (let t = 0; t < 900 && rocks.length < 60; t++) {
      const x = (rnd() * 2 - 1) * hw, z = (rnd() * 2 - 1) * hd;
      if (this.keepOut(x, z) < 0.35) continue;
      const s = 0.5 + rnd() * rnd() * 2.1;
      rocks.push({ x, y: this.getHeightAt(x, z) + s * 0.15, z, ry: rnd() * 6.3, rx: rnd() * 0.5, sx: s * (0.9 + rnd() * 0.6), sy: s * (0.55 + rnd() * 0.35), sz: s * (0.9 + rnd() * 0.5) });
    }
    place3('rock', new THREE.DodecahedronGeometry(1, 0), rocks, true, mix('#8b8f94', 0.72));

    // Bushes
    const bushes = [];
    for (let t = 0; t < 900 && bushes.length < 70; t++) {
      const x = (rnd() * 2 - 1) * hw, z = (rnd() * 2 - 1) * hd;
      if (wet(x, z) || onPlateau(x, z, 3) || nearRoad(x, z, 7) || nearPad(x, z, 5) || Math.hypot(x - sp.x, z - sp.z) < 10) continue;
      const s = 0.7 + rnd() * 0.8;
      bushes.push({ x, y: this.getHeightAt(x, z) + s * 0.25, z, ry: rnd() * 6.3, sx: s * (1 + rnd() * 0.5), sy: s * 0.75, sz: s * (1 + rnd() * 0.4) });
    }
    place3('bush', new THREE.IcosahedronGeometry(1, 1), bushes, true, this.foliage.mid.clone().multiplyScalar(0.85));

    // Grass tufts (valley + plateau rim), no shadows
    const tuftGeo = (() => {
      const pos = [], nor = [];
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * Math.PI * 2 + 0.4, ca = Math.cos(a), sa = Math.sin(a), h = 0.48 + (k % 3) * 0.12;
        const bx = ca * 0.08, bz = sa * 0.08, px = -sa * 0.07, pz = ca * 0.07;
        pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, ca * 0.3, h, sa * 0.3);
        for (let v = 0; v < 3; v++) nor.push(0, 1, 0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      return g;
    })();
    const tufts = [];
    for (let t = 0; t < 4000 && tufts.length < 650; t++) {
      const x = (rnd() * 2 - 1) * hw, z = (rnd() * 2 - 1) * hd;
      let y;
      if (onPlateau(x, z, 0)) {
        if (!onPlateau(x, z, -1.2) || nearPad(x, z, 3.5) || Math.hypot(x - c.x, z - c.z) < 6) continue;
        if (rnd() > 0.2) continue;
        y = p.y + 0.05;
      } else {
        if (wet(x, z) || onPlateau(x, z, 1.5) || nearRoad(x, z, 5.4) || nearPad(x, z, 3.5)) continue;
        y = this.getHeightAt(x, z);
      }
      const s = 0.6 + rnd() * 0.6;
      tufts.push({ x, y, z, ry: rnd() * 6.3, sx: s, sy: s * (0.8 + rnd() * 0.5), sz: s });
    }
    place(tuftGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide }), tufts, false, this.foliage.kind === 'green' ? this.foliage.top.clone().lerp(new THREE.Color('#b59a52'), 0.5) : base.clone().lerp(this.foliage.mid, 0.5).offsetHSL(0, 0, 0.06));

    // Plateau rim: a low stone border along the top edge (gaps where the road and pads are)
    const rim = [];
    for (const side of [0, 1, 2, 3]) {
      const alongX = side < 2;
      const a0 = alongX ? p.minX : p.minZ, a1 = alongX ? p.maxX : p.maxZ;
      for (let a = a0 + 0.6; a <= a1 - 0.6; a += 1.15) {
        const x = alongX ? a : (side === 2 ? p.minX + 0.25 : p.maxX - 0.25);
        const z = alongX ? (side === 0 ? p.minZ + 0.25 : p.maxZ - 0.25) : a;
        if (nearRoad(x, z, 5.2) || nearPad(x, z, 2.6) || Math.hypot(x - c.x, z - c.z) < 7) continue;
        const h = 0.35 + rnd() * 0.25;
        rim.push({ x, y: p.y + h * 0.5, z, ry: (alongX ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.12, sx: 0.5 + rnd() * 0.08, sy: h, sz: 0.32 });
      }
    }
    // Fort wall (art direction step 2: warm stone battlements + corner turrets); ?wall=0 = old low stone border.
    // Same gaps as the old border (road, pads, castle); own rng so every other prop keeps its place.
    if (/[?&]wall=0/.test(location.search)) place(new THREE.BoxGeometry(2, 1, 2), flat(), rim, true, new THREE.Color('#9aa3ad'));
    else this.buildFortWall(p, (x, z) => !(nearRoad(x, z, 5.2) || nearPad(x, z, 2.6) || Math.hypot(x - c.x, z - c.z) < 7),
      (x, z) => !(nearRoad(x, z, 5.6) || nearPad(x, z, 3.4) || Math.hypot(x - c.x, z - c.z) < 8));

    // Road-edge stones: a loose border on both sides of the path
    const edge = [];
    const N = Math.floor(this.totalLen / 1.5);
    for (let i = 2; i < N - 2; i++) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.25) continue;
        const q = this.sampleCurve(i * 1.5 + rnd() * 0.8, side * (4.9 + rnd() * 0.5));
        if (onPlateau(q.x, q.z, 1) || nearPad(q.x, q.z, 3.2) || Math.hypot(q.x - sp.x, q.z - sp.z) < 6) continue;
        if (q.y > 0.3) continue;   // skip the ramp section
        const s = 0.22 + rnd() * 0.25;
        edge.push({ x: q.x, y: 0.05, z: q.z, ry: rnd() * 6.3, rx: rnd(), sx: s * 1.3, sy: s * 0.7, sz: s });
      }
    }
    place(new THREE.DodecahedronGeometry(1, 0), flat(), edge, false, mix('#a8a29e', 0.75));

    // Wooden rail fences along stretches of the road (art direction step 3): runs of posts with two rails,
    // gaps between runs, never on the ramp, plateau, pads or spawn. Visual only.
    const wood = new THREE.Color('#8a5f3a').lerp(new THREE.Color('#9a6b40'), WorldMap.goldenK(theme));
    const posts = [], rails = [];
    for (const side of [-1, 1]) {
      let d = 6 + rnd() * 10;
      while (d < this.totalLen - 8) {
        const run = 4 + Math.floor(rnd() * 6), step = 2.1;
        let prev = null;
        for (let k = 0; k <= run; k++, d += step) {
          const q = this.sampleCurve(d, side * 6.1);
          const ok = q.y <= 0.3 && !onPlateau(q.x, q.z, 1.5) && !nearPad(q.x, q.z, 3.6) &&
            Math.hypot(q.x - sp.x, q.z - sp.z) > 8 && !nearRoad(q.x, q.z, 5.7) &&
            Math.abs(q.x) < hw + 2 && Math.abs(q.z) < hd + 2;
          if (!ok) { prev = null; continue; }
          const y = this.getHeightAt(q.x, q.z);
          posts.push({ x: q.x, y: y + 0.5, z: q.z, ry: rnd() * 0.3, rz: (rnd() - 0.5) * 0.08, sx: 0.19, sy: 1.05, sz: 0.19 });
          if (prev) {
            const dx = q.x - prev.x, dz = q.z - prev.z, len = Math.hypot(dx, dz);
            if (len < 3.2) {
              const ry = -Math.atan2(dz, dx), my = (y + prev.y) / 2;
              for (const h of [0.42, 0.8]) rails.push({ x: (q.x + prev.x) / 2, y: my + h, z: (q.z + prev.z) / 2, ry, rz: (rnd() - 0.5) * 0.06 + Math.atan2(y - prev.y, len), sx: len + 0.12, sy: 0.11, sz: 0.09 });
            }
          }
          prev = { x: q.x, y, z: q.z };
        }
        d += 6 + rnd() * 16;   // gap before the next run
      }
    }
    const box = new THREE.BoxGeometry(1, 1, 1);
    place(box, flat(), posts, true, wood);
    place(box, flat(), rails, true, wood.clone().multiplyScalar(1.12));

    // Big faceted boulders in small clusters just outside the road edge, mostly on bends
    const boulders = [];
    for (let t = 0; t < 400 && boulders.length < 26; t++) {
      const d = 10 + rnd() * (this.totalLen - 20);
      const u = d / this.totalLen, bend = this.curve.getTangentAt(Math.max(0, u - 0.02)).angleTo(this.curve.getTangentAt(Math.min(1, u + 0.02)));
      if (bend < 0.12 && rnd() < 0.75) continue;
      const side = rnd() < 0.5 ? -1 : 1;
      const q = this.sampleCurve(d, side * (7.6 + rnd() * 2.2));
      if (q.y > 0.3 || onPlateau(q.x, q.z, 2.5) || nearPad(q.x, q.z, 7.5) || nearRoad(q.x, q.z, 7) || Math.hypot(q.x - sp.x, q.z - sp.z) < 10) continue;
      const n = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const s = k === 0 ? 1.4 + rnd() * 1.2 : 0.6 + rnd() * 0.6;
        const x = q.x + (k ? (rnd() - 0.5) * 3 : 0), z = q.z + (k ? (rnd() - 0.5) * 3 : 0);
        if (nearRoad(x, z, 6.6) || nearPad(x, z, 4.5 + s * 1.4)) continue;   // whole rock clear of the pad (towers sit beside the road since Dec 24)
        boulders.push({ x, y: this.getHeightAt(x, z) + s * 0.2, z, ry: rnd() * 6.3, rx: rnd() * 0.4, rz: rnd() * 0.3, sx: s * (1 + rnd() * 0.4), sy: s * (0.7 + rnd() * 0.3), sz: s * (0.9 + rnd() * 0.4) });
      }
    }
    place3('rock', new THREE.DodecahedronGeometry(1, 0), boulders, true, new THREE.Color('#8f7766').lerp(mix('#8b8f94', 0.72), 1 - WorldMap.goldenK(theme)));
  }

  // ---- Castle courtyard: cobbled paths castle→pads, torches, banners, supply piles (visual only) ----
  // Battlement wall along the plateau edge: stone blocks with a cap and merlons, pillars at the ends of each run,
  // round turrets with conical red/teal roofs on free corners. Visual only (raycast off, no obstacles).
  buildFortWall(p, ok, okCorner) {
    const rnd = WorldMap.rng(this.seed ^ 0x2f6a1c37);
    const theme = WorldLayout.theme, g = WorldMap.goldenK(theme);
    const stone = new THREE.Color('#9aa3ad').lerp(new THREE.Color('#b39478'), g);
    const capC = stone.clone().multiplyScalar(0.78), pillarC = stone.clone().multiplyScalar(0.92);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, flatShading: true });
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const inst = (geo, list, tint, shadow) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, k) => {
        dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(0, it.ry, 0); dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix);
        col.copy(tint).multiplyScalar(0.86 + rnd() * 0.24); im.setColorAt(k, col);
      });
      im.castShadow = shadow; im.receiveShadow = true; im.raycast = () => {};
      this.group.add(im);
    };
    const STEP = 1.15, IN = 0.32, H = 0.82, T = 0.44, Y = p.y;
    const blocks = [], caps = [], merlons = [], pillars = [], tops = [];
    const pillar = (x, z, ry) => {
      pillars.push({ x, y: Y + 0.72, z, ry, sx: 0.74, sy: 1.44, sz: 0.74 });
      tops.push({ x, y: Y + 1.44 + 0.2, z, ry: ry + Math.PI / 4, sx: 0.6, sy: 0.4, sz: 0.6 });
    };
    for (const side of [0, 1, 2, 3]) {
      const alongX = side < 2, ry = alongX ? 0 : Math.PI / 2;
      const a0 = alongX ? p.minX : p.minZ, a1 = alongX ? p.maxX : p.maxZ;
      const at = a => alongX ? { x: a, z: side === 0 ? p.minZ + IN : p.maxZ - IN } : { x: side === 2 ? p.minX + IN : p.maxX - IN, z: a };
      let run = [];
      const flush = () => {
        if (run.length >= 2) {
          for (const a of run) {
            const q = at(a);
            blocks.push({ x: q.x, y: Y + H / 2, z: q.z, ry, sx: STEP + 0.02, sy: H, sz: T });
            caps.push({ x: q.x, y: Y + H + 0.05, z: q.z, ry, sx: STEP + 0.02, sy: 0.1, sz: T + 0.12 });
            merlons.push({ x: q.x, y: Y + H + 0.1 + 0.18, z: q.z, ry, sx: 0.52, sy: 0.36, sz: T });
          }
          const s = at(run[0] - STEP / 2), e = at(run[run.length - 1] + STEP / 2);
          pillar(s.x, s.z, ry); pillar(e.x, e.z, ry);
        }
        run = [];
      };
      for (let a = a0 + 0.6; a <= a1 - 0.6; a += STEP) {
        const q = at(a);
        if (ok(q.x, q.z)) run.push(a); else flush();
      }
      flush();
    }
    const box = new THREE.BoxGeometry(1, 1, 1);
    inst(box, blocks, stone, true); inst(box, caps, capC, false); inst(box, merlons, stone, true);
    inst(box, pillars, pillarC, true); inst(new THREE.ConeGeometry(1, 1, 4), tops, capC, false);

    // Corner turrets
    const roofs = ['#c57560', '#3f8f97'];
    let k = 0;
    for (const [x, z] of [[p.minX, p.minZ], [p.maxX, p.minZ], [p.minX, p.maxZ], [p.maxX, p.maxZ]]) {
      const cx = x + (x === p.minX ? 0.7 : -0.7), cz = z + (z === p.minZ ? 0.7 : -0.7);
      if (!okCorner(cx, cz)) { k++; continue; }
      const t = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 2.3, 8), new THREE.MeshStandardMaterial({ color: pillarC, roughness: 0.92, flatShading: true }));
      body.position.y = 1.15;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 0.14, 8), new THREE.MeshStandardMaterial({ color: capC, roughness: 0.92, flatShading: true }));
      ring.position.y = 2.36;
      t.add(body, ring);
      for (let i = 0; i < 8; i++) {
        const m = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: stone, roughness: 0.92, flatShading: true }));
        const an = (i + 0.5) / 8 * Math.PI * 2;
        m.position.set(Math.cos(an) * 0.98, 2.6, Math.sin(an) * 0.98); m.rotation.y = -an; m.scale.set(0.3, 0.36, 0.4);
        t.add(m);
      }
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.5, 8), new THREE.MeshStandardMaterial({ color: new THREE.Color(roofs[k % 2]).lerp(new THREE.Color('#8a6a5a'), 0.15 * (1 - g)), roughness: 0.8, flatShading: true }));
      roof.position.y = 3.15;
      t.add(roof);
      t.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.raycast = () => {}; } });
      t.position.set(cx, Y, cz);
      this.group.add(t);
      k++;
    }
  }

  // Fills the empty plateau so the screen centre reads as a lived-in fort. Nothing here blocks the king,
  // pads or meteor aiming (raycast off). KayKit props are CC0 and already in assets/models.
  buildCourtyard() {
    const rnd = WorldMap.rng(this.seed ^ 0x51ed270b);
    const p = WorldLayout.plateau, c = WorldLayout.castle, r = WorldLayout.ramp;
    const Y = p.y + 0.06;
    const yard = new THREE.Group(); this.group.add(yard);
    const noRay = o => o.traverse(m => { m.raycast = () => {}; });
    const onPl = (x, z, inset = 0) => x >= p.minX + inset && x <= p.maxX - inset && z >= p.minZ + inset && z <= p.maxZ - inset;
    const pads = WorldLayout.initialPads.map(pd => ({ x: pd.bx * SCALE, z: pd.bz * SCALE })).filter(q => onPl(q.x, q.z, -1));
    const gate = { x: c.x + 2.5, z: c.z + 5.2 };                 // castle front (faces the camera)
    const rampTop = { x: r.xCenter + r.halfWidth + 1.2, z: r.zTop + 1.5 };

    // Cobble texture (canvas, tinted per theme through the material colour)
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g2 = cv.getContext('2d');
    g2.fillStyle = '#5b5650'; g2.fillRect(0, 0, 128, 128);
    const trng = WorldMap.rng(77);
    for (let yy = 0; yy < 128; yy += 16) for (let xx = (yy / 16) % 2 ? -8 : 0; xx < 128; xx += 16) {
      const v = 150 + Math.floor(trng() * 50);
      g2.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
      g2.beginPath(); g2.ellipse(xx + 8, yy + 8, 7 - trng() * 1.5, 6.5 - trng() * 1.5, trng() * 3, 0, Math.PI * 2); g2.fill();
    }
    const cobTex = new THREE.CanvasTexture(cv); cobTex.wrapS = cobTex.wrapT = THREE.RepeatWrapping;
    const pathMat = new THREE.MeshStandardMaterial({ map: cobTex, color: '#d8d2c6', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 });

    const segs = [];
    const lay = (a, b, w, cutA, cutB) => {
      const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
      if (L < cutA + cutB + 1) return;
      const ux = dx / L, uz = dz / L, len = L - cutA - cutB;
      const mx = a.x + ux * (cutA + len / 2), mz = a.z + uz * (cutA + len / 2);
      const tex = cobTex.clone(); tex.needsUpdate = true; tex.repeat.set(w / 1.6, len / 1.6);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), pathMat.clone()); m.material.map = tex;
      m.rotation.set(-Math.PI / 2, 0, 0); m.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.atan2(dx, dz));
      m.position.set(mx, Y, mz); m.receiveShadow = true; yard.add(m);
      segs.push({ ax: a.x + ux * cutA, az: a.z + uz * cutA, bx: b.x - ux * cutB, bz: b.z - uz * cutB, ux, uz, w });
    };
    const hub = { x: gate.x + 3, z: gate.z + 4 };                // little square in front of the gate
    lay(gate, hub, 3.2, 0, 0);
    lay(rampTop, hub, 3.0, 0, 1.6);
    pads.forEach(q => lay(hub, q, 2.3, 1.6, 2.9));
    const sq = new THREE.Mesh(new THREE.CircleGeometry(2.9, 20), pathMat); sq.material = pathMat.clone(); sq.material.map = cobTex.clone(); sq.material.map.needsUpdate = true; sq.material.map.repeat.set(3.5, 3.5);
    sq.rotation.x = -Math.PI / 2; sq.position.set(hub.x, Y + 0.005, hub.z); sq.receiveShadow = true; yard.add(sq);

    const distSeg = (x, z) => segs.reduce((m, s) => {
      const t = Math.max(0, Math.min(1, ((x - s.ax) * (s.bx - s.ax) + (z - s.az) * (s.bz - s.az)) / ((s.bx - s.ax) ** 2 + (s.bz - s.az) ** 2 || 1)));
      return Math.min(m, Math.hypot(x - (s.ax + (s.bx - s.ax) * t), z - (s.az + (s.bz - s.az) * t)) - s.w / 2);
    }, Infinity);
    const free = (x, z, d) => onPl(x, z, 1.6) && distSeg(x, z) > d && Math.hypot(x - hub.x, z - hub.z) > 3.4 + d &&
      pads.every(q => Math.hypot(x - q.x, z - q.z) > 3.6 + d) && Math.hypot(x - c.x, z - c.z) > 7.5 + d &&
      Math.hypot(x - rampTop.x, z - rampTop.z) > 4 + d;

    // Torches: a pair at every pad path end and around the square; flames glow through the bloom pass
    const torchSpots = [];
    segs.slice(2).forEach(s => { const nx = -s.uz, nz = s.ux; [-1, 1].forEach(k => torchSpots.push({ x: s.bx + nx * k * 1.7, z: s.bz + nz * k * 1.7 })); });
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.4; torchSpots.push({ x: hub.x + Math.cos(a) * 3.4, z: hub.z + Math.sin(a) * 3.4 }); }
    const ts = torchSpots.filter(t => onPl(t.x, t.z, 0.6) && Math.hypot(t.x - c.x, t.z - c.z) > 6);
    if (ts.length) {
      const dummy = new THREE.Object3D(), TS = 1.6;
      const mk = (geo, mat, y, sy) => {
        const im = new THREE.InstancedMesh(geo, mat, ts.length);
        ts.forEach((t, i) => { dummy.position.set(t.x, Y + y * TS, t.z); dummy.rotation.set(0, i, 0); dummy.scale.set(TS, TS * (sy || 1), TS); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
        im.castShadow = !sy; yard.add(im); return im;
      };
      const post = mk(new THREE.CylinderGeometry(0.09, 0.13, 1.9, 6), new THREE.MeshStandardMaterial({ color: '#3b2a1e', roughness: 0.9 }), 0.95);
      const bowl = mk(new THREE.CylinderGeometry(0.26, 0.12, 0.26, 7, 1, true), new THREE.MeshStandardMaterial({ color: '#2d2d33', metalness: 0.6, roughness: 0.5, side: THREE.DoubleSide }), 1.98);
      const flames = mk(new THREE.ConeGeometry(0.2, 0.62, 7), new THREE.MeshBasicMaterial({ color: '#ffb54a' }), 2.33, 1);
      flames.castShadow = false;
      const core = mk(new THREE.ConeGeometry(0.11, 0.38, 6), new THREE.MeshBasicMaterial({ color: '#fff3c4' }), 2.24, 1);
      core.castShadow = false;
      this.torchFlames = { flames, core, post, bowl, ts, Y, TS };
    }

    // Supply piles: KayKit crates, barrels and sacks in free corners of the yard
    const kit = ['kk_prop_barrel', 'kk_prop_crate_A_big', 'kk_prop_sack', 'kk_prop_crate_long_A'];
    let piles = 0;
    for (let t = 0; t < 400 && piles < 8; t++) {
      const x = p.minX + 2 + rnd() * (p.maxX - p.minX - 4), z = p.minZ + 2 + rnd() * (p.maxZ - p.minZ - 4);
      if (!free(x, z, 1.4)) continue;
      piles++;
      const n = 2 + Math.floor(rnd() * 3), rot = rnd() * 6.3;
      for (let k = 0; k < n; k++) {
        const name = kit[Math.floor(rnd() * kit.length)];
        const h = ModelLibrary.instance(name, () => new THREE.Group(), noRay);
        const a = rot + k * 2.1, d = k ? 1.6 + rnd() * 0.5 : 0;
        h.position.set(x + Math.cos(a) * d, Y - 0.05, z + Math.sin(a) * d);
        h.rotation.y = rnd() * 6.3; h.scale.setScalar(6 + rnd() * 1.2);
        yard.add(h);
      }
    }

    // Banners along the back and right walls of the fort
    const flags = [];
    for (let x = p.minX + 4; x < p.maxX - 2; x += 7.5) flags.push({ x, z: p.minZ + 0.9 });
    for (let z = p.minZ + 5; z < p.maxZ - 2; z += 7.5) flags.push({ x: p.maxX - 0.9, z });
    flags.filter(f => free(f.x, f.z, -1.2) || (Math.hypot(f.x - c.x, f.z - c.z) > 7 && pads.every(q => Math.hypot(f.x - q.x, f.z - q.z) > 3.2))).forEach((f, i) => {
      const h = ModelLibrary.instance('kk_flag_blue', () => new THREE.Group(), noRay);
      h.position.set(f.x, Y, f.z); h.rotation.y = (i % 2 ? 0.3 : -0.3); h.scale.setScalar(10); yard.add(h);
    });

    yard.traverse(o => { o.raycast = () => {}; });   // GLB parts are covered by noRay when they arrive
    this.courtyard = yard;
    this.yardFree = free; this.yardY = Y;   // used by js/35_yard_detail.js
  }

  // Torch flicker (called from the engine loop; cheap: two instanced meshes)
  updateCourtyard(time) {
    const tf = this.torchFlames; if (!tf) return;
    if (!this._fd) this._fd = new THREE.Object3D();
    const d = this._fd;
    tf.ts.forEach((t, i) => {
      const f = 1 + Math.sin(time * 11 + i * 2.3) * 0.12 + Math.sin(time * 23 + i) * 0.07;
      d.position.set(t.x, tf.Y + 2.33 * tf.TS, t.z); d.rotation.set(0, i + time * 0.7, 0); d.scale.set(tf.TS, tf.TS * f, tf.TS); d.updateMatrix(); tf.flames.setMatrixAt(i, d.matrix);
      d.position.y = tf.Y + 2.24 * tf.TS; d.scale.set(tf.TS, tf.TS * (2 - f), tf.TS); d.updateMatrix(); tf.core.setMatrixAt(i, d.matrix);
    });
    tf.flames.instanceMatrix.needsUpdate = true; tf.core.instanceMatrix.needsUpdate = true;
  }

  // King can walk EVERYWHERE across the full 3x map!
  clampWalkable(x, z) {
    const margin = 2.6;
    let nx = Math.max(-WorldLayout.halfW + margin, Math.min(WorldLayout.halfW - margin, x));
    let nz = Math.max(-WorldLayout.halfD + margin, Math.min(WorldLayout.halfD - margin, z));
    for (const obs of this.obstacles) {
      const dx = nx - obs.x;
      const dz = nz - obs.z;
      const dist = Math.hypot(dx, dz);
      if (dist < obs.r && dist > 0.001) {
        nx = obs.x + (dx / dist) * obs.r;
        nz = obs.z + (dz / dist) * obs.r;
      }
    }
    return { x: nx, z: nz };
  }

  createRoadRibbon(width, yBias, colorHex, mapTex = null, tileLen = 0) {
    const segs = 120;
    const uLen = tileLen ? this.curve.getLength() / tileLen : 14;   // tileLen: world units per texture tile
    const pos = [];
    const uvs = [];
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const p = this.curve.getPointAt(u);
      const t = this.curve.getTangentAt(u);
      const nx = -t.z, nz = t.x;
      const nl = Math.hypot(nx, nz) || 1;
      const ox = (nx / nl) * (width * 0.5);
      const oz = (nz / nl) * (width * 0.5);
      pos.push(p.x - ox, p.y + yBias, p.z - oz);
      pos.push(p.x + ox, p.y + yBias, p.z + oz);
      uvs.push(u * uLen, 0, u * uLen, 1);
      if (i < segs) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({
      color: colorHex, map: mapTex, roughness: 0.92, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true;
    return mesh;
  }

  // Foliage colors per map theme: green maps keep the classic look; snow gets frosted pines,
  // desert/rock/dark maps get muted leaves pulled toward the ground color.
  // Map mood class from the theme's valley color (shared by foliage and the golden-hour grade)
  static themeKind(theme) {
    if (!theme || theme.isClassic || !theme.valleyColor) return 'green';
    if (theme.kind) return theme.kind;
    const hsl = {}; new THREE.Color(theme.valleyColor).getHSL(hsl);
    if (hsl.l > 0.7 && hsl.s < 0.5) return 'snow';
    if (hsl.h > 0.2 && hsl.h < 0.45 && hsl.s > 0.25) return 'green';
    if (hsl.l < 0.25) return 'dark';
    if (hsl.h < 0.14 && hsl.s > 0.3) return 'dry';
    return 'muted';
  }
  // How strongly a map takes the warm golden-hour look (art direction Dec 20): green maps fully,
  // dark/snow maps only a touch so they keep their own mood.
  static goldenK(theme) {
    return { green: 1, dry: 0.6, muted: 0.4, snow: 0.22, dark: 0.12 }[WorldMap.themeKind(theme)];
  }

  // Instanced KayKit trees: two shapes, recoloured in the shader so the leaves take the map's foliage
  // gradient (olive on green maps, frosted on snow, rust on autumn...), trunks keep the atlas brown.
  buildKKTrees(list, fallback) {
    const names = ['kk_tree_A', 'kk_tree_B', 'kk_castle_blue'];
    const entries = names.map(n => ModelLibrary.load(n));
    const tryBuild = () => {
      if (entries.some(e => !e.scene && !e.failed)) return;
      if (entries.some(e => e.failed)) { list.forEach(t => fallback(t.x, t.z, t.s)); return; }
      let atlas = null;
      entries[2].scene.traverse(o => { if (!atlas && o.isMesh && o.material && o.material.map) atlas = o.material.map; });
      const f = this.foliage;
      const mat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.92, metalness: 0 });
      mat.onBeforeCompile = sh => {
        sh.uniforms.uLeafDeep = { value: f.deep.clone() };
        sh.uniforms.uLeafTop = { value: f.top.clone() };
        sh.uniforms.uLeafMid = { value: f.mid.clone() };
        sh.fragmentShader = 'uniform vec3 uLeafDeep;\nuniform vec3 uLeafMid;\nuniform vec3 uLeafTop;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c = diffuseColor.rgb;
            float leafy = smoothstep(0.03, 0.12, c.g - max(c.r, c.b));
            float l = clamp((dot(c, vec3(0.3, 0.59, 0.11)) - 0.15) / 0.45, 0.0, 1.0);
            vec3 leaf = mix(uLeafDeep, uLeafMid, l) + (uLeafTop - uLeafMid) * smoothstep(0.75, 1.0, l) * 0.5;
            diffuseColor.rgb = mix(c, leaf, leafy); }`);
      };
      mat.customProgramCacheKey = () => 'kktree';
      const geos = entries.slice(0, 2).map(e => {
        let g = null; e.scene.updateMatrixWorld(true);
        e.scene.traverse(o => { if (!g && o.isMesh) g = o.geometry.clone().applyMatrix4(o.matrixWorld); });
        return g;
      });
      const groups = [[], []];
      list.forEach((t, i) => groups[(i * 7 + Math.floor(t.x * 3)) & 1].push(t));
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), pos = new THREE.Vector3();
      groups.forEach((g, k) => {
        if (!g.length || !geos[k]) return;
        const im = new THREE.InstancedMesh(geos[k], mat, g.length);
        g.forEach((t, i) => {
          const s = t.s * (k ? 4.0 : 4.4) * (0.9 + Math.random() * 0.25);
          sc.set(s * (0.92 + Math.random() * 0.16), s * (0.9 + Math.random() * 0.25), s * (0.92 + Math.random() * 0.16));
          q.setFromAxisAngle(up, Math.random() * Math.PI * 2);
          pos.set(t.x, this.getHeightAt(t.x, t.z) - 0.05, t.z);
          im.setMatrixAt(i, m4.compose(pos, q, sc));
        });
        im.castShadow = true; im.receiveShadow = true;
        im.raycast = () => {};
        this.group.add(im);
      });
      if (WorldMap.patchCloudMat) WorldMap.patchCloudMat(mat);
    };
    entries.forEach(e => { if (!e.scene && !e.failed) e.waiters.push(tryBuild); });
    tryBuild();
  }

  themeFoliage() {
    const theme = WorldLayout.theme;
    const orig = { deep: '#2d6a1e', mid: '#4c9a2a', top: '#74c425' };
    const out = {};
    for (const k in orig) out[k] = new THREE.Color(orig[k]);
    const kind = WorldMap.themeKind(theme);
    if (theme && theme.foliage) { ['deep', 'mid', 'top'].forEach((k, i) => out[k].set(theme.foliage[i])); return { ...out, kind }; }
    const v = new THREE.Color(theme && theme.valleyColor ? theme.valleyColor : '#267f3b');
    if (kind === 'green') {
      // golden-hour olive: dark olive pines, warmer olive-gold crowns (art direction palette)
      const olive = { deep: '#3c4520', mid: '#535c28', top: '#757838' };
      const keep = theme && !theme.isClassic ? 0.3 : 0;   // custom green maps keep a little of their hue
      for (const k in olive) out[k].set(olive[k]).lerp(v, keep);
      return { ...out, kind };
    }
    if (kind === 'snow') {
      out.deep.set('#24503a'); out.mid.set('#3d6e52').lerp(new THREE.Color('#e8f1f6'), 0.25);
      out.top.set('#eef5f9');
    } else if (kind === 'dry') {
      out.deep.set('#5d5a24'); out.mid.set('#7f7a30'); out.top.set('#a39a45');
      for (const k of ['deep', 'mid', 'top']) out[k].lerp(v, 0.2);
    } else if (kind === 'dark') {
      for (const k of ['deep', 'mid', 'top']) out[k].lerp(v, 0.45).offsetHSL(0, -0.15, -0.08);
    } else if (kind === 'muted') {
      for (const k of ['deep', 'mid', 'top']) out[k].lerp(v, 0.4).offsetHSL(0, -0.1, 0);
    }
    return { ...out, kind };
  }

  buildEnvironment() {
    this.foliage = this.themeFoliage();
    if (!WorldMap.grayLeafTex) {   // neutral leaf texture so theme colors aren't multiplied by green
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#d0d0d0'; ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 650; i++) {
        const q = Math.random();
        ctx.fillStyle = q > 0.65 ? '#ffffff' : (q > 0.3 ? '#a8a8a8' : '#7a7a7a');
        ctx.globalAlpha = 0.35 + Math.random() * 0.4;
        ctx.beginPath(); ctx.arc(Math.random() * 128, Math.random() * 128, 1.5 + Math.random() * 4.2, 0, Math.PI * 2); ctx.fill();
      }
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.5, 1.5);
      WorldMap.grayLeafTex = t;
    }
    const leafMat = c => { const m = this.lib.mat.treeLeafMid.clone(); m.map = WorldMap.grayLeafTex; m.color.copy(c); return m; };
    const leaf = { deep: leafMat(this.foliage.deep), mid: leafMat(this.foliage.mid), top: leafMat(this.foliage.top) };
    const w = WorldLayout.halfW * 2 + 28;
    const d = WorldLayout.halfD * 2 + 28;
    const theme = WorldLayout.theme;
    const useCustomTheme = !!(theme && !theme.isClassic);

    // Green maps: olive-gold grass instead of saturated green (golden-hour art direction)
    const golden = this.foliage.kind === 'green';
    const goldGrass = (hex, target) => '#' + new THREE.Color(hex).lerp(new THREE.Color(target), useCustomTheme ? 0.7 : 1).getHexString();
    const valleyTex = golden
      ? TextureLibrary.makeGroundTex(goldGrass(theme && theme.valleyColor || '#267f3b', '#5c662b'), 9, true)
      : useCustomTheme && theme.valleyColor ? TextureLibrary.makeGroundTex(theme.valleyColor, 9) : this.lib.valleyTex;
    const plateauTex = golden
      ? TextureLibrary.makeGroundTex(goldGrass(theme && theme.plateauColor || '#26a84f', '#77783a'), 6, true)
      : useCustomTheme && theme.plateauColor ? TextureLibrary.makeGroundTex(theme.plateauColor, 6) : this.lib.grassTex;
    const roadTex = useCustomTheme && theme.roadColor
      ? TextureLibrary.makeNoiseTex(theme.roadColor, '#ffffff', '#000000', 22, 3)
      : this.lib.dirtTex;

    // Huge 3x valley ground plane
    // Relief ground: subdivided plane lifted by reliefAt, with soft height tinting
    const gGeo = new THREE.PlaneGeometry(w, d, Math.round(w / 1.4), Math.round(d / 1.4));
    gGeo.rotateX(-Math.PI / 2);
    const gp = gGeo.attributes.position;
    const gc = new Float32Array(gp.count * 3);
    for (let i = 0; i < gp.count; i++) {
      const h = this.reliefAt(gp.getX(i), gp.getZ(i));
      gp.setY(i, h);
      const k = Math.max(0.74, Math.min(1.1, 0.92 + h * 0.03));
      gc[i * 3] = k; gc[i * 3 + 1] = k; gc[i * 3 + 2] = k * 0.98;
    }
    gGeo.setAttribute('color', new THREE.BufferAttribute(gc, 3));
    gGeo.computeVertexNormals();
    const ground = new THREE.Mesh(
      gGeo,
      new THREE.MeshStandardMaterial({ map: valleyTex, roughness: 0.92, vertexColors: true })
    );
    ground.receiveShadow = true;
    this.group.add(ground);

    // Central Castle Plateau
    const p = WorldLayout.plateau;
    const pw = p.maxX - p.minX;
    const pd = p.maxZ - p.minZ;
    const cx = (p.minX + p.maxX) * 0.5;
    const cz = (p.minZ + p.maxZ) * 0.5;

    const cliffMat = new THREE.MeshStandardMaterial({ map: this.lib.stoneTex, color: new THREE.Color('#64748b').lerp(new THREE.Color('#9a8270'), WorldMap.goldenK(theme)), roughness: 0.9 });
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(pw + 1.2, p.y, pd + 1.2), cliffMat);
    cliff.position.set(cx, p.y * 0.5, cz);
    cliff.castShadow = true; cliff.receiveShadow = true;
    this.group.add(cliff);

    const plateauTop = new THREE.Mesh(
      new THREE.BoxGeometry(pw + 0.6, 0.35, pd + 0.6),
      new THREE.MeshStandardMaterial({ map: plateauTex, color: '#e6eee0', roughness: 0.88 })
    );
    plateauTop.position.set(cx, p.y - 0.12, cz);
    plateauTop.receiveShadow = true;
    this.group.add(plateauTop);

    // Ramp linking plateau & valley
    const r = WorldLayout.ramp;
    const rampLen = r.zBottom - r.zTop;
    const rampGeo = new THREE.BoxGeometry(r.halfWidth * 2, 0.55, Math.hypot(rampLen, p.y));
    const rampMesh = new THREE.Mesh(rampGeo, new THREE.MeshStandardMaterial({ map: roadTex, color: golden && !useCustomTheme ? '#a8875a' : '#ffffff', roughness: 0.9 }));
    rampMesh.position.set(r.xCenter, p.y * 0.48, (r.zTop + r.zBottom) * 0.5);
    rampMesh.rotation.x = Math.atan2(p.y, rampLen);
    rampMesh.receiveShadow = true;
    this.group.add(rampMesh);

    // Winding road ribbon
    // Road strip texture with wheel ruts, frayed edges and pebbles, ~1 tile per 9 units of road
    const stripTex = TextureLibrary.makeRoadTex(useCustomTheme && theme.roadColor ? theme.roadColor : '#977849');
    if (useCustomTheme && theme.roadColor) {
      // shoulder: the road color darkened (was slate gray, read as a curb on warm maps)
      const shoulder = new THREE.Color(theme.roadColor); shoulder.offsetHSL(0, 0.02, -0.14);
      this.group.add(this.createRoadRibbon(9.4, -0.02, '#' + shoulder.getHexString()));
      this.group.add(this.createRoadRibbon(7.6, 0.04, '#ffffff', stripTex, 9));
    } else {
      // dusty ochre road (golden-hour palette ~#937939..#977444 after light)
      this.group.add(this.createRoadRibbon(9.4, -0.02, '#6b5430'));
      this.group.add(this.createRoadRibbon(7.6, 0.04, '#ffffff', stripTex, 9));
    }

    // Enemy Siege Camp Portal at spawn start
    const sp = this.sampleCurve(0, 0);
    const gateGroup = new THREE.Group();
    gateGroup.position.set(sp.x, sp.y, sp.z);
    gateGroup.rotation.y = sp.yaw;
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#450a0a', roughness: 0.8 });
    [-4.8, 4.8].forEach(ox => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, 1.4), pillarMat);
      pil.position.set(ox, 2.6, 0); pil.castShadow = true;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 6), this.lib.mat.glowFuse);
      flame.position.set(ox, 5.8, 0);
      gateGroup.add(pil, flame);
    });
    const arch = new THREE.Mesh(new THREE.BoxGeometry(11.2, 1.1, 1.5), this.lib.mat.enemyDark);
    arch.position.set(0, 4.9, 0);
    gateGroup.add(arch);
    this.group.add(gateGroup); this.spawnGate = gateGroup;

    const isClearForTree = (x, z) => {
      if (theme && (theme.noTrees || theme.liquid && this.reliefAt(x, z) < theme.liquid.y)) return false;
      if (this.nearMore && this.nearMore(x, z, 7.2)) return false;
      if (x >= p.minX - 2.4 && x <= p.maxX + 2.4 && z >= p.minZ - 2.4 && z <= p.maxZ + 2.4) return false;
      if (Math.hypot(x - sp.x, z - sp.z) < 9) return false;
      for (let i = 0; i < this.roadSamples.length; i += 2) {
        const rs = this.roadSamples[i];
        if (Math.hypot(x - rs.x, z - rs.z) < 7.2) return false;
      }
      for (const pad of WorldLayout.initialPads) {
        if (Math.hypot(x - pad.bx * SCALE, z - pad.bz * SCALE) < 4.5) return false;
      }
      return true;
    };

    // Perimeter deciduous forest across the 3x world
    // KayKit low-poly trees (same atlas as the castle/towers) unless ?trees=code; the code tree is the fallback.
    const kkTrees = [];
    const useKK = !/[?&]trees=code/.test(location.search);
    const addTree = (x, z, s = 1) => {
      if (!isClearForTree(x, z)) return;
      if (useKK) { kkTrees.push({ x, z, s }); return; }
      addCodeTree(x, z, s);
    };
    const addCodeTree = (x, z, s = 1) => {
      const y = this.getHeightAt(x, z);
      const t = new THREE.Group();
      t.position.set(x, y, z);
      t.rotation.y = Math.random() * Math.PI * 2;

      const { geo, mat } = this.lib;

      // Flared root base + tapered trunk
      const flare = new THREE.Mesh(geo.treeFlare, mat.treeBark);
      flare.position.y = 0.36 * s;
      flare.scale.setScalar(s);
      flare.castShadow = true;
      flare.receiveShadow = true;

      const trunk = new THREE.Mesh(geo.treeTrunk, mat.treeBark);
      trunk.position.y = 1.42 * s;
      trunk.scale.setScalar(s);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      t.add(flare, trunk);

      // 4 outward main branches visible under the canopy
      const branchAngles = [0.2, 1.75, 3.35, 4.9];
      for (let i = 0; i < branchAngles.length; i++) {
        const a = branchAngles[i];
        const br = new THREE.Mesh(geo.treeBranch, mat.treeBark);
        br.scale.setScalar(s);
        br.position.set(Math.cos(a) * 0.42 * s, 2.25 * s, Math.sin(a) * 0.42 * s);
        br.rotation.z = -Math.cos(a) * 0.62;
        br.rotation.x = Math.sin(a) * 0.62;
        br.castShadow = true;
        t.add(br);
      }

      // Lush, layered deciduous canopy clusters
      const clusters = [
        // Deep lower skirt (shadow)
        { p: [-0.95, 2.65, 0.25], r: 0.92, m: leaf.deep },
        { p: [0.9, 2.6, -0.35], r: 0.9, m: leaf.deep },
        { p: [0.15, 2.55, 0.95], r: 0.86, m: leaf.deep },
        { p: [-0.25, 2.6, -0.95], r: 0.88, m: leaf.deep },
        // Mid dense foliage puffs
        { p: [-1.15, 3.35, -0.35], r: 0.96, m: leaf.mid },
        { p: [1.12, 3.3, 0.42], r: 0.95, m: leaf.mid },
        { p: [0.42, 3.45, -0.98], r: 0.94, m: leaf.mid },
        { p: [-0.52, 3.4, 0.95], r: 0.92, m: leaf.mid },
        { p: [0.0, 3.55, 0.0], r: 1.15, m: leaf.mid },
        // Sunlit upper crown puffs
        { p: [-0.55, 4.15, 0.35], r: 0.88, m: leaf.top },
        { p: [0.58, 4.1, -0.25], r: 0.86, m: leaf.top },
        { p: [0.08, 4.2, -0.58], r: 0.82, m: leaf.top },
        { p: [-0.12, 4.18, 0.55], r: 0.82, m: leaf.top },
        { p: [0.0, 4.6, 0.0], r: 0.92, m: leaf.top }
      ];

      for (let i = 0; i < clusters.length; i++) {
        const c = clusters[i];
        const puff = new THREE.Mesh(geo.treeCanopy, c.m);
        const rs = c.r * s * (0.94 + Math.random() * 0.14);
        puff.scale.set(rs * 1.05, rs * 0.92, rs);
        puff.position.set(c.p[0] * s, c.p[1] * s, c.p[2] * s);
        puff.rotation.set(Math.random() * 2, Math.random() * 2, 0);
        puff.castShadow = true;
        puff.receiveShadow = true;
        t.add(puff);
      }

      this.group.add(t);
    };

    // Scatter outer trees safely outside road and castle
    for (let i = 0; i < 68; i++) {
      const angle = (i / 68) * Math.PI * 2 + Math.random() * 0.1;
      const rx = WorldLayout.halfW * (0.76 + Math.random() * 0.22);
      const rz = WorldLayout.halfD * (0.76 + Math.random() * 0.22);
      const x = Math.cos(angle) * rx;
      const z = Math.sin(angle) * rz;
      addTree(x, z, 0.9 + Math.random() * 0.65);
    }
    // A few inner valley tree clusters
    const clusters = [
      [-14 * SCALE, -9 * SCALE], [-15 * SCALE, 1 * SCALE],
      [7 * SCALE, 2 * SCALE], [11 * SCALE, -10 * SCALE],
      [-6 * SCALE, 15 * SCALE], [2 * SCALE, -13 * SCALE]
    ];
    for (const [cx0, cz0] of clusters) {
      for (let j = 0; j < 4; j++) {
        addTree(cx0 + (Math.random() - 0.5) * 8, cz0 + (Math.random() - 0.5) * 8, 0.8 + Math.random() * 0.45);
      }
    }

    if (kkTrees.length) this.buildKKTrees(kkTrees, addCodeTree);

    // World border wooden fence posts so 3x boundary is visually readable
    const borderMat = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.9 });
    for (let x = -WorldLayout.halfW + 4; x <= WorldLayout.halfW - 4; x += 9) {
      [-WorldLayout.halfD + 1.2, WorldLayout.halfD - 1.2].forEach(z => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, 0.6), borderMat);
        post.position.set(x, this.getHeightAt(x, z) + 1.1, z);
        post.userData.borderPost = true;   // merged later by js/58_fence_merge.js
        this.group.add(post);
      });
    }
    for (let z = -WorldLayout.halfD + 4; z <= WorldLayout.halfD - 4; z += 9) {
      [-WorldLayout.halfW + 1.2, WorldLayout.halfW - 1.2].forEach(x => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, 0.6), borderMat);
        post.position.set(x, this.getHeightAt(x, z) + 1.1, z);
        post.userData.borderPost = true;   // merged later by js/58_fence_merge.js
        this.group.add(post);
      });
    }

    // Blue pond landmark in southwest outer valley (skip if road passes through it)
    const pondX = -14 * SCALE;
    const pondZ = 11 * SCALE;
    if (this.hasPond) {
      const pond = new THREE.Mesh(
        new THREE.CircleGeometry(9.5, 24),
        new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.15, metalness: 0.35 })
      );
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(pondX, 0.05, pondZ);
      this.group.add(pond);
    }
  }

  buildCastle() {
    const c = WorldLayout.castle;
    const group = new THREE.Group();
    group.position.set(c.x, WorldLayout.plateau.y, c.z);

    const wallMat = new THREE.MeshStandardMaterial({ map: this.lib.stoneTex, color: '#cbd5e1', roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ map: this.lib.roofTex, roughness: 0.78 });

    const mainKeep = new THREE.Mesh(new THREE.BoxGeometry(6.8, 5.2, 6.2), wallMat);
    mainKeep.position.y = 2.6; mainKeep.castShadow = true; mainKeep.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3.6, 4), roofMat);
    roof.position.y = 7.0; roof.rotation.y = Math.PI / 4; roof.castShadow = true;

    // 4 corner turrets
    [[-3.2,-2.9],[3.2,-2.9],[-3.2,2.9],[3.2,2.9]].forEach(([tx, tz]) => {
      const tur = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 6.4, 8), wallMat);
      tur.position.set(tx, 3.2, tz); tur.castShadow = true;
      const tRoof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.2, 8), this.lib.mat.allyBlue);
      tRoof.position.set(tx, 7.3, tz); tRoof.castShadow = true;
      group.add(tur, tRoof);
    });

    // Golden crown emblem above entrance
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.75, 0.75, 6), this.lib.mat.gold);
    crown.position.set(0, 3.6, 3.3);
    const gate = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 0.4), this.lib.mat.wood);
    gate.position.set(0, 1.3, 3.15);

    group.add(mainKeep, roof, crown, gate);
    this.group.add(group);
    this.obstacles.push({ x: c.x, z: c.z, r: c.collisionRadius });
    return { group, mainKeep, roof };
  }
}
