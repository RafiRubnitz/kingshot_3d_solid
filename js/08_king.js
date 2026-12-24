// =========================================================================
// 8. HERO KING MODEL & CONTROLLER
// =========================================================================
class KingActor {
  constructor(scene, lib) {
    this.lib = lib;
    this.mesh = new THREE.Group();
    this.x = 0;
    this.z = 2.0;
    this.y = WorldLayout.plateau.y;
    this.vx = 0;
    this.vz = 0;
    this.facing = 0;
    this.walkPhase = 0;
    this.shootCd = 0;
    this.recoil = 0;
    this.sprinting = false;
    this.build();
    scene.add(this.mesh);
  }

  build() {
    const { mat } = this.lib;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 1.1, 8), mat.allyBlue);
    body.position.y = 0.65; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), mat.enemySkin);
    head.position.y = 1.48; head.castShadow = true;
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.44, 7), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 }));
    beard.rotation.x = Math.PI; beard.position.set(0, 1.24, 0.24);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.32, 6), mat.gold);
    crown.position.y = 1.88;
    this.cape = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.05, 0.14), new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.6 }));
    this.cape.position.set(0, 0.74, -0.46);
    this.cape.rotation.x = 0.25;
    // Crossbow
    this.xbow = new THREE.Group();
    this.xbow.position.set(0.48, 0.85, 0.4);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.85), mat.wood);
    const prod = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.14), mat.gold);
    prod.position.z = 0.35;
    this.xbow.add(stock, prod);

    this.mesh.add(body, head, beard, crown, this.cape, this.xbow);
    this.mesh.scale.setScalar(1.18);

    // Swap in the Blender model (assets/models/king.glb) once it has loaded; keeps the code model if it fails.
    const swap = e => {
      if (!e.scene) return;
      const model = e.scene.clone(true);
      this.mesh.children.slice().forEach(c => this.mesh.remove(c));
      this.mesh.add(model);
      this.cape = model.getObjectByName('cape') || this.cape;
      this.xbow = model.getObjectByName('xbow') || this.xbow;
    };
    // Preferred: the KayKit knight (CC0) with Idle/Run/Shoot clips; the Blender king stays as fallback.
    const rigged = e => {
      if (!e.scene || !THREE.SkeletonUtils || !(e.animations || []).length) return false;
      const model = ModelLibrary.shareSkeletons(THREE.SkeletonUtils.clone(e.scene));
      const box = new THREE.Box3().setFromObject(e.scene);
      model.scale.setScalar(2.3 / Math.max(0.01, box.max.y - box.min.y) / this.mesh.scale.x);
      model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      this.mesh.children.slice().forEach(c => this.mesh.remove(c));
      this.mesh.add(model);
      this.dressAsKing(model);
      this.cape = new THREE.Object3D(); this.xbow = new THREE.Object3D();   // the engine still nudges these
      const mixer = new THREE.AnimationMixer(model);
      const clip = n => e.animations.find(a => a.name === n);
      // Shoot only moves the upper body, so it layers over Run without freezing the legs
      const upper = /^(chest|head|upperarm|lowerarm|wrist|hand|handslot)/;
      const shootSrc = clip('Shoot');
      const shootClip = shootSrc && new THREE.AnimationClip('ShootUpper', shootSrc.duration, shootSrc.tracks.filter(t => upper.test(t.name)));
      const idle = mixer.clipAction(clip('Idle')), run = mixer.clipAction(clip('Run'));
      idle.play(); run.play(); run.setEffectiveWeight(0);
      const shoot = shootClip ? mixer.clipAction(shootClip) : null;
      if (shoot) { shoot.setLoop(THREE.LoopOnce); shoot.clampWhenFinished = false; }
      this.anim = { mixer, idle, run, shoot, moveW: 0 };
      return true;
    };
    const kk = ModelLibrary.load('king_kk');
    const tryKK = () => rigged(kk);
    const fallback = () => { const entry = ModelLibrary.load('king'); if (entry.scene || entry.failed) swap(entry); else entry.waiters.push(swap); };
    if (kk.scene) tryKK(); else if (kk.failed) fallback();
    else kk.waiters.push(e => { if (!rigged(e)) fallback(); });
  }

  // Gold crown on the head bone and a royal purple cape, so he reads as the king from the game camera.
  dressAsKing(model) {
    model.updateMatrixWorld(true);
    const headBone = model.getObjectByName('head');
    const headMesh = model.getObjectByName('Knight_Head');
    model.traverse(o => {
      if (o.isMesh && /Cape/i.test(o.name)) {
        o.material = new THREE.MeshStandardMaterial({ color: '#6d28d9', roughness: 0.55, skinning: !!o.isSkinnedMesh });
      }
    });
    if (!headBone) return;
    let top = 0.9, radius = 0.32;
    const geo = headMesh && (headMesh.geometry || (headMesh.children[0] && headMesh.children[0].geometry));
    if (geo) {
      geo.computeBoundingBox(); const b = geo.boundingBox;
      top = b.max.y; radius = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.36;
    }
    const gold = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.6, roughness: 0.3, emissive: '#7c5800', emissiveIntensity: 0.35 });
    const ruby = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.25, emissive: '#5a0000', emissiveIntensity: 0.4 });
    const crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.04, radius * 0.45, 16, 1, true), gold);
    band.material.side = THREE.DoubleSide; crown.add(band);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.2, radius * 0.55, 4), gold);
      spike.position.set(Math.sin(a) * radius, radius * 0.45, Math.cos(a) * radius); crown.add(spike);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.1, 8, 6), i % 2 ? gold : ruby);
      gem.position.set(Math.sin(a) * radius * 1.02, radius * 0.75, Math.cos(a) * radius * 1.02); crown.add(gem);
    }
    // place on top of the head in model space, then hand it to the head bone so it follows every animation
    const headWorld = new THREE.Matrix4().copy(headBone.matrixWorld);
    const modelInv = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const pos = new THREE.Vector3(0, top - radius * 0.05, 0);
    crown.position.copy(pos);
    crown.updateMatrix();
    const local = new THREE.Matrix4().copy(headWorld).premultiply(modelInv).invert().multiply(crown.matrix);
    local.decompose(crown.position, crown.quaternion, crown.scale);
    crown.traverse(o => { if (o.isMesh) o.castShadow = true; });
    headBone.add(crown);
  }

  // Blend Idle↔Run by movement, speed up the run when sprinting, layer Shoot on the upper body.
  updateAnim(dt, moving, sprinting, shotNow) {
    const a = this.anim; if (!a) return false;
    a.moveW += ((moving ? 1 : 0) - a.moveW) * Math.min(1, dt * 10);
    a.run.setEffectiveWeight(a.moveW); a.idle.setEffectiveWeight(1 - a.moveW);
    a.run.timeScale = sprinting ? 1.45 : 1.05;
    if (shotNow && a.shoot) { a.shoot.reset().setEffectiveWeight(3).fadeIn(0.05).play(); a.shoot.fadeOut(0.35); }
    a.mixer.update(dt);
    return true;
  }

  reset() {
    this.x = -1.5 * SCALE;
    this.z = 0.8 * SCALE;
    this.vx = 0; this.vz = 0;
    this.shootCd = 0; this.recoil = 0;
  }
}
