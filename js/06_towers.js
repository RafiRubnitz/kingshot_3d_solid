// =========================================================================
// 6. TOWER REGISTRY (Faithful 3D Conversions of the Reference Designs)
// =========================================================================
const TowerRegistry = new Registry('towers');

// Perf (2026-12-27): tower parts are built from a few dozen fixed shapes, but every build, upgrade and restart made
// fresh BoxGeometry/CylinderGeometry/... objects that were never disposed (new GPU buffers each time). Same type +
// same numbers now return the one shared geometry; nothing in the game edits a tower part's geometry.
//   ?towergeo=0   old behaviour (a new geometry per part)
const _towerGeoOn = new URLSearchParams(location.search).get('towergeo') !== '0';
const _towerGeoCache = new Map();
function towerGeo(Type, ...args) {
  if (!_towerGeoOn) return new Type(...args);
  const key = Type.name + '|' + args.join(',');
  let g = _towerGeoCache.get(key);
  if (!g) { g = new Type(...args); _towerGeoCache.set(key, g); }
  return g;
}

// Shared architectural palette matching the cream-sandstone, dark-oak, bronze & lime-green designs
let _towerMats = null;
function getTowerMats(lib) {
  if (_towerMats) return _towerMats;

  // Procedural dressed cream-sandstone brick texture
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8dec7';
  ctx.fillRect(0, 0, 256, 128);
  const rows = 5, cols = 6, rh = 128 / rows, cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = ['#ece3cf', '#e1d4b8', '#e6dac1', '#d8c9aa'][(r * 3 + col + 9) % 4];
      ctx.fillStyle = shade;
      ctx.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
      ctx.strokeStyle = 'rgba(130, 110, 82, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(col * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
    }
  }
  const stoneTex = new THREE.CanvasTexture(c);
  stoneTex.wrapS = THREE.RepeatWrapping;
  stoneTex.wrapT = THREE.RepeatWrapping;
  stoneTex.repeat.set(2, 1.5);

  // Subtle wood plank texture
  const wc = document.createElement('canvas');
  wc.width = 128; wc.height = 128;
  const wctx = wc.getContext('2d');
  wctx.fillStyle = '#73441f';
  wctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 8; i++) {
    wctx.fillStyle = i % 2 === 0 ? '#7d4b24' : '#653a19';
    wctx.fillRect(0, i * 16, 128, 14);
    wctx.fillStyle = 'rgba(35, 16, 5, 0.35)';
    wctx.fillRect(0, i * 16 + 14, 128, 2);
  }
  const woodTex = new THREE.CanvasTexture(wc);
  woodTex.wrapS = THREE.RepeatWrapping;
  woodTex.wrapT = THREE.RepeatWrapping;

  _towerMats = {
    sandstone: new THREE.MeshStandardMaterial({ map: stoneTex, color: '#f3ead5', roughness: 0.78 }),
    sandstoneDark: new THREE.MeshStandardMaterial({ color: '#bcae92', roughness: 0.85 }),
    stonePlinth: new THREE.MeshStandardMaterial({ color: '#9c927d', roughness: 0.88 }),
    darkBase: new THREE.MeshStandardMaterial({ color: '#5c5344', roughness: 0.9 }),
    oak: new THREE.MeshStandardMaterial({ map: woodTex, color: '#a16b3b', roughness: 0.76 }),
    oakDark: new THREE.MeshStandardMaterial({ color: '#523015', roughness: 0.82 }),
    bronze: new THREE.MeshStandardMaterial({ color: '#d49a3a', metalness: 0.68, roughness: 0.3 }),
    iron: new THREE.MeshStandardMaterial({ color: '#3b424c', metalness: 0.72, roughness: 0.36 }),
    steel: new THREE.MeshStandardMaterial({ color: '#b6c2cf', metalness: 0.75, roughness: 0.25 }),
    lime: new THREE.MeshStandardMaterial({ color: '#74b816', roughness: 0.55 }),
    limeBanner: new THREE.MeshStandardMaterial({ color: '#79c213', roughness: 0.68, side: THREE.DoubleSide }),
    rope: new THREE.MeshStandardMaterial({ color: '#d2be96', roughness: 0.92 }),
    windowDark: new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.95 }),
    magicGlow: new THREE.MeshStandardMaterial({ color: '#a3ff1a', emissive: '#65ff00', emissiveIntensity: 0.95, roughness: 0.12 }),
    magicCore: new THREE.MeshBasicMaterial({ color: '#d9ff80' }),
    boulder: lib.mat.boulder
  };
  return _towerMats;
}

function makeLimeBanner(mats, width = 0.52, height = 0.96) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(towerGeo(THREE.BoxGeometry, width, height * 0.75, 0.05), mats.limeBanner);
  body.position.y = -height * 0.375;
  const tailL = new THREE.Mesh(towerGeo(THREE.ConeGeometry, width * 0.26, height * 0.3, 4), mats.limeBanner);
  tailL.rotation.x = Math.PI; tailL.rotation.y = Math.PI / 4;
  tailL.position.set(-width * 0.25, -height * 0.88, 0);
  const tailR = tailL.clone();
  tailR.position.x = width * 0.25;
  g.add(body, tailL, tailR);
  return g;
}

function makeCrenellations(mats, radius, y, count, mw = 0.62, mh = 0.54, md = 0.42, withGem = false) {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const m = new THREE.Mesh(towerGeo(THREE.BoxGeometry, mw, mh, md), mats.sandstone);
    m.position.set(Math.sin(a) * radius, y + mh * 0.5, Math.cos(a) * radius);
    m.rotation.y = a;
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    if (withGem) {
      const gem = new THREE.Mesh(towerGeo(THREE.OctahedronGeometry, 0.14, 0), mats.magicGlow);
      gem.scale.set(0.7, 1.35, 0.45);
      gem.position.set(Math.sin(a) * (radius + md * 0.52), y + mh * 0.52, Math.cos(a) * (radius + md * 0.52));
      gem.rotation.y = a;
      g.add(gem);
    }
  }
  return g;
}

function makePointedWindow(mats, glowing = false) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.42, 0.72, 0.14), mats.sandstoneDark);
  const glass = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.24, 0.54, 0.18), glowing ? mats.magicGlow : mats.windowDark);
  const top = new THREE.Mesh(towerGeo(THREE.ConeGeometry, 0.17, 0.24, 4), glowing ? mats.magicGlow : mats.windowDark);
  top.position.y = 0.36; top.rotation.y = Math.PI / 4;
  g.add(frame, glass, top);
  return g;
}

