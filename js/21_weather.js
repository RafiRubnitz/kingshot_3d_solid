// Weather per map (Roadmap "Later: weather per map"): a light particle layer around what the camera looks at.
// Snow on frost, blowing sand on desert, rising embers on lava, pollen on green maps, sparkles in the crystal
// canyon, drizzle in the harbor, tumbling leaves in the autumn highlands, ash on the shadow citadel.
// Visual only: patches GameEngine.update after load, never touches game numbers. ?q=low halves the counts.
// Real aerodynamics (Dec 23): every particle carries a velocity and is dragged toward the local air velocity with
// relaxation time tau = vt / g (drag balances gravity at the terminal speed vt), integrated exactly:
// v <- v_inf + (v - v_inf) e^(-dt/tau), v_inf = u_air + a tau. Snow (tau ~0.02 s) follows every gust at once,
// rain (vt 35 u/s = 9 m/s, tau 0.3 s) lags a gust and leans into it, and rain streaks are drawn along the true
// velocity times a 1/18 s exposure. Embers ride a hot plume whose updraft decays as the air cools (Newton cooling,
// theta = e^(-t/6s)); they rise, slow, then sink once the updraft drops below their own fall speed, and their
// colour cools from yellow-white through red to nothing. ?wphys=0 = old fixed-speed drift.
(function () {
  if (typeof GameEngine === 'undefined' || typeof THREE === 'undefined') return;

  const W = 84, H = 30;
  const PHYS = new URLSearchParams(location.search).get('wphys') !== '0';
  const P_LIFE = 3.2; // embers live ~3 cooling times, then a new one starts low // box around the camera target, wraps so the view is always filled
  const KINDS = {
    snow:    { n: 900, color: '#ffffff', size: 0.9, fall: 2.2, sway: 0.9, wind: 0.6, op: 0.95, rim: true, gust: 2.6 },
    sand:    { n: 650, color: '#e8c98f', size: 0.32, fall: 0.6, sway: 0.4, wind: 9.0, op: 0.55, low: true },
    embers:  { n: 260, color: PHYS ? '#ffffff' : '#ff8a2a', size: 0.5, fall: -2.4, sway: 1.2, wind: 0.4, op: 1.0, add: true, flicker: true, plume: { w0: 5.2, vt: 1.2, cool: 6 } },
    pollen:  { n: 220, color: '#fff3b8', size: 0.34, fall: 0.25, sway: 1.1, wind: 0.8, op: 0.75, add: true, low: true },
    sparkle: { n: 240, color: '#9ff4ff', size: 0.42, fall: -0.3, sway: 0.6, wind: 0.2, op: 1.0, add: true, flicker: true },
    ash:     { n: 420, color: '#7d7488', size: 0.42, fall: 1.1, sway: 1.0, wind: 1.0, op: 0.7 },
    rain:    { n: 1000, color: '#c9d6e3', fall: 33, wind: 3.5, op: 0.5, lines: true, gust: 6 },
    leaves:  { n: 220, low: true, colors: ['#c8541f', '#e08a2a', '#a3361c', '#d9a13a'], fall: 1.6, sway: 1.6, wind: 1.8, leaf: true }
  };
  const BY_MAP = {
    classic_kingdom: 'pollen', map_01_frost_peaks: 'snow', map_02_desert_dunes: 'sand', map_03_volcano_ridge: 'embers',
    map_04_emerald_valley: 'pollen', map_05_crystal_canyon: 'sparkle', map_06_iron_harbor: 'rain',
    map_07_autumn_highlands: 'leaves', map_08_twin_bridges: 'pollen', map_09_shadow_citadel: 'ash'
  };

  let dotTex = null;
  function dot() {
    if (dotTex) return dotTex;
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return (dotTex = new THREE.CanvasTexture(c));
  }
  // Snowflake with a soft cool-grey rim: a plain white dot vanishes over white snow ground,
  // the rim keeps every flake readable on snow and still looks white against dark rock and sky.
  let flakeTex = null;
  function flake() {
    if (flakeTex) return flakeTex;
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 15);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.28, 'rgba(246,249,255,1)');
    gr.addColorStop(0.55, 'rgba(160,178,206,0.55)'); gr.addColorStop(1, 'rgba(160,178,206,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return (flakeTex = new THREE.CanvasTexture(c));
  }

  const AIR_REUSE = new URLSearchParams(location.search).get('airobj') !== '0';
  class Weather {
    constructor(sceneMgr, kind) {
      this.sm = sceneMgr; this.k = KINDS[kind]; this.kind = kind; this.t = 0;
      const low = sceneMgr.quality === 'low';
      const n = this.n = Math.round(this.k.n * (low ? 0.5 : 1));
      this.p = new Float32Array(n * 3); this.ph = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        this.p[i * 3] = Math.random() * W; this.p[i * 3 + 1] = Math.random() * H; this.p[i * 3 + 2] = Math.random() * W;
        this.ph[i] = Math.random() * 6.28;
      }
      const k = this.k;
      this.v = new Float32Array(n * 3); this.vt = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        this.vt[i] = k.fall * (0.75 + 0.5 * ((i * 7919) % 100) / 100); // per-particle terminal speed (size spread)
        this.v[i * 3] = k.wind; this.v[i * 3 + 1] = -this.vt[i];
      }
      if (k.plume) { this.age = new Float32Array(n); for (let i = 0; i < n; i++) this.age[i] = Math.random() * k.plume.cool * 2.5; }
      if (k.leaf) {
        const geo = new THREE.PlaneGeometry(0.42, 0.26);
        const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: true });
        this.obj = new THREE.InstancedMesh(geo, mat, n);
        const col = new THREE.Color();
        for (let i = 0; i < n; i++) { col.set(k.colors[i % k.colors.length]).convertSRGBToLinear(); this.obj.setColorAt(i, col); }
        this.obj.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.m = new THREE.Object3D();
      } else if (k.lines) {
        this.geo = new THREE.BufferGeometry();
        this.lp = new Float32Array(n * 6);
        this.geo.setAttribute('position', new THREE.BufferAttribute(this.lp, 3));
        this.obj = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ color: k.color, transparent: true, opacity: k.op, depthWrite: false }));
      } else {
        this.geo = new THREE.BufferGeometry();
        this.wp = new Float32Array(n * 3);
        this.geo.setAttribute('position', new THREE.BufferAttribute(this.wp, 3));
        if (k.plume && PHYS) { this.cp = new Float32Array(n * 3); this.geo.setAttribute('color', new THREE.BufferAttribute(this.cp, 3)); }
        this.mat = new THREE.PointsMaterial({ color: k.color, size: k.size, map: k.rim ? flake() : dot(), transparent: true, opacity: k.op, depthWrite: false, vertexColors: !!(k.plume && PHYS),
          blending: k.add ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true, fog: !k.add });
        this.obj = new THREE.Points(this.geo, this.mat);
      }
      this.obj.frustumCulled = false; this.obj.renderOrder = 5; this.obj.name = 'weather_' + kind;
      sceneMgr.scene.add(this.obj);
    }
    dispose() {
      this.sm.scene.remove(this.obj);
      if (this.obj.geometry) this.obj.geometry.dispose();
      if (this.obj.material) this.obj.material.dispose();
    }
    update(dt) {
      const k = this.k, p = this.p, n = this.n, look = this.sm.camLook || { x: 0, y: 0, z: 0 };
      this.t += dt; const t = this.t;
      // gusts: snow comes in waves of slanted wind, so it reads as weather and not floating dust
      const gust = k.gust ? k.gust * Math.max(0, Math.sin(t * 0.33) * Math.sin(t * 0.33 + 0.7)) : 0;
      // share the moving air with the flags (js/53_wind_flags.js): steady wind + gust, eddy size, clock
      if (window.KingshotWeather) {
        // one reused object instead of a new one per frame (readers take fields fresh each frame); ?airobj=0 = old
        const A = AIR_REUSE ? (this._air || (this._air = { u: 0, sway: 0, t: 0 })) : {};
        A.u = k.wind + gust; A.sway = k.sway || 0; A.t = t; window.KingshotWeather.air = A;
      }
      const ox = look.x - W / 2, oz = look.z - W / 2, oy = (k.low ? -2 : -1) + (look.y || 0);
      const h = k.low ? H * 0.45 : H * 0.8;
      const G = (typeof GameConfig !== 'undefined' && GameConfig.GRAVITY) || 115, v = this.v;
      for (let i = 0; i < n; i++) {
        const j = i * 3, ph = this.ph[i];
        // local air velocity: steady wind + gust + slow turbulent eddies
        let ux = k.wind + gust + Math.sin(t * 0.7 + ph) * (k.sway || 0), uy = 0;
        const uz = Math.cos(t * 0.6 + ph * 1.3) * (k.sway || 0) * 0.6;
        if (!PHYS) {
          p[j] += ux * dt; p[j + 1] -= this.vt[i] * dt; p[j + 2] += uz * dt;
        } else {
          let vt = this.vt[i], tau, ay;
          if (k.plume) {
            // ember in a cooling plume: updraft w0*theta, ember's own still-air fall speed vt
            const P = k.plume; this.age[i] += dt;
            const th = Math.exp(-this.age[i] / P.cool);
            uy = P.w0 * th * (0.8 + 0.4 * ((i * 104729) % 100) / 100);
            vt = P.vt; tau = vt / G; ay = -G;
            if (this.cp) { // blackbody-ish cooling: yellow-white -> orange -> dull red -> dark
              const c = this.cp, r = Math.min(1, th * 2.2), gg = Math.max(0, Math.min(1, th * 1.6 - 0.25)), b = Math.max(0, th * 1.4 - 0.75);
              c[j] = r; c[j + 1] = gg * 0.85; c[j + 2] = b * 0.6;
            }
          } else if (vt > 0) { tau = Math.max(0.004, vt / G); ay = -G; }      // heavy: drag balances gravity at vt
          else { tau = 0.5; ay = -vt / tau; }                                    // magic sparkle: rises at |vt|
          const e = Math.exp(-dt / tau);
          // exact relaxation toward v_inf = u + a*tau (stable for any dt)
          const ix = ux, iy = uy + ay * tau, iz = uz;
          v[j] = ix + (v[j] - ix) * e; v[j + 1] = iy + (v[j + 1] - iy) * e; v[j + 2] = iz + (v[j + 2] - iz) * e;
          p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
          if (k.plume && (p[j + 1] < 0 || this.age[i] > P_LIFE * k.plume.cool)) { // re-seed a fresh hot ember low down
            p[j + 1] = Math.random() * 1.5; this.age[i] = Math.random() * 0.5; v[j + 1] = 0;
          }
        }
        if (p[j + 1] < 0) p[j + 1] += h; else if (p[j + 1] > h) p[j + 1] -= h;
        // wrap x/z relative to the moving camera target
        const wx = ((p[j] + W * 1000 - ox) % W), wz = ((p[j + 2] + W * 1000 - oz) % W);
        const x = ox + wx, y = oy + p[j + 1], z = oz + wz;
        if (k.leaf) {
          this.m.position.set(x, y, z);
          this.m.rotation.set(t * 2.1 + ph, t * 1.3 + ph * 2, t * 1.7 + ph);
          this.m.updateMatrix(); this.obj.setMatrixAt(i, this.m.matrix);
        } else if (k.lines) {
          const lp = this.lp, q = i * 6, len = 1.5;
          lp[q] = x; lp[q + 1] = y; lp[q + 2] = z;
          if (PHYS) { const ex = 1 / 18; lp[q + 3] = x - this.v[j] * ex; lp[q + 4] = y - this.v[j + 1] * ex; lp[q + 5] = z - this.v[j + 2] * ex; }
          else { lp[q + 3] = x - k.wind / k.fall * len; lp[q + 4] = y + len; lp[q + 5] = z; }
        } else {
          this.wp[j] = x; this.wp[j + 1] = y; this.wp[j + 2] = z;
        }
      }
      if (this.cp) this.obj.geometry.attributes.color.needsUpdate = true;
      if (k.leaf) this.obj.instanceMatrix.needsUpdate = true;
      else this.obj.geometry.attributes.position.needsUpdate = true;
      if (k.flicker && this.mat) this.mat.opacity = k.op * (0.75 + 0.25 * Math.sin(t * 9));
    }
  }

  const params = new URLSearchParams(location.search);
  const off = params.get('weather') === '0';
  const orig = GameEngine.prototype.update;
  GameEngine.prototype.update = function (dt) {
    orig.call(this, dt);
    if (off || !this.sceneMgr) return;
    const mapId = (typeof WorldLayout !== 'undefined' && WorldLayout.activeMapId) || 'classic_kingdom';
    const kind = params.get('weather') || BY_MAP[mapId] || 'pollen';
    if (!this._weather || this._weather.kind !== kind || this._weatherMap !== mapId) {
      if (this._weather) this._weather.dispose();
      this._weather = KINDS[kind] ? new Weather(this.sceneMgr, kind) : null;
      this._weatherMap = mapId;
    }
    if (this._weather) this._weather.update(dt);
  };
  window.KingshotWeather = { KINDS, BY_MAP };
})();
