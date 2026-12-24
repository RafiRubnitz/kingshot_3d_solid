// =========================================================================
// 5. ENEMY REGISTRY (Articulated 3D Meshes — add new enemies in 1 block!)
// =========================================================================
function buildArticulatedBiped(lib, opts) {
  const g = new THREE.Group();
  const { geo, mat } = lib;

  // Legs (pivots at hip for stride animation)
  const legL = new THREE.Group(); legL.position.set(-0.14, 0.42, 0);
  const legLMesh = new THREE.Mesh(geo.limb, opts.legMat); legLMesh.position.y = -0.21; legLMesh.castShadow = true;
  legL.add(legLMesh);
  const legR = new THREE.Group(); legR.position.set(0.14, 0.42, 0);
  const legRMesh = new THREE.Mesh(geo.limb, opts.legMat); legRMesh.position.y = -0.21; legRMesh.castShadow = true;
  legR.add(legRMesh);

  // Torso & belt
  const torso = new THREE.Mesh(geo.torso, opts.torsoMat);
  torso.position.y = 0.72;
  torso.castShadow = true;

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.56), mat.wood);
  belt.position.y = 0.48;

  // Arms
  const armL = new THREE.Group(); armL.position.set(-0.42, 0.94, 0);
  const armLMesh = new THREE.Mesh(geo.arm, opts.armMat); armLMesh.position.y = -0.18; armLMesh.castShadow = true;
  armL.add(armLMesh);

  const armR = new THREE.Group(); armR.position.set(0.42, 0.94, 0);
  const armRMesh = new THREE.Mesh(geo.arm, opts.armMat); armRMesh.position.y = -0.18; armRMesh.castShadow = true;
  armR.add(armRMesh);

  // Pauldrons
  const pL = new THREE.Mesh(geo.pauldron, opts.pauldronMat || opts.torsoMat);
  pL.position.set(-0.42, 0.98, 0);
  const pR = new THREE.Mesh(geo.pauldron, opts.pauldronMat || opts.torsoMat);
  pR.position.set(0.42, 0.98, 0);

  // Head
  const head = new THREE.Mesh(geo.head, opts.headMat || mat.enemySkin);
  head.position.y = 1.24;
  head.castShadow = true;

  // Eyes
  const eyeL = new THREE.Mesh(geo.eye, opts.eyeMat || mat.enemyDarkIron);
  eyeL.position.set(-0.09, 1.25, 0.23);
  const eyeR = new THREE.Mesh(geo.eye, opts.eyeMat || mat.enemyDarkIron);
  eyeR.position.set(0.09, 1.25, 0.23);

  g.add(legL, legR, torso, belt, armL, armR, pL, pR, head, eyeL, eyeR);
  return { group: g, parts: { legL, legR, armL, armR, head, torso } };
}

const EnemyRegistry = new Registry('enemies');

EnemyRegistry.register('shield', {
  name: 'נושא מגן',
  role: 'קו ראשון משוריין עם מגן עפיפון כבד',
  portrait: GameConfig.ASSETS.enemies.shield,
  hp: 65, speed: 3.1, dmg: 9, reward: 4, radius: 0.68, scale: 1.12,
  buildModel(lib) {
    const { geo, mat } = lib;
    const b = buildArticulatedBiped(lib, {
      torsoMat: mat.enemyCrimson,
      legMat: mat.enemyDarkIron,
      armMat: mat.enemyCrimson,
      pauldronMat: mat.enemyIron
    });
    // Steel helmet + visor brim + red plume
    const helm = new THREE.Mesh(geo.helmet, mat.enemyIron);
    helm.position.y = 1.3;
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.34), mat.enemyCrimson);
    plume.position.set(0, 1.62, -0.05);
    // Kite shield with gold rim and central diamond crest
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(0, 0.78, 0.48);
    const rim = new THREE.Mesh(geo.shieldRim, mat.shieldRim);
    const face = new THREE.Mesh(geo.shieldBody, mat.shieldOrange);
    face.position.z = 0.04; face.castShadow = true;
    const crest = new THREE.Mesh(geo.shieldCrest, mat.gold);
    crest.position.set(0, 0.08, 0.12);
    crest.scale.set(0.95, 1.25, 0.45);
    shieldGroup.add(rim, face, crest);
    // Short spear in right hand
    const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 5), mat.wood);
    spear.position.set(0, -0.08, 0.15);
    spear.rotation.x = Math.PI * 0.25;
    b.parts.armR.add(spear);

    b.group.add(helm, plume, shieldGroup);
    b.group.scale.setScalar(1.12);
    return b;
  }
});