// =========================================================================
// 1. BALLISTA TOWER — Cream stone drum, timber awning, wooden parapet,
//    2 lime side banners, 6 wood buttresses, twin-arm winch crossbow
// =========================================================================
TowerRegistry.register('ballista', {
  label: 'בליסטראה',
  icon: GameConfig.ASSETS.towers.ballista,
  role: 'מגדל אבן ועץ עם בליסטראת כננת מהירה',
  maxLevel: 3,
  buildModel(level, lib) {
    const m = getTowerMats(lib);
    const g = new THREE.Group();

    // Stone plinth & 6 sloped oak buttresses with lime bands
    const plinth = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.78, 1.98, 0.48, 12), m.stonePlinth);
    plinth.position.y = 0.24; plinth.castShadow = true; plinth.receiveShadow = true;
    g.add(plinth);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const b = new THREE.Group();
      b.rotation.y = a;
      const post = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.36, 0.92, 0.65), m.oak);
      post.position.set(0, 0.42, 1.68); post.rotation.x = 0.34; post.castShadow = true;
      const band = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.4, 0.16, 0.68), m.lime);
      band.position.set(0, 0.46, 1.68); band.rotation.x = 0.34;
      b.add(post, band);
      g.add(b);
    }

    // Tapered cream sandstone tower body
    const body = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.32, 1.56, 2.35, 14), m.sandstone);
    body.position.y = 1.6; body.castShadow = true; body.receiveShadow = true;
    g.add(body);

    // Arched door & pointed windows
    const door = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.62, 0.92, 0.22), m.windowDark);
    door.position.set(0.65, 1.05, 1.38); door.rotation.y = 0.44;
    const win1 = makePointedWindow(m, false);
    win1.position.set(0, 1.95, 1.44);
    const awning = new THREE.Group();
    awning.position.set(-1.12, 1.85, 0.85); awning.rotation.y = -0.92;
    const awRoof = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.95, 0.1, 0.72), m.oak);
    awRoof.rotation.x = 0.55; awRoof.position.y = 0.22; awRoof.castShadow = true;
    const awWin = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.68, 0.45, 0.18), m.windowDark);
    awning.add(awRoof, awWin);
    g.add(door, win1, awning);

    // Overhanging wooden balcony deck & corbels
    const deck = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.88, 1.65, 0.38, 10), m.oakDark);
    deck.position.y = 2.86; deck.castShadow = true;
    g.add(deck);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const corb = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.26, 0.48, 0.48), m.oak);
      corb.position.set(Math.sin(a) * 1.42, 2.58, Math.cos(a) * 1.42);
      corb.rotation.y = a; corb.rotation.x = 0.4;
      g.add(corb);
    }

    // Octagonal timber railing parapet
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rail = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 1.38, 0.58, 0.22), m.oak);
      rail.position.set(Math.sin(a) * 1.68, 3.3, Math.cos(a) * 1.68);
      rail.rotation.y = a; rail.castShadow = true;
      const post = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.3, 0.78, 0.3), m.oakDark);
      post.position.set(Math.sin(a + Math.PI / 8) * 1.72, 3.36, Math.cos(a + Math.PI / 8) * 1.72);
      post.rotation.y = a + Math.PI / 8;
      g.add(rail, post);
    }

    // Two side hanging lime-green banners on brass crossbars
    [-1, 1].forEach(side => {
      const pole = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.05, 0.05, 1.05, 6), m.oakDark);
      pole.rotation.z = Math.PI / 2;
      pole.position.set(side * 2.15, 3.32, 0);
      const finial = new THREE.Mesh(towerGeo(THREE.SphereGeometry, 0.09, 6, 6), m.bronze);
      finial.position.set(side * 2.68, 3.32, 0);
      const ban = makeLimeBanner(m, 0.48, 0.92);
      ban.position.set(side * 2.28, 3.28, 0);
      g.add(pole, finial, ban);
    });

    // Rotating Ballista Turret
    const turret = new THREE.Group();
    turret.position.y = 3.12;
    const ped = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.66, 0.78, 0.42, 10), m.iron);
    ped.position.y = 0.2;
    const riser = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.45, 0.78, 0.55), m.oak);
    riser.position.y = 0.62;
    const beam = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.42, 0.28, 2.35), m.oak);
    beam.position.set(0, 0.98, 0.15); beam.castShadow = true;

    // Crossbow bow arms with lime wraps and gold caps
    const armL = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 1.38, 0.2, 0.24), m.oak);
    armL.position.set(-0.74, 0.98, 0.95); armL.rotation.y = 0.34;
    const armR = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 1.38, 0.2, 0.24), m.oak);
    armR.position.set(0.74, 0.98, 0.95); armR.rotation.y = -0.34;
    const wrapL = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.28, 0.24, 0.28), m.lime);
    wrapL.position.set(-0.42, 0.98, 1.06);
    const wrapR = wrapL.clone(); wrapR.position.x = 0.42;
    const tipL = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.18, 0.24, 0.26), m.bronze);
    tipL.position.set(-1.38, 0.98, 0.72);
    const tipR = tipL.clone(); tipR.position.x = 1.38;

    // Rear brass winch drums
    [-0.26, 0.26].forEach(wx => {
      const drum = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.18, 0.18, 0.14, 10), m.bronze);
      drum.rotation.z = Math.PI / 2; drum.position.set(wx, 1.08, -0.92);
      turret.add(drum);
    });

    // Bowstring & loaded steel bolt
    const string = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 2.55, 0.04, 0.04), m.rope);
    string.position.set(0, 0.98, 0.45);
    const bolt = new THREE.Mesh(lib.geo.arrow, level >= 3 ? lib.mat.boltFire : m.steel);
    bolt.scale.set(1.5, 1.5, 1.65);
    bolt.position.set(0, 1.14, 0.55);

    turret.add(ped, riser, beam, armL, armR, wrapL, wrapR, tipL, tipR, string, bolt);
    turret.scale.setScalar(0.95 + level * 0.08);
    g.add(turret);
    g.userData.turret = turret;
    g.userData.bolt = bolt;
    return g;
  },
  updateBehavior(pad, dt, ctx) {
    const range = towerStat('ballista', 'range', pad.level);
    const fireRate = towerStat('ballista', 'rate', pad.level);
    const dmg = towerStat('ballista', 'dmg', pad.level);
    const target = ctx.findNearestEnemy(pad.x, pad.z, range, true);
    if (target) {
      pad.angle = Math.atan2(target.x - pad.x, target.z - pad.z);
      if (pad.cooldown <= 0) {
        pad.cooldown = fireRate;
        pad.recoil = 0.35;
        ctx.spawnProjectile({
          kind: 'bolt', x: pad.x, y: pad.y + 4.2, z: pad.z,
          target, speed: 40, dmg, piercing: pad.level >= 3,
          colorMat: pad.level >= 3 ? ctx.lib.mat.boltFire : ctx.lib.mat.boltYellow
        });
        ctx.audio.shoot(pad.level >= 3);
      }
    }
    if (pad.structMesh && pad.structMesh.userData.turret) {
      pad.structMesh.userData.turret.rotation.y = pad.angle;
      pad.structMesh.userData.bolt.position.z = 0.55 - pad.recoil * 0.75;
    }
  }
});

