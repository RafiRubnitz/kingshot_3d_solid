class SceneManager {
  constructor(host) {
    this.host = host;
    this.scene = new THREE.Scene();
    this.applyTheme(typeof WorldLayout !== 'undefined' ? WorldLayout.theme : null);

    this.camera = new THREE.PerspectiveCamera(46, host.clientWidth / host.clientHeight, 0.5, 420);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(this.renderer.domElement);

    // Lights
    const hemi = new THREE.HemisphereLight('#e0f2fe', '#3f6212', 0.82);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff8dc', 1.05);
    sun.position.set(55, 85, 48);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 230;
    const d = 80;
    sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
    sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);

    this.camModes = [
      { name: 'רגיל', offset: new THREE.Vector3(0, 34, 30) },
      { name: 'קרוב', offset: new THREE.Vector3(0, 20, 19) },
      { name: 'על־אסטרטגי', offset: new THREE.Vector3(0, 74, 48) }
    ];
    this.camMode = 0;
    this.zoom = 1.0;
    this.shake = 0;
    this.camLook = new THREE.Vector3();
    this.camPos = new THREE.Vector3(0, 42, 38);
    this.camera.position.copy(this.camPos);
  }

  applyTheme(theme) {
    const fogHex = (theme && theme.fogColor) || '#9cd0f0';
    const skyHex = (theme && theme.skyColor) || fogHex;
    this.scene.background = new THREE.Color(skyHex);
    this.scene.fog = new THREE.Fog(fogHex, 95, 220);
  }

  cycleCamera() {
    this.camMode = (this.camMode + 1) % this.camModes.length;
    return this.camModes[this.camMode].name;
  }

  addZoom(delta) {
    this.zoom = Math.max(0.65, Math.min(1.65, this.zoom + delta));
  }

  updateCamera(dt, targetX, targetY, targetZ, isTitle) {
    const base = this.camModes[this.camMode].offset;
    const desiredLook = isTitle
      ? new THREE.Vector3(4 * SCALE, 1.5, 2 * SCALE)
      : new THREE.Vector3(targetX, targetY + 0.5, targetZ);
    const desiredPos = desiredLook.clone().addScaledVector(base, this.zoom);
    if (isTitle) {
      desiredPos.x += Math.sin(performance.now() * 0.0003) * 14;
      desiredPos.z += 12;
    }
    const lerp = 1 - Math.exp(-7 * dt);
    this.camLook.lerp(desiredLook, lerp);
    this.camPos.lerp(desiredPos, lerp);

    let sx = 0, sy = 0;
    if (this.shake > 0) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 2.5);
    }
    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  resize() {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
}
