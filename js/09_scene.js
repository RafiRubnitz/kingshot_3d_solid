const CAM_CACHE = !/[?&]camcache=0/.test(typeof location !== "undefined" ? location.search : "");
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

    // Lights: warm low key sun (shadow box follows the camera for crisp shadows),
    // theme-tinted sky/ground bounce, and a cool rim fill from the other side.
    this.hemi = new THREE.HemisphereLight('#dbeafe', '#5b4a2e', 0.62);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight('#ffe7bf', 1.18);
    this.sunOffset = new THREE.Vector3(38, 62, 30);
    sun.position.copy(this.sunOffset);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 20; sun.shadow.camera.far = 170;
    const d = 46;
    sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
    sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    this.sun = sun;
    this.scene.add(sun, sun.target);
    this.fill = new THREE.DirectionalLight('#9fc3ff', 0.32);
    this.fill.position.set(-50, 30, -40);
    this.scene.add(this.fill);
    this.applyLightTheme(typeof WorldLayout !== 'undefined' ? WorldLayout.theme : null);

    this.initPost();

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

  // Golden-hour grade (art direction Dec 20): peach zenith, pale-gold horizon, warm haze.
  // goldenK per map: green maps take it fully, dark/snow maps only a touch.
  applyTheme(theme) {
    const g = typeof WorldMap !== 'undefined' && WorldMap.goldenK ? WorldMap.goldenK(theme) : 1;
    this.golden = g;
    const fogHex = (theme && theme.fogColor) || '#9cd0f0';
    const skyHex = (theme && theme.skyColor) || fogHex;
    const fog = new THREE.Color(fogHex).lerp(new THREE.Color('#e8c08a'), g * 0.9);
    const horizon = new THREE.Color(fogHex).lerp(new THREE.Color('#f8d395'), g * 0.9);
    const zenith = new THREE.Color(skyHex).lerp(new THREE.Color('#2f6fb8'), 0.35);
    zenith.offsetHSL(0, 0.08, -0.06);
    zenith.lerp(new THREE.Color('#d39a7e'), g * 0.95);
    this.scene.background = horizon.clone();
    // golden maps: haze starts nearer so far hills go pale gold
    this.scene.fog = new THREE.Fog(fog, 80 - g * 22, 250 - g * 50);
    // Gradient sky dome (horizon = fog color, so far hills melt into the sky)
    if (!this.sky) {
      this.sky = new THREE.Mesh(
        new THREE.SphereGeometry(390, 24, 12),
        new THREE.ShaderMaterial({
          uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
          vertexShader: 'varying float vY; void main(){ vY = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
          fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying float vY; void main(){ float t = smoothstep(-0.05, 0.55, vY); gl_FragColor = vec4(mix(bottom, top, t), 1.0); }',
          side: THREE.BackSide, depthWrite: false, fog: false
        })
      );
      this.sky.renderOrder = -1;
      this.scene.add(this.sky);
    }
    this.sky.material.uniforms.top.value.copy(zenith);
    this.sky.material.uniforms.bottom.value.copy(horizon);
    if (this.hemi) this.applyLightTheme(theme);
  }

  // Tint the bounce light from the map so each theme has its own mood
  applyLightTheme(theme) {
    const valley = new THREE.Color((theme && theme.valleyColor) || '#267f3b');
    const fog = new THREE.Color((theme && theme.fogColor) || '#9cd0f0');
    const g = this.golden || 0;
    this.hemi.color.set('#dbeafe').lerp(fog, 0.35).lerp(new THREE.Color('#ffdcae'), g * 0.7);
    this.hemi.groundColor.set('#5b4a2e').lerp(valley, 0.4 * (1 - g)).lerp(new THREE.Color('#674a3d'), g * 0.5);
    const hsl = {}; valley.getHSL(hsl);
    // dark maps: a bit more bounce so the field stays readable
    this.hemi.intensity = hsl.l < 0.25 ? 0.78 : 0.56;
    // low warm sun from behind-left of the camera: longer shadows, warm rim; shadows stay warm brown
    if (this.sun) {
      const hi = new THREE.Vector3(38, 62, 30), lo = new THREE.Vector3(-34, 40, 52);
      this.sunOffset.copy(hi).lerp(lo, g);
      this.sun.color.set('#ffe7bf').lerp(new THREE.Color('#ffcf94'), g);
      this.sun.intensity = 1.18 + g * 0.34;
      this.fill.color.set('#9fc3ff').lerp(new THREE.Color('#d8a27a'), g);
      this.fill.position.set(-50, 30, -40).lerp(new THREE.Vector3(46, 26, -44), g);
    }
  }

  // ---- Post-processing: soft bloom + color grade + vignette. Quality: ?q=low|high (saved),
  // otherwise automatic: drops bloom, then the whole pass, if a device can't hold ~45 fps. ----
  initPost() {
    const url = new URLSearchParams(location.search).get('q');
    if (url === 'low' || url === 'high') localStorage.setItem('ks_quality', url);
    this.quality = localStorage.getItem('ks_quality') || 'auto';
    this.fpsT = 0; this.fpsN = 0; this.fpsChecks = 0;
    this.composer = null;
    if (this.quality === 'low' || typeof THREE.EffectComposer === 'undefined') return;
    try {
      const w = this.host.clientWidth || window.innerWidth, h = this.host.clientHeight || window.innerHeight;
      const pr = this.renderer.getPixelRatio();
      const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat };
      const rt = this.renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget
        ? Object.assign(new THREE.WebGLMultisampleRenderTarget(w * pr, h * pr, opts), { samples: 4 })
        : new THREE.WebGLRenderTarget(w * pr, h * pr, opts);
      this.composer = new THREE.EffectComposer(this.renderer, rt);
      this.composer.addPass(new THREE.RenderPass(this.scene, this.camera));
      this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.16, 0.25, 0.97);
      this.composer.addPass(this.bloom);
      this.grade = new THREE.ShaderPass({
        uniforms: { tDiffuse: { value: null }, sat: { value: 0.88 }, contrast: { value: 1.12 }, vignette: { value: 0.32 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, contrast, vignette; varying vec2 vUv;
          void main(){
            vec3 c = texture2D(tDiffuse, vUv).rgb;
            float l = dot(c, vec3(0.299, 0.587, 0.114));
            c = mix(vec3(l), c, sat);                       // calm the neon
            c = (c - 0.5) * contrast + 0.5;                 // a bit more punch
            c *= vec3(1.03, 1.0, 0.95);                      // warm grade
            c = c / (1.0 + max(c - 0.92, 0.0) * 0.9);       // soft highlight shoulder
            vec2 d = vUv - 0.5;
            c *= 1.0 - vignette * smoothstep(0.35, 0.85, length(d * vec2(1.25, 1.0)));
            gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
          }`
      });
      this.composer.addPass(this.grade);
    } catch (err) {
      console.warn('post-processing off:', err);
      this.composer = null;
    }
  }

  render(dt) {
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
    if (this.quality !== 'auto' || !this.composer || navigator.webdriver) return;
    this.fpsT += dt; this.fpsN++;
    if (this.fpsT >= 4) {
      const fps = this.fpsN / this.fpsT;
      this.fpsT = 0; this.fpsN = 0;
      if (++this.fpsChecks < 2) return;            // skip the loading spike
      if (fps < 45 && this.bloom.enabled) this.bloom.enabled = false;
      else if (fps < 38) this.composer = null;
    }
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
    // scratch vectors reused every frame (same math); ?camcache=0 = old per-frame allocations
    let desiredLook, desiredPos;
    if (CAM_CACHE) {
      desiredLook = this._camLookS || (this._camLookS = new THREE.Vector3());
      desiredPos = this._camPosS || (this._camPosS = new THREE.Vector3());
      if (isTitle) desiredLook.set(4 * SCALE, 1.5, 2 * SCALE); else desiredLook.set(targetX, targetY + 0.5, targetZ);
      desiredPos.copy(desiredLook).addScaledVector(base, this.zoom);
    } else {
      desiredLook = isTitle
        ? new THREE.Vector3(4 * SCALE, 1.5, 2 * SCALE)
        : new THREE.Vector3(targetX, targetY + 0.5, targetZ);
      desiredPos = desiredLook.clone().addScaledVector(base, this.zoom);
    }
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
    // Shadow box follows what the camera looks at, snapped to whole texels so shadows don't shimmer
    const step = 92 / 2048;
    const lx = Math.round(this.camLook.x / step) * step, lz = Math.round(this.camLook.z / step) * step;
    this.sun.target.position.set(lx, 0, lz);
    this.sun.position.set(lx + this.sunOffset.x, this.sunOffset.y, lz + this.sunOffset.z);
    if (this.sky) this.sky.position.copy(this.camera.position);
  }

  resize() {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
  }
}