// =========================================================================
// 2. CANNON TOWER — Stout cream stone fortress, dark iron cannon with
//    twin lime-green bands, stone crenellations, draped lime banners
// =========================================================================
TowerRegistry.register('cannon', {
  label: 'תותח',
  icon: GameConfig.ASSETS.towers.cannon,
  role: 'מבצר אבן עם תותח ברזל כבד ופסי צבע ירוקים',
  maxLevel: 3,
  buildModel(level, lib) {
    const m = getTowerMats(lib);
    const g = new THREE.Group();

    // Heavy dark base ring & 4 wood/lime buttresses
    const base = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.86, 2.02, 0.5, 12), m.darkBase);
    base.position.y = 0.25; base.castShadow = true; base.receiveShadow = true;
    g.add(base);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const b = new THREE.Group(); b.rotation.y = a;
      const post = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.4, 0.85, 0.6), m.oak);
      post.position.set(0, 0.42, 1.72); post.rotation.x = 0.3; post.castShadow = true;
      const band = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.44, 0.16, 0.64), m.lime);
      band.position.set(0, 0.45, 1.72); band.rotation.x = 0.3;
      b.add(post, band);
      g.add(b);
    }

    // Cream sandstone body + shuttered window
    const body = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.42, 1.62, 2.25, 14), m.sandstone);
    body.position.y = 1.55; body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    const win = new THREE.Group();
    win.position.set(-0.92, 1.85, 1.25); win.rotation.y = -0.62;
    const winFrame = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.62, 0.55, 0.16), m.windowDark);
    const winShutter = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.66, 0.52, 0.08), m.oak);
    winShutter.position.set(0, 0.22, 0.2);
    winShutter.rotation.x = -0.75;
    win.add(winFrame, winShutter);
    g.add(win);

    // Thick overhanging stone parapet + 6 merlons
    const collar = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.88, 1.56, 0.62, 14), m.sandstone);
    collar.position.y = 2.86; collar.castShadow = true;
    g.add(collar);
    g.add(makeCrenellations(m, 1.62, 3.12, 6, 0.92, 0.58, 0.46, false));

    // Draped lime banners between merlons
    [-0.55, 0.55].forEach(a => {
      const ban = makeLimeBanner(m, 0.54, 0.98);
      ban.position.set(Math.sin(a) * 1.9, 3.22, Math.cos(a) * 1.9);
      ban.rotation.y = a;
      g.add(ban);
    });

    // Rotating Cannon on wheeled timber carriage
    const turret = new THREE.Group();
    turret.position.y = 3.2;
    const carriage = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 1.18, 0.52, 1.38), m.oakDark);
    carriage.position.y = 0.28; carriage.castShadow = true;
    [-0.62, 0.62].forEach(wx => {
      [-0.36, 0.36].forEach(wz => {
        const w = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.24, 0.24, 0.14, 10), m.oak);
        w.rotation.z = Math.PI / 2; w.position.set(wx, 0.22, wz);
        turret.add(w);
      });
    });

    const barrel = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.42, 0.54, 2.05, 14), m.iron);
    barrel.rotation.x = Math.PI / 2 - 0.14;
    barrel.position.set(0, 0.88, 0.36); barrel.castShadow = true;
    // Signature twin lime-green bands near muzzle!
    const ring1 = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.46, 0.48, 0.2, 14), m.lime);
    ring1.rotation.x = Math.PI / 2 - 0.14; ring1.position.set(0, 0.96, 0.92);
    const ring2 = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.44, 0.46, 0.16, 14), m.lime);
    ring2.rotation.x = Math.PI / 2 - 0.14; ring2.position.set(0, 1.01, 1.24);
    const muzzle = new THREE.Mesh(towerGeo(THREE.SphereGeometry, 0.42, 12, 10), m.iron);
    muzzle.position.set(0, 1.04, 1.36);
    const breech = new THREE.Mesh(towerGeo(THREE.SphereGeometry, 0.5, 12, 10), m.iron);
    breech.position.set(0, 0.74, -0.58);

    turret.add(carriage, barrel, ring1, ring2, muzzle, breech);
    turret.scale.setScalar(0.95 + level * 0.08);
    g.add(turret);
    g.userData.turret = turret;
    return g;
  },
  updateBehavior(pad, dt, ctx) {
    const range = towerStat('cannon', 'range', pad.level);
    const fireRate = towerStat('cannon', 'rate', pad.level);
    const dmg = towerStat('cannon', 'dmg', pad.level);
    const splash = towerStat('cannon', 'splash', pad.level);
    const target = ctx.findNearestEnemy(pad.x, pad.z, range, true);
    if (target) {
      pad.angle = Math.atan2(target.x - pad.x, target.z - pad.z);
      if (pad.cooldown <= 0) {
        pad.cooldown = fireRate;
        pad.recoil = 0.38;
        ctx.spawnProjectile({
          kind: 'cannonball', x: pad.x, y: pad.y + 4.1, z: pad.z,
          target, speed: 32, dmg, splash, colorMat: ctx.lib.mat.bombBlack
        });
        ctx.audio.boom();
      }
    }
    if (pad.structMesh && pad.structMesh.userData.turret) {
      pad.structMesh.userData.turret.rotation.y = pad.angle;
      pad.structMesh.userData.turret.position.z = -pad.recoil * 0.42;
    }
  }
});

