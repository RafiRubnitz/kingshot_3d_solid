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
    this.buildEnvironment();
    this.castleParts = this.buildCastle();
  }

  sampleCurve(dist, laneOffset = 0) {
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
    return 0;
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

  createRoadRibbon(width, yBias, colorHex, mapTex = null) {
    const segs = 120;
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
      uvs.push(u * 14, 0, u * 14, 1);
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

  buildEnvironment() {
    const w = WorldLayout.halfW * 2 + 28;
    const d = WorldLayout.halfD * 2 + 28;
    const theme = WorldLayout.theme;
    const useCustomTheme = !!(theme && !theme.isClassic);

    const valleyTex = useCustomTheme && theme.valleyColor
      ? TextureLibrary.makeNoiseTex(theme.valleyColor, '#ffffff', '#000000', 24, 24)
      : this.lib.valleyTex;
    const plateauTex = useCustomTheme && theme.plateauColor
      ? TextureLibrary.makeNoiseTex(theme.plateauColor, '#ffffff', '#000000', 16, 16)
      : this.lib.grassTex;
    const roadTex = useCustomTheme && theme.roadColor
      ? TextureLibrary.makeNoiseTex(theme.roadColor, '#ffffff', '#000000', 22, 3)
      : this.lib.dirtTex;

    // Huge 3x valley ground plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ map: valleyTex, roughness: 0.92 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Central Castle Plateau
    const p = WorldLayout.plateau;
    const pw = p.maxX - p.minX;
    const pd = p.maxZ - p.minZ;
    const cx = (p.minX + p.maxX) * 0.5;
    const cz = (p.minZ + p.maxZ) * 0.5;

    const cliffMat = new THREE.MeshStandardMaterial({ map: this.lib.stoneTex, color: '#64748b', roughness: 0.9 });
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(pw + 1.2, p.y, pd + 1.2), cliffMat);
    cliff.position.set(cx, p.y * 0.5, cz);
    cliff.castShadow = true; cliff.receiveShadow = true;
    this.group.add(cliff);

    const plateauTop = new THREE.Mesh(
      new THREE.BoxGeometry(pw + 0.6, 0.35, pd + 0.6),
      new THREE.MeshStandardMaterial({ map: plateauTex, roughness: 0.88 })
    );
    plateauTop.position.set(cx, p.y - 0.12, cz);
    plateauTop.receiveShadow = true;
    this.group.add(plateauTop);

    // Ramp linking plateau & valley
    const r = WorldLayout.ramp;
    const rampLen = r.zBottom - r.zTop;
    const rampGeo = new THREE.BoxGeometry(r.halfWidth * 2, 0.55, Math.hypot(rampLen, p.y));
    const rampMesh = new THREE.Mesh(rampGeo, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.9 }));
    rampMesh.position.set(r.xCenter, p.y * 0.48, (r.zTop + r.zBottom) * 0.5);
    rampMesh.rotation.x = Math.atan2(p.y, rampLen);
    rampMesh.receiveShadow = true;
    this.group.add(rampMesh);

    // Winding road ribbon
    if (useCustomTheme && theme.roadColor) {
      this.group.add(this.createRoadRibbon(9.4, -0.02, '#475569'));
      this.group.add(this.createRoadRibbon(7.6, 0.04, '#ffffff', roadTex));
    } else {
      this.group.add(this.createRoadRibbon(9.4, -0.02, '#b9a67c'));
      this.group.add(this.createRoadRibbon(7.6, 0.04, '#f3ead2', roadTex));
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
    this.group.add(gateGroup);

    const isClearForTree = (x, z) => {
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
    const addTree = (x, z, s = 1) => {
      if (!isClearForTree(x, z)) return;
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
        { p: [-0.95, 2.65, 0.25], r: 0.92, m: mat.treeLeafDeep },
        { p: [0.9, 2.6, -0.35], r: 0.9, m: mat.treeLeafDeep },
        { p: [0.15, 2.55, 0.95], r: 0.86, m: mat.treeLeafDeep },
        { p: [-0.25, 2.6, -0.95], r: 0.88, m: mat.treeLeafDeep },
        // Mid dense foliage puffs
        { p: [-1.15, 3.35, -0.35], r: 0.96, m: mat.treeLeafMid },
        { p: [1.12, 3.3, 0.42], r: 0.95, m: mat.treeLeafMid },
        { p: [0.42, 3.45, -0.98], r: 0.94, m: mat.treeLeafMid },
        { p: [-0.52, 3.4, 0.95], r: 0.92, m: mat.treeLeafMid },
        { p: [0.0, 3.55, 0.0], r: 1.15, m: mat.treeLeafMid },
        // Sunlit upper crown puffs
        { p: [-0.55, 4.15, 0.35], r: 0.88, m: mat.treeLeafTop },
        { p: [0.58, 4.1, -0.25], r: 0.86, m: mat.treeLeafTop },
        { p: [0.08, 4.2, -0.58], r: 0.82, m: mat.treeLeafTop },
        { p: [-0.12, 4.18, 0.55], r: 0.82, m: mat.treeLeafTop },
        { p: [0.0, 4.6, 0.0], r: 0.92, m: mat.treeLeafTop }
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

    // World border wooden fence posts so 3x boundary is visually readable
    const borderMat = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.9 });
    for (let x = -WorldLayout.halfW + 4; x <= WorldLayout.halfW - 4; x += 9) {
      [-WorldLayout.halfD + 1.2, WorldLayout.halfD - 1.2].forEach(z => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, 0.6), borderMat);
        post.position.set(x, 1.1, z);
        this.group.add(post);
      });
    }
    for (let z = -WorldLayout.halfD + 4; z <= WorldLayout.halfD - 4; z += 9) {
      [-WorldLayout.halfW + 1.2, WorldLayout.halfW - 1.2].forEach(x => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, 0.6), borderMat);
        post.position.set(x, 1.1, z);
        this.group.add(post);
      });
    }

    // Blue pond landmark in southwest outer valley (skip if road passes through it)
    const pondX = -14 * SCALE;
    const pondZ = 11 * SCALE;
    const minRoadToPond = this.roadSamples.reduce((minD, rs) => Math.min(minD, Math.hypot(pondX - rs.x, pondZ - rs.z)), Infinity);
    if (minRoadToPond >= 11.5) {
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