EnemyRegistry.register('soldier', {
  name: 'לוחם חרב',
  role: 'חיל רגלים אדום מהיר בחזית',
  portrait: GameConfig.ASSETS.enemies.soldier,
  hp: 34, speed: 4.1, dmg: 6, reward: 3, radius: 0.56, scale: 1.04,
  buildModel(lib) {
    const { geo, mat } = lib;
    const b = buildArticulatedBiped(lib, {
      torsoMat: mat.enemyCrimson,
      legMat: mat.enemyLeather,
      armMat: mat.enemyCrimson,
      pauldronMat: mat.enemyDark
    });
    // Chestplate highlight
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.52), mat.enemyIron);
    plate.position.y = 0.78;
    // Round steel helmet
    const helm = new THREE.Mesh(geo.helmet, mat.enemyIron);
    helm.position.y = 1.29;
    const helmBand = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 10), mat.enemyDarkIron);
    helmBand.position.y = 1.32;
    // Broadsword in right hand
    const sword = new THREE.Group();
    sword.position.set(0, -0.34, 0.16);
    sword.rotation.x = Math.PI * 0.38;
    const blade = new THREE.Mesh(geo.blade, mat.enemyIron);
    blade.position.y = 0.34;
    const guard = new THREE.Mesh(geo.crossguard, mat.gold);
    sword.add(blade, guard);
    b.parts.armR.add(sword);

    b.group.add(plate, helm, helmBand);
    b.group.scale.setScalar(1.04);
    return b;
  }
});

EnemyRegistry.register('runner', {
  name: 'פושט מכונף',
  role: 'רץ זריז עם צמד פגיונות',
  portrait: GameConfig.ASSETS.enemies.runner,
  hp: 28, speed: 5.8, dmg: 5, reward: 3, radius: 0.5, scale: 0.96,
  buildModel(lib) {
    const { geo, mat } = lib;
    const b = buildArticulatedBiped(lib, {
      torsoMat: mat.enemyLeather,
      legMat: mat.enemyDarkIron,
      armMat: mat.enemyLeather,
      pauldronMat: mat.gold
    });
    // Golden winged helmet
    const helm = new THREE.Mesh(geo.helmet, mat.gold);
    helm.position.y = 1.3;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.22), mat.gold);
    wingL.position.set(-0.31, 1.44, -0.05); wingL.rotation.z = 0.45;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.22), mat.gold);
    wingR.position.set(0.31, 1.44, -0.05); wingR.rotation.z = -0.45;
    // Twin daggers
    [-1, 1].forEach(side => {
      const dag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.11), mat.enemyIron);
      dag.position.set(0, -0.32, 0.14);
      dag.rotation.x = Math.PI * 0.42;
      (side < 0 ? b.parts.armL : b.parts.armR).add(dag);
    });
    // Lean forward slightly
    b.group.rotation.x = 0.14;
    b.group.add(helm, wingL, wingR);
    b.group.scale.setScalar(0.96);
    return b;
  }
});