// =========================================================================
// 3. CATAPULT TOWER — Broad stone bastion, 6 bronze-capped buttresses,
//    bolted timber belt, 2 crane hooks, 8 merlons, wheeled siege catapult
// =========================================================================
TowerRegistry.register('catapult', {
  label: 'קטפולטה',
  icon: GameConfig.ASSETS.towers.catapult,
  role: 'בסטיון מצור כבד המשגר סלעים עצומים בקשת',
  maxLevel: 3,
  buildModel(level, lib) {
    const m = getTowerMats(lib);
    const g = new THREE.Group();

    // Massive dark foundation & 6 bronze-capped sloped stone buttresses
    const base = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 2.15, 2.38, 0.48, 12), m.darkBase);
    base.position.y = 0.24; base.castShadow = true; base.receiveShadow = true;
    g.add(base);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52;
      const b = new THREE.Group(); b.rotation.y = a;
      const butt = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.48, 1.8, 0.62), m.sandstone);
      butt.position.set(0, 0.95, 1.92); butt.rotation.x = 0.24; butt.castShadow = true;
      const cap = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.54, 0.24, 0.56), m.bronze);
      cap.position.set(0, 1.82, 1.72);
      b.add(butt, cap);
      g.add(b);
    }

    // Wide squat sandstone bastion drum
    const body = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.78, 1.98, 2.3, 14), m.sandstone);
    body.position.y = 1.52; body.castShadow = true; body.receiveShadow = true;
    g.add(body);

    // Horizontal bolted timber belt + front lime banner
    const belt = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.94, 1.94, 0.28, 14), m.oakDark);
    belt.position.y = 2.48;
    g.add(belt);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const plate = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.32, 0.34, 0.16), m.bronze);
      plate.position.set(Math.sin(a) * 1.96, 2.48, Math.cos(a) * 1.96);
      plate.rotation.y = a;
      g.add(plate);
    }
    const banner = makeLimeBanner(m, 0.62, 1.15);
    banner.position.set(0, 2.42, 1.98);
    g.add(banner);

    // 2 side crane booms with hanging iron hooks
    [-1, 1].forEach(side => {
      const boom = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.95, 0.2, 0.22), m.oak);
      boom.position.set(side * 2.25, 2.55, 0);
      const chain = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.035, 0.035, 0.72, 5), m.iron);
      chain.position.set(side * 2.62, 2.15, 0);
      const hook = new THREE.Mesh(towerGeo(THREE.TorusGeometry, 0.14, 0.04, 6, 8, Math.PI * 1.4), m.iron);
      hook.position.set(side * 2.62, 1.72, 0);
      g.add(boom, chain, hook);
    });

    // Wide stone parapet deck + 8 crenellations
    const deck = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.88, 1.88, 0.26, 14), m.oakDark);
    deck.position.y = 2.75;
    g.add(deck);
    g.add(makeCrenellations(m, 1.82, 2.78, 8, 0.78, 0.56, 0.44, false));

    // Wheeled Wooden Siege Catapult
    const cat = new THREE.Group();
    cat.position.y = 2.92;
    const baseFrame = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 1.58, 0.28, 2.15), m.oak);
    baseFrame.position.y = 0.34; baseFrame.castShadow = true;
    [-0.86, 0.86].forEach(wx => {
      [-0.72, 0.72].forEach(wz => {
        const w = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.32, 0.32, 0.16, 10), m.oakDark);
        w.rotation.z = Math.PI / 2; w.position.set(wx, 0.3, wz); w.castShadow = true;
        cat.add(w);
      });
    });
    // A-frame uprights & green torsion rope bar
    [-0.58, 0.58].forEach(sx => {
      const up = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.2, 1.35, 0.24), m.oak);
      up.position.set(sx, 1.05, 0.1); up.castShadow = true;
      const brace = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.18, 1.35, 0.2), m.oak);
      brace.position.set(sx, 0.96, 0.55); brace.rotation.x = -0.58;
      cat.add(up, brace);
    });
    const torsion = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.22, 0.22, 1.24, 10), m.lime);
    torsion.rotation.z = Math.PI / 2; torsion.position.set(0, 1.48, 0.1);

    // Animated throwing arm + iron spoon + boulder
    const arm = new THREE.Group();
    arm.position.set(0, 1.48, 0.1);
    const beam = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.24, 0.22, 2.35), m.oak);
    beam.position.set(0, 0.25, -0.75); beam.rotation.x = 0.42; beam.castShadow = true;
    const cup = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.46, 0.28, 0.34, 10), m.iron);
    cup.position.set(0, 0.85, -1.78);
    const rock = new THREE.Mesh(lib.geo.boulder, m.boulder);
    rock.scale.setScalar(0.82); rock.position.set(0, 1.15, -1.78);
    arm.add(beam, cup, rock);

    cat.add(baseFrame, torsion, arm);
    cat.scale.setScalar(0.95 + level * 0.08);
    g.add(cat);
    g.userData.arm = arm;
    return g;
  },
  updateBehavior(pad, dt, ctx) {
    const range = towerStat('catapult', 'range', pad.level);
    const fireRate = towerStat('catapult', 'rate', pad.level);
    const dmg = towerStat('catapult', 'dmg', pad.level);
    const splash = towerStat('catapult', 'splash', pad.level);
    const target = ctx.findNearestEnemy(pad.x, pad.z, range, true);
    if (target && pad.cooldown <= 0) {
      pad.cooldown = fireRate;
      pad.recoil = 0.55;
      ctx.spawnProjectile({
        kind: 'boulder',
        startX: pad.x, startY: pad.y + 4.4, startZ: pad.z,
        targetX: target.x, targetY: target.y, targetZ: target.z,
        t: 0, duration: 1.06, dmg, splash
      });
      ctx.audio.shoot(true);
    }
    if (pad.structMesh && pad.structMesh.userData.arm) {
      pad.structMesh.userData.arm.rotation.x = pad.recoil > 0 ? Math.sin(pad.recoil * Math.PI * 1.8) * 1.1 : 0;
    }
  }
});

// =========================================================================
// 4. MAGIC TOWER — Cream spire, spiral rune band, bronze gear crown,
//    glowing emerald-green crystals & orbiting claw-cradled energy orb
// =========================================================================
TowerRegistry.register('magic', {
  label: 'מגדל קסם',
  icon: GameConfig.ASSETS.towers.magic,
  role: 'מגדל קסם ארקאני היורה ברק ירוק שמדלג בין אויבים',
  maxLevel: 3,
  buildModel(level, lib) {
    const m = getTowerMats(lib);
    const g = new THREE.Group();

    // Broad cream sandstone base + 4 bronze-capped crystal buttresses
    const plinth = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.76, 1.98, 0.52, 12), m.stonePlinth);
    plinth.position.y = 0.26; plinth.castShadow = true;
    g.add(plinth);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const b = new THREE.Group(); b.rotation.y = a;
      const butt = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.5, 1.25, 0.55), m.sandstoneDark);
      butt.position.set(0, 0.72, 1.66); butt.rotation.x = 0.22; butt.castShadow = true;
      const cap = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.54, 0.2, 0.5), m.bronze);
      cap.position.set(0, 1.32, 1.54);
      const gem = new THREE.Mesh(towerGeo(THREE.OctahedronGeometry, 0.14, 0), m.magicGlow);
      gem.position.set(0, 0.65, 1.96);
      b.add(butt, cap, gem);
      g.add(b);
    }

    // Tall graceful sandstone spire
    const body = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.22, 1.52, 2.75, 14), m.sandstone);
    body.position.y = 1.82; body.castShadow = true; body.receiveShadow = true;
    g.add(body);

    // Arched door + glowing green pointed windows
    const door = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.66, 0.96, 0.22), m.oakDark);
    door.position.set(0, 0.98, 1.48);
    g.add(door);
    [-0.78, 0.78].forEach(a => {
      const win = makePointedWindow(m, true);
      win.position.set(Math.sin(a) * 1.36, 2.28, Math.cos(a) * 1.36);
      win.rotation.y = a;
      g.add(win);
    });

    // Spiral stone rune collar + bronze clasps
    const spiral = new THREE.Mesh(towerGeo(THREE.TorusGeometry, 1.42, 0.16, 8, 24), m.sandstoneDark);
    spiral.position.y = 1.72; spiral.rotation.x = Math.PI / 2 - 0.26;
    g.add(spiral);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const clasp = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.28, 0.34, 0.22), m.bronze);
      clasp.position.set(Math.sin(a) * 1.42, 1.72 + Math.cos(a) * 0.35, Math.cos(a) * 1.42);
      clasp.rotation.y = a;
      g.add(clasp);
    }

    // Crown parapet + 6 merlons with glowing emerald diamond gems
    const crown = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.66, 1.38, 0.56, 14), m.sandstone);
    crown.position.y = 3.22; crown.castShadow = true;
    g.add(crown);
    g.add(makeCrenellations(m, 1.46, 3.44, 6, 0.76, 0.62, 0.42, true));

    // Side lime banner + decorative bronze gear
    const banner = makeLimeBanner(m, 0.54, 1.05);
    banner.position.set(0, 3.25, 1.72);
    g.add(banner);
    const sideGear = new THREE.Mesh(towerGeo(THREE.TorusGeometry, 0.45, 0.1, 6, 10), m.bronze);
    sideGear.position.set(-1.38, 3.05, 0.65); sideGear.rotation.y = -0.9;
    g.add(sideGear);

    // Bronze gear turntable & 4 curved golden claws cradling glowing emerald orb
    const gear = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.02, 1.02, 0.22, 12), m.bronze);
    gear.position.y = 3.68;
    const claws = new THREE.Group();
    claws.position.y = 3.78;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const prong = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.18, 1.08, 0.22), m.bronze);
      prong.position.set(Math.sin(a) * 0.72, 0.62, Math.cos(a) * 0.72);
      prong.rotation.y = a; prong.rotation.x = -0.22; prong.castShadow = true;
      claws.add(prong);
    }
    const orb = new THREE.Mesh(towerGeo(THREE.SphereGeometry, 0.54, 14, 12), m.magicGlow);
    orb.position.y = 4.62;
    const core = new THREE.Mesh(towerGeo(THREE.SphereGeometry, 0.32, 10, 8), m.magicCore);
    core.position.y = 4.62;

    g.add(gear, claws, orb, core);
    g.userData.orb = orb;
    g.userData.core = core;
    g.userData.gear = gear;
    g.userData.claws = claws;
    return g;
  },
  updateBehavior(pad, dt, ctx) {
    const range = towerStat('magic', 'range', pad.level);
    const fireRate = towerStat('magic', 'rate', pad.level);
    const dmg = towerStat('magic', 'dmg', pad.level);
    const chains = Math.round(towerStat('magic', 'chains', pad.level));
    if (pad.structMesh && pad.structMesh.userData.orb) {
      const ud = pad.structMesh.userData;
      const y = (ud.orbBaseY != null ? ud.orbBaseY : 4.62) + Math.sin(ctx.globalTime * 4.5) * 0.18;
      pad.structMesh.userData.orb.position.y = y;
      pad.structMesh.userData.core.position.y = y;
      pad.structMesh.userData.gear.rotation.y += dt * 0.9;
      pad.structMesh.userData.claws.rotation.y -= dt * 0.6;
    }
    const target = ctx.findNearestEnemy(pad.x, pad.z, range, true);
    if (target && pad.cooldown <= 0) {
      pad.cooldown = fireRate;
      ctx.spawnProjectile({
        kind: 'arcane', x: pad.x, y: pad.y + ((pad.structMesh && pad.structMesh.userData.orbBaseY) || 4.6), z: pad.z,
        target, speed: 38, dmg, chains,
        colorMat: getTowerMats(ctx.lib).magicGlow
      });
      ctx.audio.arcane();
    }
  }
});

