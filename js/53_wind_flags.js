// Wind-driven pennants (Rafi, Dec 23: "שהכל יהיה יותר אמיתי"). The watchtower pennants used to swing on
// a fixed sine whatever the weather. Now each one is a weathervane in the same moving air as the
// weather particles (js/21_weather.js shares it as KingshotWeather.air):
//  - wind at the flag's height follows the log wind profile U(z) = U2 * ln(z/z0) / ln(2/z0), z0 = 0.1
//    (short grass), so a flag 12 units up feels ~1.6x the air the snow and leaves feel near the ground;
//  - yaw is a damped weathervane: theta'' = -w^2 sin(theta - theta_wind) - 2 zeta w theta', with
//    w = U / L (aerodynamic stiffness grows with U^2, so the vane's natural frequency grows with U);
//    it lags a turning gust and overshoots a little (zeta 0.35) instead of tracking a sine;
//  - droop: weight against drag, tan(beta) = (Uc / U)^2 below horizontal (limp in still air, flies
//    flat in a gale), smoothed with a 0.4 s lag;
//  - flutter at the shedding frequency f = St * U / h (Strouhal St 0.2, h = pennant height 0.62),
//    amplitude rising with U.
// Visual only. `?flagphys=0` = old swing.
(function () {
  if (typeof WorldMap === 'undefined') return;
  const off = new URLSearchParams(location.search).get('flagphys') === '0';
  if (off) return;
  const Z0 = 0.1, ZREF = 2, L = 1.25, ZETA = 0.35, UC = 1.6, ST = 0.2, H = 0.62;
  const orig = WorldMap.prototype.updateClouds;
  WorldMap.prototype.updateClouds = function (time) {
    orig.apply(this, arguments);
    const flags = this.watchFlags; if (!flags || !flags.length) return;
    const air = (window.KingshotWeather && window.KingshotWeather.air) || { u: 0.8, sway: 0.6, t: time };
    const now = time, last = this._flagT === undefined ? now : this._flagT;
    this._flagT = now;
    const dt = Math.min(0.05, Math.max(0, now - last));
    for (const f of flags) {
      const pv = f.pivot, tw = pv.parent; if (!tw) continue;
      if (!f.st) { pv.rotation.order = 'YZX'; f.st = { th: tw.rotation.y, w: 0, beta: 0.6, phi: f.ph }; }
      const s = f.st;
      // air at this flag: same steady wind + gust + eddies as the weather particles, phase by flag
      const ph = f.ph, t = air.t;
      const ux = air.u + Math.sin(t * 0.7 + ph) * air.sway, uz = Math.cos(t * 0.6 + ph * 1.3) * air.sway * 0.6;
      const z = Math.max(ZREF, pv.position.y * tw.scale.y);
      const prof = Math.log(z / Z0) / Math.log(ZREF / Z0);
      const U = Math.hypot(ux, uz) * prof;
      const thW = Math.atan2(-uz, ux); // world yaw that points the pennant (+x) downwind
      // weathervane, semi-implicit Euler in 2 substeps (w up to ~15 rad/s)
      const w0 = Math.max(0.6, U / L), h = dt / 2;
      for (let k = 0; k < 2; k++) {
        let d = s.th - thW; d = Math.atan2(Math.sin(d), Math.cos(d));
        s.w += (-w0 * w0 * Math.sin(d) - 2 * ZETA * w0 * s.w) * h;
        s.th += s.w * h;
      }
      // droop below horizontal and its lag
      const beta = Math.atan((UC * UC) / Math.max(1e-3, U * U));
      s.beta += (beta - s.beta) * (1 - Math.exp(-dt / 0.4));
      s.phi += 2 * Math.PI * ST * U / H * dt; // integrate the phase so a changing U doesn't chirp
      const flut = Math.min(1, U / 4) * 0.12 * Math.sin(s.phi);
      pv.rotation.y = s.th - tw.rotation.y;
      pv.rotation.z = -s.beta;
      pv.rotation.x = flut;
    }
  };
})();