EnemyRegistry.register('sapper', {
  name: 'חבלן פצצות',
  role: 'חדש! נושא פצצה בוערת — מתפוצץ ליד הטירה',
  portrait: GameConfig.ASSETS.enemies.sapper,
  hp: 46, speed: 3.9, dmg: 22, reward: 6, radius: 0.58, scale: 1.0,
  explodeOnHitCastle: true,
  buildModel(lib) {
    const { geo, mat } = lib;
    const b = buildArticulatedBiped(lib, {
      torsoMat: mat.sapperHood,
      legMat: mat.wood,
      armMat: mat.sapperHood,
      pauldronMat: mat.wood
    });
    // Hood + brass goggles
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.58, 7), mat.sapperHood);
    hood.position.set(0, 1.44, -0.04);
    hood.rotation.x = -0.22;
    const gogL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8), mat.goggleGlass);
    gogL.rotation.x = Math.PI / 2; gogL.position.set(-0.1, 1.26, 0.25);
    const gogR = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8), mat.goggleGlass);
    gogR.rotation.x = Math.PI / 2; gogR.position.set(0.1, 1.26, 0.25);
    // Carried bomb with sparking orange fuse
    const bomb = new THREE.Mesh(geo.bomb, mat.bombBlack);
    bomb.position.set(0, 0.88, 0.48);
    bomb.castShadow = true;
    const fuse = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), mat.glowFuse);
    fuse.position.set(0, 1.24, 0.52);
    b.parts.fuse = fuse;

    b.group.add(hood, gogL, gogR, bomb, fuse);
    return b;
  }
});

EnemyRegistry.register('boss', {
  name: 'מפקד המצור',
  role: 'בוס כבד משוריין עם גרזן ומגן רונות',
  portrait: GameConfig.ASSETS.enemies.boss,
  hp: 540, speed: 2.35, dmg: 32, reward: 32, radius: 1.45, scale: 2.15,
  isBoss: true,
  buildModel(lib) {
    const { geo, mat } = lib;
    const b = buildArticulatedBiped(lib, {
      torsoMat: mat.enemyDark,
      legMat: mat.enemyDarkIron,
      armMat: mat.enemyDark,
      pauldronMat: mat.enemyDarkIron,
      eyeMat: mat.glowAmber
    });
    // Jagged golden crown
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.26, 6), mat.gold);
    crown.position.y = 1.54;
    // Spiked shoulder horns
    [-0.48, 0.48].forEach(sx => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 5), mat.enemyIron);
      sp.position.set(sx, 1.22, 0);
      sp.rotation.z = sx < 0 ? 0.35 : -0.35;
      b.group.add(sp);
    });
    // Massive glowing rune tower shield
    const shield = new THREE.Mesh(geo.shieldBody, mat.shieldOrange);
    shield.scale.set(1.18, 1.22, 1.35);
    shield.position.set(-0.34, 0.78, 0.46);
    const rune = new THREE.Mesh(geo.shieldCrest, mat.glowAmber);
    rune.position.set(-0.34, 0.82, 0.58);
    rune.scale.set(1.2, 1.5, 0.5);
    // Double-headed battle axe
    const axe = new THREE.Group();
    axe.position.set(0.06, -0.3, 0.14);
    axe.rotation.x = Math.PI * 0.32;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.4, 5), mat.wood);
    shaft.position.y = 0.5;
    const head1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.42), mat.glowFuse);
    head1.position.y = 1.05;
    axe.add(shaft, head1);
    b.parts.armR.add(axe);

    b.group.add(crown, shield, rune);
    b.group.scale.setScalar(2.15);
    return b;
  }
});