// =========================================================================
// 5. MORTAR, FROST, BARRACKS, BARRICADE, CASTLE UPGRADE (Clean cohesive style)
// =========================================================================
TowerRegistry.register('mortar', {
  label: 'מרגמה',
  maxLevel: 3,
  buildModel(level, lib) {
    const m = getTowerMats(lib);
    const g = new THREE.Group();

    // Stone plinth & 4 oak buttresses with lime bands
    const plinth = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.9, 2.1, 0.46, 12), m.darkBase);
    plinth.position.y = 0.23; plinth.castShadow = true; plinth.receiveShadow = true;
    g.add(plinth);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const b = new THREE.Group(); b.rotation.y = a;
      const post = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.4, 0.85, 0.58), m.oak);
      post.position.set(0, 0.45, 1.72); post.rotation.x = 0.3; post.castShadow = true;
      const band = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.44, 0.15, 0.62), m.lime);
      band.position.set(0, 0.48, 1.72); band.rotation.x = 0.3;
      b.add(post, band);
      g.add(b);
    }

    // Dressed sandstone bastion body & parapet ring
    const base = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.56, 1.76, 1.4, 14), m.sandstone);
    base.position.y = 1.1; base.castShadow = true; base.receiveShadow = true;
    g.add(base);

    const deck = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.78, 1.62, 0.3, 14), m.oakDark);
    deck.position.y = 1.85; deck.castShadow = true;
    g.add(deck);
    g.add(makeCrenellations(m, 1.62, 1.98, 6, 0.72, 0.48, 0.38, false));

    const banner = makeLimeBanner(m, 0.5, 0.9);
    banner.position.set(0, 1.92, 1.86);
    g.add(banner);

    // Timber cradle mounts holding the mortar barrel
    [-0.86, 0.86].forEach(sx => {
      const mount = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.28, 0.95, 0.95), m.oak);
      mount.position.set(sx, 2.25, 0); mount.castShadow = true;
      const axle = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.16, 0.16, 0.38, 10), m.bronze);
      axle.rotation.z = Math.PI / 2; axle.position.set(sx, 2.42, 0);
      g.add(mount, axle);
    });

    // Grouped barrel so rings, bore and lime band stay attached during recoil
    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 2.45, 0);
    barrelGroup.rotation.x = 0.52;

    const barrel = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.68, 0.84, 1.8, 16), m.iron);
    barrel.castShadow = true; barrel.receiveShadow = true;

    const bore = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.5, 0.5, 0.06, 16), m.windowDark);
    bore.position.y = 0.89;

    const muzzleRing = new THREE.Mesh(towerGeo(THREE.TorusGeometry, 0.68, 0.09, 8, 18), m.bronze);
    muzzleRing.rotation.x = Math.PI / 2;
    muzzleRing.position.y = 0.88;

    const breechRing = new THREE.Mesh(towerGeo(THREE.TorusGeometry, 0.82, 0.08, 8, 18), m.bronze);
    breechRing.rotation.x = Math.PI / 2;
    breechRing.position.y = -0.78;

    const limeBand = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.75, 0.79, 0.16, 16), m.lime);
    limeBand.position.y = 0.25;

    barrelGroup.add(barrel, bore, muzzleRing, breechRing, limeBand);
    barrelGroup.scale.setScalar(0.95 + level * 0.07);
    g.add(barrelGroup);

    g.userData.barrel = barrelGroup;
    return g;
  },
  updateBehavior(pad, dt, ctx) {
    const range = towerStat('mortar', 'range', pad.level);
    const fireRate = towerStat('mortar', 'rate', pad.level);
    const dmg = towerStat('mortar', 'dmg', pad.level);
    const splash = towerStat('mortar', 'splash', pad.level);
    const target = ctx.findNearestEnemy(pad.x, pad.z, range, true);
    if (target) {
      pad.angle = Math.atan2(target.x - pad.x, target.z - pad.z);
      if (pad.cooldown <= 0) {
        pad.cooldown = fireRate;
        pad.recoil = 0.42;
        ctx.spawnProjectile({
          kind: 'bomb',
          startX: pad.x, startY: pad.y + 3.2, startZ: pad.z,
          targetX: target.x, targetY: target.y, targetZ: target.z,
          t: 0, duration: 0.88, dmg, splash
        });
        ctx.audio.shoot(true);
      }
    }
    if (pad.structMesh && pad.structMesh.userData.barrel) {
      const b = pad.structMesh.userData.barrel;
      b.position.y = (b.userData.baseY != null ? b.userData.baseY : 2.45) - pad.recoil * 0.28;
      b.position.z = -pad.recoil * 0.16;
      b.scale.y = (0.95 + pad.level * 0.07) * (1 - pad.recoil * 0.18);
    }
  }
});

