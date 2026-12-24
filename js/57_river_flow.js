// =========================================================================
// 57. RIVER FLOW PHYSICS — things float down the river the way real flow carries them.
// Leaves and twigs on green/dry/dark maps, ice floes on snow maps, cooled crust on the volcano's lava.
// Water: turbulent open-channel flow, 1/7 power-law profile across the channel
//   u(n) = Umax · ((W − |n|)/W)^(1/7)  (fast and nearly flat in the middle, steep only at the banks),
//   mean = 7/8 Umax, matched to the ripple texture's scroll speed so streaks and floats agree.
// Lava: laminar viscous flow, Poiseuille parabola u(n) = Umax · (1 − (n/W)²), much slower.
// A floating body spins at half the local vorticity: ω = −½ du/dn (so floats near a bank turn,
// floats in the middle barely do). Turbulent mixing moves floats across the channel as a random
// walk with lateral diffusivity D (√(2·D·dt) per step; ~0 in lava), banks reflect them.
// Floats bob with the water surface and pass under the bridges. Visual only: no game numbers.
// `?flow=0` turns it off.
// =========================================================================
(function () {
  if (typeof WorldMap === 'undefined') return;
  if (/[?&](flow|river)=0\b/.test(location.search)) return;
  const P = WorldMap.prototype;
  const HW = 3.1;                  // river half width (same as 40_river.js)
  const W = HW - 0.25;             // floats stay inside the water line
  const TEX_SPEED = 0.09 * 14;     // ripple texture: 0.09 uv/s, 1 uv = 14 world units → 1.26 u/s

  function gauss() { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * Math.random()); }

  function setup(w) {
    const R = w.river;
    const lava = /volcano/.test(WorldLayout.activeMapId || '');
    const kind = WorldMap.themeKind(WorldLayout.theme);
    // arc-length table along the river's centre line
    const pts = R.pts, S = [0];
    for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    const L = S[S.length - 1];
    const F = {
      lava, L, S, pts,
      umax: lava ? 0.45 : TEX_SPEED * 8 / 7,     // water: mean of the 1/7 profile = 7/8 Umax = texture speed
      D: lava ? 0.002 : 0.12,                    // lateral mixing (u²/s)
      list: [], last: -1, mesh: null
    };
    let geo, color, N;
    if (lava) { geo = new THREE.DodecahedronGeometry(0.45, 0); geo.scale(1, 0.32, 0.8); color = '#2a1a14'; N = 22; }
    else if (kind === 'snow') { geo = new THREE.CylinderGeometry(0.8, 0.9, 0.16, 6); color = '#e8f3f8'; N = 16; }
    else { geo = new THREE.BoxGeometry(0.55, 0.05, 0.26); color = '#ffffff'; N = 46; }
    const mat = new THREE.MeshStandardMaterial({ color, roughness: lava ? 0.95 : 0.7, flatShading: true });
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    mesh.raycast = () => {};
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    const leafCols = kind === 'dry' ? ['#a07a3a', '#c49a4a', '#7a5a2a'] : kind === 'dark' ? ['#4a3a2a', '#3a4a2a', '#5a4630'] : ['#8a9a3a', '#b5882e', '#6d5a2c', '#5f7a35'];
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const p = { s: Math.random() * L, n: (Math.random() * 2 - 1) * W * 0.85, th: Math.random() * 6.28, sc: 0.7 + Math.random() * 0.6, ph: Math.random() * 6.28 };
      F.list.push(p);
      if (!lava && kind !== 'snow') { c.set(leafCols[i % leafCols.length]); mesh.setColorAt(i, c); }
      else { c.set(color).multiplyScalar(0.85 + Math.random() * 0.25); mesh.setColorAt(i, c); }
    }
    w.group.add(mesh);
    F.mesh = mesh;
    F.d = new THREE.Object3D();
    R.flow = F;
  }

  // flow speed and shear du/dn at signed distance n from the centre line
  function speed(F, n) {
    const a = Math.min(1, Math.abs(n) / W);
    if (F.lava) return [F.umax * (1 - a * a), -2 * F.umax * n / (W * W)];
    const r = Math.max(0.02, 1 - a);
    return [F.umax * Math.pow(r, 1 / 7), -Math.sign(n) * F.umax / (7 * W) * Math.pow(r, -6 / 7)];
  }

  function locate(F, s) {
    const S = F.S, pts = F.pts;
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi], seg = (S[hi] - S[lo]) || 1, t = (s - S[lo]) / seg;
    const tx = (b.x - a.x) / seg, tz = (b.z - a.z) / seg;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx, tz };
  }

  function step(w, time) {
    const R = w.river, F = R.flow;
    let dt = F.last < 0 ? 0 : time - F.last;
    F.last = time;
    if (dt <= 0) return;
    dt = Math.min(dt, 0.1);
    const yw = R.water.position.y;
    const d = F.d, mesh = F.mesh;
    for (let i = 0; i < F.list.length; i++) {
      const p = F.list[i];
      const [u, dudn] = speed(F, p.n);
      p.s += u * dt;
      p.th += -0.5 * dudn * dt;                                  // spin = half the vorticity
      p.n += Math.sqrt(2 * F.D * dt) * gauss();                  // turbulent lateral mixing
      if (p.n > W) p.n = 2 * W - p.n; else if (p.n < -W) p.n = -2 * W - p.n;   // banks reflect
      if (p.s > F.L) { p.s -= F.L; p.n = (Math.random() * 2 - 1) * W * 0.85; }
      const q = locate(F, p.s);
      const x = q.x - q.tz * p.n, z = q.z + q.tx * p.n;
      const bob = F.lava ? 0 : Math.sin(time * 1.7 + p.ph) * 0.03;
      d.position.set(x, yw + (F.lava ? 0.02 : 0.04) + bob, z);
      d.rotation.set(F.lava ? 0 : Math.sin(time * 1.3 + p.ph) * 0.08, Math.atan2(-q.tz, q.tx) + p.th, F.lava ? 0 : Math.cos(time * 1.1 + p.ph) * 0.08);
      d.scale.setScalar(p.sc);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  const origClouds = P.updateClouds;
  P.updateClouds = function (time) {
    if (origClouds) origClouds.call(this, time);
    const R = this.river;
    if (!R || !R.water) return;
    try {
      if (!R.flow || R.flow.mesh.parent !== this.group) setup(this);
      step(this, time);
    } catch (e) { if (!this._flowErr) { this._flowErr = 1; console.warn('river flow', e); } }
  };
  // exposed for headless checks
  WorldMap.riverFlowSpeed = (lava, n) => speed({ lava, umax: lava ? 0.45 : TEX_SPEED * 8 / 7 }, n);
})();