// Skinned + animated soldier (assets/models/enemy_soldier_rig.glb, clips Walk/Hit/Death).
// Returns { group, parts:{}, anim } — the engine drives anim.mixer. Falls back to the parts model below.
// strideAt1 = ground covered per second by the Walk clip at timeScale 1, for a model at scale 1 (keeps feet from sliding).
// height (optional): scale the model so its rest pose is this tall (game units, before ENEMY_VISUAL_SCALE).
function buildRiggedEnemy(name, scale, strideAt1, height) {
  const entry = ModelLibrary.load(name);
  if (!entry.scene || !THREE.SkeletonUtils || !(entry.animations || []).length) return null;
  if (height && !entry.restHeight) {
    const box = new THREE.Box3().setFromObject(entry.scene);
    entry.restHeight = Math.max(0.01, box.max.y - box.min.y);
  }
  if (height) scale = height / entry.restHeight;
  if (strideAt1 == null) strideAt1 = measureStride(entry);
  const model = ModelLibrary.shareSkeletons(THREE.SkeletonUtils.clone(entry.scene));
  model.scale.setScalar(scale);
  model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const group = new THREE.Group();
  group.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const clip = n => entry.animations.find(a => a.name === n);
  const walk = mixer.clipAction(clip('Walk'));
  walk.time = Math.random() * walk.getClip().duration; // out of step with the others
  walk.play();
  const once = a => { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; return a; };
  return { group, parts: {}, anim: { mixer, walk, hit: once(mixer.clipAction(clip('Hit'))), death: once(mixer.clipAction(clip('Death'))), hitT: 0,
    stride: strideAt1 * scale * (GameConfig.ENEMY_VISUAL_SCALE || 1) } };
}

// Ground speed of a model's in-place Walk clip at timeScale 1 and scale 1: how far a planted foot
// slides back during the cycle (≈ half the cycle on the ground). Measured once per model file.
function measureStride(entry) {
  if (entry.stride) return entry.stride;
  const walkClip = entry.animations.find(a => a.name === 'Walk');
  const m = THREE.SkeletonUtils.clone(entry.scene);
  const foot = m.getObjectByName('foot.l') || m.getObjectByName('foot.L') || m.getObjectByName('shin.L');
  if (!walkClip || !foot) return (entry.stride = 4);
  const mixer = new THREE.AnimationMixer(m); mixer.clipAction(walkClip).play();
  const p = new THREE.Vector3(); let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 30; i++) {
    mixer.setTime(walkClip.duration * i / 30); m.updateMatrixWorld(true);
    foot.getWorldPosition(p); lo = Math.min(lo, p.z); hi = Math.max(hi, p.z);
  }
  return (entry.stride = Math.max(0.3, 2 * (hi - lo) / walkClip.duration));
}

// KayKit characters (CC0, Kay Lousberg): one per enemy type, built by tools/kaykit/build.mjs.
const KAYKIT_ENEMIES = { soldier: 'enemy_soldier_kk', shield: 'enemy_shield_kk', runner: 'enemy_runner_kk', sapper: 'enemy_sapper_kk', boss: 'enemy_boss_kk' };

// Blender models (assets/models/enemy_<id>.glb) with named, animated parts.
// The code-built models above stay as the fallback while a file loads or if it fails.
['shield', 'soldier', 'runner', 'sapper', 'boss'].forEach(id => {
  const def = EnemyRegistry.get(id);
  const codeBuild = def.buildModel;
  def.buildModel = function (lib) {
    // Boss: the AI model made from Rafi's boss image (docs/AI_ASSETS.md); horns make it ~15% taller. KayKit barbarian is the fallback.
    if (id === 'boss') { const ai = buildRiggedEnemy('enemy_boss_ai', 1, null, 1.75 * (def.scale || 1) * 1.3); if (ai) return ai; }
    const kk = buildRiggedEnemy(KAYKIT_ENEMIES[id], 1, null, 1.75 * (def.scale || 1));
    if (kk) return kk;
    if (id === 'soldier') { const rigged = buildRiggedEnemy('enemy_soldier_rig', def.scale || 1, 3.94); if (rigged) return rigged; }
    const entry = ModelLibrary.load(`enemy_${id}`);
    if (!entry.scene) return codeBuild.call(this, lib);
    const model = entry.scene.clone(true);
    model.scale.setScalar(def.scale || 1);
    const parts = {};
    ['legL', 'legR', 'armL', 'armR', 'head', 'torso', 'fuse'].forEach(n => {
      const o = model.getObjectByName(n);
      if (o) parts[n] = o;
    });
    const group = new THREE.Group();
    group.add(model);
    return { group, parts };
  };
});