TowerRegistry.register('frost', {
  label: 'מגדל קרח',
  maxLevel: 3,
  buildModel(level, lib) {
    const codeModel = () => {
      const m = getTowerMats(lib);
      const g = new THREE.Group();
      const base = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 1.5, 1.72, 1.1, 10), m.sandstone);
      base.position.y = 0.55; base.castShadow = true;
      const spire = new THREE.Mesh(towerGeo(THREE.ConeGeometry, 0.75, 2.3 + level * 0.35, 6), lib.mat.iceBlue);
      spire.position.y = 2.15; spire.castShadow = true;
      const crystal = new THREE.Mesh(lib.geo.iceShard, lib.mat.iceGlow);
      crystal.position.y = 3.55 + level * 0.25;
      g.add(base, spire, crystal);
      g.userData.crystal = crystal;
      return g;
    };
    // Blender model (assets/models/tower_frost.glb); grows a little per level
    return ModelLibrary.instance('tower_frost', codeModel, (obj, holder, fromGlb) => {
      if (fromGlb) obj.scale.setScalar(0.88 + level * 0.05);
      const crystal = fromGlb ? obj.getObjectByName('crystal') : obj.userData.crystal;
      if (crystal) {
        crystal.userData.baseY = crystal.position.y;
        holder.userData.crystal = crystal;
      }
    });
  },
  updateBehavior(pad, dt, ctx) {
    const range = towerStat('frost', 'range', pad.level);
    const fireRate = towerStat('frost', 'rate', pad.level);
    const dmg = towerStat('frost', 'dmg', pad.level);
    const target = ctx.findNearestEnemy(pad.x, pad.z, range, true);
    if (pad.structMesh && pad.structMesh.userData.crystal) {
      pad.structMesh.userData.crystal.rotation.y += dt * 2.2;
      const cr = pad.structMesh.userData.crystal;
      cr.position.y = cr.userData.baseY + Math.sin(ctx.globalTime * 4) * 0.18;
    }
    if (target && pad.cooldown <= 0) {
      pad.cooldown = fireRate;
      ctx.spawnProjectile({
        kind: 'frost', x: pad.x, y: pad.y + 3.5, z: pad.z,
        target, speed: 30, dmg, splash: towerStat('frost', 'splash', pad.level), slowDur: towerStat('frost', 'slow', pad.level),
        colorMat: ctx.lib.mat.iceGlow
      });
      ctx.audio.frost();
    }
  }
});

// ?barrackscnt=0 = old filter() count
const BARRACKS_COUNT = typeof location === 'undefined' || new URLSearchParams(location.search).get('barrackscnt') !== '0';

TowerRegistry.register('barracks', {
  label: 'צריף אבירים',
  maxLevel: 3,
  buildModel(level, lib) {
    const codeModel = () => {
      const m = getTowerMats(lib);
      const g = new THREE.Group();
      const base = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 2.6, 0.45, 2.5), m.stonePlinth);
      base.position.y = 0.22;
      const body = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 2.2, 1.55, 2.1), m.sandstone);
      body.position.y = 1.22; body.castShadow = true;
      const roof = new THREE.Mesh(towerGeo(THREE.ConeGeometry, 1.9, 1.25, 4), lib.mat.allyBlue);
      roof.position.y = 2.6; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
      g.add(base, body, roof);
      return g;
    };
    // Blender model (assets/models/tower_barracks.glb); slightly bigger per level
    return ModelLibrary.instance('tower_barracks', codeModel, (obj, holder, fromGlb) => {
      if (fromGlb) obj.scale.setScalar(0.85 + level * 0.05);
    });
  },
  updateBehavior(pad, dt, ctx) {
    const cap = pad.level * 2;
    let n;
    if (BARRACKS_COUNT) {
      // Perf: no array per barracks per frame; skip the count while on cooldown
      if (pad.cooldown > 0) return;
      n = 0;
      const al = ctx.allies;
      for (let i = 0; i < al.length && n < cap; i++) if (al[i].padId === pad.id) n++;
    } else n = ctx.allies.filter(a => a.padId === pad.id).length;
    if (n < cap && pad.cooldown <= 0) {
      pad.cooldown = 4.5;
      ctx.spawnAlly(pad);
    }
  }
});

TowerRegistry.register('barricade', {
  label: 'מחסום',
  maxLevel: 2,
  buildModel(level, lib) {
    const m = getTowerMats(lib);
    const g = new THREE.Group();
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.25 + level * 0.35, 1.05),
      level >= 2 ? m.sandstone : m.oak
    );
    wall.position.y = 0.65; wall.castShadow = true;
    g.add(wall);
    return g;
  },
  updateBehavior() {}
});

TowerRegistry.register('goldmine', {
  label: 'מכרה זהב',
  role: 'לא יורה. בתחילת כל גל מכניס זהב (רמה 1: 12, רמה 2: 26, רמה 3: 42). מוקדם משתלם, מאוחר לא.',
  maxLevel: 3,
  buildModel(level, lib) {
    const m = getTowerMats(lib);
    const g = new THREE.Group();
    if (!m.mineRock) m.mineRock = new THREE.MeshStandardMaterial({ color: '#6e6255', roughness: 0.95, flatShading: true });
    const rock = new THREE.Mesh(towerGeo(THREE.DodecahedronGeometry, 1.7, 0), m.mineRock);
    rock.scale.set(1.15, 0.62 + level * 0.06, 0.9); rock.position.set(0, 0.7, -0.45); rock.castShadow = true; g.add(rock);
    const hole = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 1.15, 1.15, 0.2), new THREE.MeshBasicMaterial({ color: '#120c08' }));
    hole.position.set(0, 0.78, 0.98); g.add(hole);
    const beam = (w, h, d, x, y, z) => { const b = new THREE.Mesh(towerGeo(THREE.BoxGeometry, w, h, d), m.oak); b.position.set(x, y, z); b.castShadow = true; g.add(b); };
    beam(0.2, 1.5, 0.22, -0.68, 0.85, 1.02); beam(0.2, 1.5, 0.22, 0.68, 0.85, 1.02); beam(1.7, 0.22, 0.26, 0, 1.62, 1.02);
    const gold = lib.mat.gold;
    const n = 3 + level * 4;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39, r = 0.25 + 0.11 * Math.sqrt(i);
      const nug = new THREE.Mesh(towerGeo(THREE.OctahedronGeometry, 0.2 + (i % 3) * 0.05, 0), gold);
      nug.position.set(1.2 + Math.cos(a) * r * 0.8, 0.32 + (n - i) * 0.018, 1.15 + Math.sin(a) * r * 0.6);
      nug.rotation.set(i, i * 0.7, 0); nug.castShadow = true; g.add(nug);
    }
    if (level >= 2) { // mine cart full of gold
      const cart = new THREE.Mesh(towerGeo(THREE.BoxGeometry, 0.95, 0.5, 0.65), m.iron);
      cart.position.set(-1.25, 0.55, 1.25); cart.castShadow = true; g.add(cart);
      for (const wx of [-0.32, 0.32]) for (const wz of [-0.34, 0.34]) {
        const w = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.15, 0.15, 0.08, 10), m.oakDark);
        w.rotation.x = Math.PI / 2; w.position.set(-1.25 + wx, 0.22, 1.25 + wz); g.add(w);
      }
      const load = new THREE.Mesh(towerGeo(THREE.DodecahedronGeometry, 0.36, 0), gold);
      load.scale.y = 0.55; load.position.set(-1.25, 0.84, 1.25); g.add(load);
    }
    if (level >= 3) { // winch on top of the hill
      beam(0.18, 1.3, 0.18, -0.45, 1.85, -0.4); beam(0.18, 1.3, 0.18, 0.45, 1.85, -0.4); beam(1.15, 0.16, 0.16, 0, 2.5, -0.4);
      const drum = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.22, 0.22, 0.75, 10), m.oakDark);
      drum.rotation.z = Math.PI / 2; drum.position.set(0, 2.3, -0.4); g.add(drum); g.userData.drum = drum;
    }
    g.scale.setScalar(1.35);
    return g;
  },
  updateBehavior(pad, dt) {
    const d = pad.structMesh && pad.structMesh.userData && pad.structMesh.userData.drum;
    if (d) d.rotation.x += dt * 1.5;
  }
});

