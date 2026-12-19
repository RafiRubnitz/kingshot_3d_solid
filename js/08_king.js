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
    const entry = ModelLibrary.load('king');
    if (entry.scene || entry.failed) swap(entry); else entry.waiters.push(swap);
  }

  reset() {
    this.x = -1.5 * SCALE;
    this.z = 0.8 * SCALE;
    this.vx = 0; this.vz = 0;
    this.shootCd = 0; this.recoil = 0;
  }
}
