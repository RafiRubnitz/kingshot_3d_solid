// =========================================================================
// 55. COIN PHYSICS — gold drops fly like real coins. The engine moves each
// coin under a fake gravity of 18 with flat bounces, then a magnet pulls it
// in a straight line to the king. This file leaves that logic untouched
// (where a coin is, and when its gold counts, stay exactly as before) and
// only draws the coin on a physical path:
//  - fall: true gravity GameConfig.GRAVITY (fallback 115). Launch speed is
//    scaled by sqrt(g/18) so the peak height (vy^2 / 2g) and the landing
//    spot stay as before, on the real clock. On the ground it bounces off
//    the real terrain slope (restitution 0.35, Coulomb friction impulse
//    |dv_t| <= mu(1+e)|v_n|, mu 0.4) and then rolls to rest (rolling mu 0.12).
//  - toss: once the magnet takes it, the coin is drawn on the gravity
//    parabola from where it lies to the king's purse: the straight magnet
//    path plus a hump g*t*(T-t)/2, where T is the time the magnet needs
//    (distance shrinks as e^(-8t) until 2.2 units: T = ln(d0/2.2)/8), so it
//    lands in the purse at the very moment the gold counts. Any gap between
//    the drawn coin and the logic coin closes at the magnet's own rate.
// No randomness, visual only. ?coinphys=0 turns it off.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined') return;
  if (/[?&]coinphys=0/.test(location.search)) return;
  const P = GameEngine.prototype;
  const origUpdate = P.update;
  const OLD_G = 18, E = 0.35, MU = 0.4, MU_ROLL = 0.12, LIFT = 0.45;
  const grav = () => (typeof GameConfig !== 'undefined' && GameConfig.GRAVITY) || 115;

  function ground(eng, x, z) { return eng.worldMap.getHeightAt(x, z) + LIFT; }
  function normal(eng, x, z) {
    const h = 0.25, w = eng.worldMap;
    const nx = w.getHeightAt(x - h, z) - w.getHeightAt(x + h, z);
    const nz = w.getHeightAt(x, z - h) - w.getHeightAt(x, z + h);
    const ny = 2 * h, l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  }

  function fall(eng, d, dt, g) {
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      if (!d.rest) d.vy -= g * h;
      d.x += d.vx * h; d.y += d.vy * h; d.z += d.vz * h;
      const gy = ground(eng, d.x, d.z);
      if (d.y > gy + 1e-3) { d.rest = false; continue; }
      d.y = gy;
      const n = normal(eng, d.x, d.z);
      const vn = d.vx * n[0] + d.vy * n[1] + d.vz * n[2];
      let tx = d.vx - vn * n[0], ty = d.vy - vn * n[1], tz = d.vz - vn * n[2];
      const vt = Math.hypot(tx, ty, tz);
      if (vn < -1.5) {
        // bounce: normal speed reversed and cut, tangential cut by friction impulse
        const cut = vt > 0 ? Math.max(0, 1 - MU * (1 + E) * -vn / vt) : 0;
        tx *= cut; ty *= cut; tz *= cut;
        d.vx = tx - E * vn * n[0]; d.vy = ty - E * vn * n[1]; d.vz = tz - E * vn * n[2];
      } else {
        // resting contact: roll along the ground, rolling friction plus the slope's pull
        d.rest = true;
        const gs = [g * n[0] * n[1], -g * (1 - n[1] * n[1]), g * n[2] * n[1]]; // gravity along the slope
        tx += gs[0] * h; ty += gs[1] * h; tz += gs[2] * h;
        const sp = Math.hypot(tx, ty, tz), dec = MU_ROLL * g * n[1] * h;
        const k = sp > dec ? (sp - dec) / sp : 0;
        d.vx = tx * k; d.vy = ty * k; d.vz = tz * k;
      }
    }
  }

  P.update = function (dt) {
    origUpdate.call(this, dt);
    const coins = this.coinDrops; if (!coins || !coins.length || !this.king || !this.worldMap) return;
    const g = grav(), kx = this.king.x, kz = this.king.z;
    for (const c of coins) {
      let d = c.cphys;
      if (!d) {
        // first sight: start from the spawn point with the logic coin's launch, rescaled to true gravity
        const s = Math.sqrt(g / OLD_G), age = c.age || 0;
        const vy0 = c.vy + OLD_G * age;
        d = c.cphys = { x: c.x - c.vx * age, y: c.y - vy0 * age + OLD_G * age * age / 2, z: c.z - c.vz * age, vx: c.vx * s, vy: vy0 * s, vz: c.vz * s, rest: false, mag: false };
        if (age > 0) fall(this, d, age, g);
      }
      if (!d.mag && (Math.hypot(kx - c.x, kz - c.z) < 14 || c.age > 2.6)) {
        const d0 = Math.max(2.3, Math.hypot(kx - c.x, kz - c.z));
        d.mag = true; d.t = 0;
        d.T = Math.max(0.08, Math.min(Math.log(d0 / 2.2) / 8, 3.6 - (c.age || 0)));
        d.ox = d.x - c.x; d.oy = d.y - c.y; d.oz = d.z - c.z;
      }
      if (d.mag) {
        d.t += dt;
        const k = Math.exp(-8 * d.t), hump = Math.max(0, g * d.t * (d.T - d.t) / 2);
        c.mesh.position.set(c.x + d.ox * k, c.y + d.oy * k + hump, c.z + d.oz * k);
      } else {
        fall(this, d, dt, g);
        c.mesh.position.set(d.x, d.y, d.z);
      }
    }
  };
})();