TowerRegistry.register('castle_upgrade', {
  label: 'שדרוג טירה',
  maxLevel: 3,
  buildModel(level, lib) {
    const star = new THREE.Mesh(towerGeo(THREE.OctahedronGeometry, 0.68, 0), lib.mat.gold);
    star.position.y = 1.25;
    return star;
  },
  updateBehavior(pad, dt) {
    if (pad.structMesh) pad.structMesh.rotation.y += dt * 1.8;
  }
});
// =========================================================================
// KayKit Medieval Hexagon towers (CC0, Kay Lousberg) — one art style with the characters.
// Weapon heads (turret, barrel, orb, …) from the models above sit on a KayKit stone tower whose look
// tells the level: blue → red (+1 flag) → yellow/gold (+2 flags, taller). Gameplay, ranges and the
// userData parts the update code animates are unchanged. Falls back to the old model if a file is missing.
// =========================================================================
const KK_TIER = { 1: 'blue', 2: 'red', 3: 'yellow' };
function kkClone(name) { const e = ModelLibrary.load(name); return e.scene ? e.scene.clone(true) : null; }
function kkFlags(group, level, topY, half) {
  if (level < 2) return;
  const spots = level === 2 ? [[half, half]] : [[half, half], [-half, -half]];
  for (const [x, z] of spots) {
    const f = kkClone('kk_flag_' + KK_TIER[level]); if (!f) continue;
    f.scale.setScalar(1.6); f.position.set(x, topY - 0.1, z); group.add(f);
  }
}
function kkTowerBody(level) {
  const base = kkClone('kk_tower_base_' + KK_TIER[level]); if (!base) return null;
  const s = 3.0, sy = s * (0.8 + 0.1 * level);
  base.scale.set(s, sy, s);
  base.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const g = new THREE.Group(); g.add(base);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(base);
  return { g, topY: box.max.y, half: (box.max.x - box.min.x) * 0.36 };
}
[].forEach(id => { // (magic now has its own KayKit + Kenney block below)
  const def = TowerRegistry.get(id); const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const old = orig.call(this, level, lib);
    const body = kkTowerBody(level); if (!body) return old;
    // weapon roots: the children of the old model that hold the parts its update() animates
    const roots = new Set();
    for (const v of Object.values(old.userData)) {
      if (!v || !v.isObject3D) continue;
      let o = v; while (o.parent && o.parent !== old) o = o.parent;
      if (o.parent === old) roots.add(o);
    }
    if (!roots.size) return old;
    old.updateMatrixWorld(true);
    const wb = new THREE.Box3(); roots.forEach(r => wb.expandByObject(r));
    if (wb.max.y - wb.min.y > 3.2) return old;            // weapon tangled with the body: keep the old model
    const floor = body.topY - 0.32;
    roots.forEach(r => { old.remove(r); r.position.y += floor - wb.min.y; body.g.add(r); });
    kkFlags(body.g, level, body.topY, body.half);
    body.g.userData = old.userData;
    return body.g;
  };
});
{ // catapult: KayKit's own catapult tower; its arm swings when it fires
  const def = TowerRegistry.get('catapult'); const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const t = kkClone('kk_tower_catapult_' + KK_TIER[level]); if (!t) return orig.call(this, level, lib);
    const s = 3.0, g = new THREE.Group();
    t.scale.set(s, s * (0.8 + 0.1 * level), s);
    t.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(t);
    const arm = t.getObjectByName('catapult_arm_' + KK_TIER[level]);
    if (arm) g.userData.arm = arm;
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(t);
    kkFlags(g, level, box.max.y - 0.6, (box.max.x - box.min.x) * 0.34);
    return g;
  };
}
{ // barracks: KayKit barracks, colour by level
  const def = TowerRegistry.get('barracks'); const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const b = kkClone('kk_barracks_' + KK_TIER[level]); if (!b) return orig.call(this, level, lib);
    b.scale.setScalar(2.0 + level * 0.1);
    b.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const g = new THREE.Group(); g.add(b); return g;
  };
}

// Kenney Tower Defense Kit weapons (CC0, kenney.nl) on KayKit towers: ballista, cannon, mortar.
// Each weapon sits in a mount at the tower top; the update code moves the same userData parts as before.
function knWeapon(name, scale) {
  const w = kkClone(name); if (!w) return null;
  w.scale.setScalar(scale);
  w.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return w;
}
{ // ballista: turret turns to aim, the bolt slides back on each shot
  const def = TowerRegistry.get('ballista'); const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const body = kkTowerBody(level); const S = 3.3 + level * 0.25;
    const w = body && knWeapon('kn_weapon_ballista', S); if (!w) return orig.call(this, level, lib);
    const mount = new THREE.Group(); mount.position.y = body.topY - 0.3; body.g.add(mount);
    const turret = new THREE.Group(); turret.add(w); mount.add(turret);
    const arrow = w.getObjectByName('arrow');
    const bolt = new THREE.Group(); bolt.position.z = 0.55; turret.add(bolt);
    if (arrow) {
      arrow.parent.remove(arrow);
      arrow.position.set(arrow.position.x * S, arrow.position.y * S, arrow.position.z * S - 0.55); arrow.scale.setScalar(S);
      bolt.add(arrow);
    }
    kkFlags(body.g, level, body.topY, body.half);
    body.g.userData.turret = turret; body.g.userData.bolt = bolt;
    return body.g;
  };
}
{ // cannon: turret turns, kicks back when it fires
  const def = TowerRegistry.get('cannon'); const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const body = kkTowerBody(level); const S = 3.4 + level * 0.3;
    const w = body && knWeapon('kn_weapon_cannon', S); if (!w) return orig.call(this, level, lib);
    const mount = new THREE.Group(); mount.position.y = body.topY - 0.3; body.g.add(mount);
    const turret = new THREE.Group(); turret.add(w); mount.add(turret);
    kkFlags(body.g, level, body.topY, body.half);
    body.g.userData.turret = turret;
    return body.g;
  };
}
{ // mortar: the same cannon model pointed at the sky; it squashes and sinks on each shot
  const def = TowerRegistry.get('mortar'); const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const body = kkTowerBody(level); const S = 3.6 + level * 0.3;
    const w = body && knWeapon('kn_weapon_cannon', S); if (!w) return orig.call(this, level, lib);
    const barrelNode = w.getObjectByName('barrel'); if (barrelNode) barrelNode.rotation.x = -1.0;   // muzzle up
    const mount = new THREE.Group(); mount.position.y = body.topY - 0.3; body.g.add(mount);
    const barrel = new THREE.Group(); barrel.userData.baseY = 0; barrel.add(w); mount.add(barrel);
    kkFlags(body.g, level, body.topY, body.half);
    body.g.userData.barrel = barrel;
    return body.g;
  };
}
{ // frost: KayKit tower with a floating, spinning ice crystal on top
  const def = TowerRegistry.get('frost'); const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const body = kkTowerBody(level); if (!body) return orig.call(this, level, lib);
    const crystal = new THREE.Mesh(lib.geo.iceShard, lib.mat.iceGlow);
    crystal.scale.set(2.2 + level * 0.3, (2.2 + level * 0.3) * 1.6, 2.2 + level * 0.3);
    crystal.position.y = body.topY + 1.3; crystal.userData.baseY = crystal.position.y; crystal.castShadow = true;
    body.g.add(crystal);
    kkFlags(body.g, level, body.topY, body.half);
    body.g.userData.crystal = crystal;
    return body.g;
  };
}
{ // barricade: a wall of KayKit crates, barrels and sacks across the road; level 2 is stacked higher
  const def = TowerRegistry.get('barricade'); const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const g = new THREE.Group();
    const put = (name, x, y, z, s, ry) => { const o = kkClone(name); if (!o) return false; o.scale.setScalar(s); o.position.set(x, y, z); o.rotation.y = ry || 0; o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); g.add(o); return true; };
    if (!put('kk_prop_crate_long_A', -1.1, 0, 0, 2.2, Math.PI / 2)) return orig.call(this, level, lib);
    put('kk_prop_crate_long_A', 1.1, 0, 0.05, 2.2, Math.PI / 2 + 0.06);
    put('kk_prop_barrel', -2.3, 0, 0.35, 2.0);
    put('kk_prop_sack', 2.3, 0, -0.3, 2.2, 0.4);
    if (level >= 2) { put('kk_prop_crate_A_big', -0.6, 0.85, 0, 1.9, 0.2); put('kk_prop_crate_A_big', 0.9, 0.85, 0.1, 1.9, -0.3); }
    return g;
  };
}

{ // magic: KayKit body + a floating Kenney crystal that glows, with three small shards circling it
  const def = TowerRegistry.get('magic'); const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const body = kkTowerBody(level); const big = body && kkClone('kn_crystal_large');
    if (!big) return orig.call(this, level, lib);
    const m = getTowerMats(lib);
    const glow = (o, mat) => o.traverse(c => { if (c.isMesh) { c.material = mat; c.castShadow = true; } });
    const orbY = body.topY + 1.1 + level * 0.12;
    const orb = new THREE.Group(); orb.position.y = orbY;
    const S = 1.6 + level * 0.25; big.scale.setScalar(S); glow(big, m.magicGlow);
    big.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(big);
    big.position.y = -(bb.min.y + bb.max.y) / 2; orb.add(big);
    const core = new THREE.Mesh(towerGeo(THREE.SphereGeometry, 0.22, 8, 6), m.magicCore); core.position.y = orbY;
    const claws = new THREE.Group(); claws.position.y = orbY - 0.2;
    for (let i = 0; i < 3; i++) {
      const sh = kkClone('kn_crystal_large'); sh.scale.setScalar(0.55 + level * 0.05); glow(sh, m.magicGlow);
      const a = (i / 3) * Math.PI * 2; sh.position.set(Math.sin(a) * (1.45 + level * 0.1), 0, Math.cos(a) * (1.45 + level * 0.1));
      claws.add(sh);
    }
    const gear = new THREE.Group();
    body.g.add(orb, core, claws, gear);
    kkFlags(body.g, level, body.topY, body.half);
    Object.assign(body.g.userData, { orb, core, claws, gear, orbBaseY: orbY });
    return body.g;
  };
}

// =========================================================================
// Waving pennants (art direction step 2): every tower gets a tall pole with a red or blue pennant
// that ripples in the wind. One shared material per colour; the wave runs in the vertex shader
// (uniform time, phase from the tower's world position), so a full map costs no per-frame CPU.
// Pole runs up through the tower so only its top shows; the pennant blows toward +x everywhere.
// =========================================================================
const PENNANT = (() => {
  const uTime = { value: 0 };
  const LEN = 2.8, H = 1.15;
  const geo = new THREE.PlaneGeometry(LEN, H, 10, 2);
  geo.translate(LEN / 2, -H / 2, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {            // taper to a point: triangle pennant
    const k = p.getX(i) / LEN;
    p.setY(i, -H / 2 + (p.getY(i) + H / 2) * (1 - 0.88 * k));
  }
  geo.computeVertexNormals();
  const mk = hex => {
    const m = new THREE.MeshLambertMaterial({ color: hex, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `vec3 transformed = vec3( position );
         float kx = clamp(position.x / ${LEN.toFixed(2)}, 0.0, 1.0);
         float ph = modelMatrix[3][0] * 0.37 + modelMatrix[3][2] * 0.23;
         transformed.z += sin(kx * 6.0 - uTime * 6.5 + ph) * 0.24 * kx;
         transformed.y += sin(kx * 4.0 - uTime * 4.3 + ph) * 0.07 * kx;`);
    };
    m.customProgramCacheKey = () => 'pennant';
    return m;
  };
  const mats = { red: mk(0xc4473a), blue: mk(0x3d63b0) };
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x5a3e2b });
  const knobMat = new THREE.MeshLambertMaterial({ color: 0xd9a24e, emissive: 0x3a2408 });
  const knobGeo = new THREE.SphereGeometry(0.13, 8, 6);
  function attach(group, colour, scale) {
    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    if (!isFinite(box.max.y)) return;
    const w = Math.min(box.max.x - box.min.x, box.max.z - box.min.z);
    const cx = (box.max.x + box.min.x) / 2, cz = (box.max.z + box.min.z) / 2;
    const top = box.max.y + 1.0 * scale, bottom = Math.max(0.3, box.max.y * 0.35);
    const pole = new THREE.Mesh(towerGeo(THREE.CylinderGeometry, 0.06, 0.08, top - bottom, 6), poleMat);
    const px = cx + w * 0.28, pz = cz + w * 0.28;
    pole.position.set(px, (top + bottom) / 2, pz); pole.castShadow = true;
    const knob = new THREE.Mesh(knobGeo, knobMat); knob.position.set(px, top + 0.08, pz);
    const flag = new THREE.Mesh(geo, mats[colour]);
    flag.position.set(px + 0.05, top - 0.12, pz); flag.scale.setScalar(scale);
    group.add(pole, knob, flag);
  }
  return { uTime, attach };
})();
['ballista', 'cannon', 'catapult', 'magic', 'mortar', 'frost', 'barracks'].forEach((id, i) => {
  const def = TowerRegistry.get(id); if (!def) return;
  const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const g = orig.call(this, level, lib);
    try { PENNANT.attach(g, i % 2 ? 'blue' : 'red', 0.85 + 0.15 * level); } catch (e) { /* keep tower without flag */ }
    return g;
  };
});
