// =========================================================================
// 38. FREEZE + FROST LOOK (Milestone 1 art / Milestone 6 clearer abilities).
// The king's freeze now looks like a freeze: every frozen enemy is caught in a
// jagged block of blue ice (pops in with a frost ring on the ground) and when
// the freeze ends the block cracks and shatters into shards that bounce and
// fade. Enemies slowed by a frost tower shed small ice sparkles so you can see
// who is slowed. Visual only: reads freezeTimer / slowTimer, changes nothing.
// `?freezefx=0` turns it off. Patches GameEngine after load.
// =========================================================================
const FREEZE_FX = { maxShards: 220, shardsPerBlock: 14, sparkleEvery: 0.16, shardLife: 0.85 };
// Real physics for the ice (Dec 23): shatter shards are ballistic under the
// one world gravity, launched with v = sqrt(2 g h) / sin(elev) so each one
// tops out at a chosen height; on landing ice on ground bounces little
// (restitution 0.2), the contact takes a Coulomb friction impulse
// (dv <= mu (1+e) |vy|), then the shard skates with kinetic friction
// a = mu g (mu 0.12: ice slides far) and tumbles at spin = speed / radius.
// Frost sparkles are diamond dust: drag relaxes them to their terminal fall
// speed with tau = vt / g (exact exponential, any frame rate), so they sink
// slowly instead of floating up. `?icephys=0` = the old fake bounce.
const SHARD_CNT = !/[?&]shardcnt=0/.test(location.search);   // perf: rebuild shard list only when one died
// perf: a finished shard keeps its mesh + material clone in a pool (one per material kind)
// and the next shard reuses it, reset to what a fresh clone has. ?shardpool=0 = old.
const SHARD_POOL = !/[?&]shardpool=0/.test(location.search);
const ICE_PHYS = { on: !/[?&]icephys=0/.test(location.search), e: 0.2, mu: 0.12, dustVt: 1.0, life: 1.3 };
function iceGravity() { return (typeof GameConfig !== 'undefined' && GameConfig.GRAVITY) || 115; }

(function () {
  if (typeof GameEngine === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]freezefx=0/.test(location.search)) return;
  const P = GameEngine.prototype;
  const baseUpdate = P.update;

  let G = null;   // shared geometry + materials, made on first use
  const PoolGlint = [], PoolIce = [];
  function releaseShard(eng, m) {
    eng.sceneMgr.scene.remove(m);
    if (SHARD_POOL) (m.userData.glint ? PoolGlint : PoolIce).push(m);
    else m.material.dispose();
  }
  function shared() {
    if (G) return G;
    const shell = new THREE.IcosahedronGeometry(1, 0);
    const spike = new THREE.OctahedronGeometry(1, 0);
    const shard = new THREE.TetrahedronGeometry(1, 0);
    const disc = new THREE.CircleGeometry(1, 28); disc.rotateX(-Math.PI / 2);
    const ice = new THREE.MeshStandardMaterial({
      color: '#7cc8ff', emissive: '#1f7fe0', emissiveIntensity: 0.6, roughness: 0.06, metalness: 0.1,
      transparent: true, opacity: 0.66, depthWrite: false, flatShading: true
    });
    const iceEdge = new THREE.MeshBasicMaterial({ color: '#d8f6ff', transparent: true, opacity: 0.7, wireframe: true, depthWrite: false });
    const frost = new THREE.MeshBasicMaterial({ color: '#8fd6ff', transparent: true, opacity: 0.55, depthWrite: false });
    const glint = new THREE.MeshBasicMaterial({ color: '#e8f8ff', transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    G = { shell, spike, shard, disc, ice, iceEdge, frost, glint };
    return G;
  }

  function heightOf(e) {
    return 1.75 * (e.def.scale || 1) * (GameConfig.ENEMY_VISUAL_SCALE || 1);
  }

  function makeBlock(eng, e) {
    const g = shared();
    const h = heightOf(e), w = Math.max(0.55, (e.def.radius || 0.6) * 1.25) * (e.def.isBoss ? 1.1 : 1);
    const grp = new THREE.Group();
    const body = new THREE.Mesh(g.shell, g.ice);
    body.scale.set(w, h * 0.6, w); body.position.y = h * 0.52;
    body.rotation.y = Math.random() * Math.PI;
    grp.add(body);
    const edge = new THREE.Mesh(g.shell, g.iceEdge);
    edge.scale.copy(body.scale).multiplyScalar(1.01); edge.position.copy(body.position); edge.rotation.copy(body.rotation);
    grp.add(edge);
    // jagged crystals sticking out of the block
    const n = e.def.isBoss ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(g.spike, g.ice);
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const len = h * (0.22 + Math.random() * 0.2);
      s.scale.set(w * 0.22, len, w * 0.22);
      s.position.set(Math.cos(a) * w * 0.7, h * (0.2 + Math.random() * 0.75), Math.sin(a) * w * 0.7);
      s.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
      grp.add(s);
    }
    const d = new THREE.Mesh(g.disc, g.frost.clone());
    d.scale.setScalar(w * 1.9); d.position.y = 0.06;
    grp.add(d);
    grp.position.set(e.x, e.y, e.z);
    grp.scale.setScalar(0.55);
    grp.traverse(o => { o.raycast = () => {}; });
    eng.sceneMgr.scene.add(grp);
    if (eng.fx) eng.fx.ring(e.x, e.y, e.z, w * 2.6, '#bae6fd', 0.4);
    return { grp, disc: d, t: 0, h, w };
  }

  function emitShards(eng, x, y, z, count, size, speed, life, floor) {
    const g = shared();
    const S = eng.freezeFx;
    for (let i = 0; i < count; i++) {
      if (S.shards.length >= FREEZE_FX.maxShards) break;
      const glint = i % 3 === 0;
      const pool = glint ? PoolGlint : PoolIce;
      let m;
      if (SHARD_POOL && pool.length) {
        m = pool.pop();
        m.material.opacity = (glint ? g.glint : g.ice).opacity;
      } else {
        m = new THREE.Mesh(g.shard, glint ? g.glint.clone() : g.ice.clone());
        m.userData.glint = glint;
      }
      const sc = size * (0.5 + Math.random() * 0.8);
      m.scale.set(sc, sc * 1.6, sc);
      m.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      m.raycast = () => {};
      eng.sceneMgr.scene.add(m);
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8);
      S.shards.push({
        m, vx: Math.cos(a) * v, vy: speed * (0.6 + Math.random() * 0.9), vz: Math.sin(a) * v,
        sx: (Math.random() - 0.5) * 14, sz: (Math.random() - 0.5) * 14, life, max: life, floor, grav: 16, op: m.material.opacity, r: sc
      });
    }
  }

  // ballistic launch for shatter shards: peak height above the launch point
  function launchIce(s, peak) {
    const g = iceGravity();
    const elev = (35 + Math.random() * 40) * Math.PI / 180;
    const vy = Math.sqrt(2 * g * peak), vh = vy / Math.tan(elev);
    const a = Math.random() * Math.PI * 2;
    s.vx = Math.cos(a) * vh; s.vz = Math.sin(a) * vh; s.vy = vy;
    s.phys = 'ice'; s.life = s.max = ICE_PHYS.life;
  }

  function shatter(eng, e, b) {
    const p = b.grp.position;
    const S = eng.freezeFx, n0 = S.shards.length;
    emitShards(eng, p.x, p.y + b.h * 0.5, p.z, FREEZE_FX.shardsPerBlock + (e.def.isBoss ? 10 : 0), b.w * 0.22, 6.5, FREEZE_FX.shardLife, p.y + 0.05);
    if (ICE_PHYS.on) for (let i = n0; i < S.shards.length; i++) launchIce(S.shards[i], b.h * (0.15 + Math.random() * 0.35));
    if (eng.fx) { eng.fx.ball(p.x, p.y + b.h * 0.5, p.z, b.w * 1.3, '#e0f6ff', 0.22); eng.fx.ring(p.x, p.y, p.z, b.w * 2.2, '#e0f6ff', 0.3); }
    remove(eng, b);
  }

  function remove(eng, b) {
    eng.sceneMgr.scene.remove(b.grp);
    b.disc.material.dispose();
  }

  function clearAll(eng) {
    const S = eng.freezeFx; if (!S) return;
    S.blocks.forEach(b => remove(eng, b)); S.blocks.clear();
    S.shards.forEach(s => releaseShard(eng, s.m)); S.shards = [];
  }

  P.update = function (dt) {
    const r = baseUpdate.apply(this, arguments);
    try {
      const S = this.freezeFx || (this.freezeFx = { blocks: new Map(), shards: [], sparkT: 0 });
      if (!this.enemies || !this.sceneMgr) return r;
      const live = new Set();
      for (const e of this.enemies) {
        if (e.dead) continue;
        live.add(e);
        if (e.freezeTimer > 0) {
          let b = S.blocks.get(e);
          if (!b) { b = makeBlock(this, e); S.blocks.set(e, b); }
          b.t += dt;
          const k = Math.min(1, b.t / 0.09);
          b.grp.scale.setScalar(0.55 + 0.45 * (1 - Math.pow(1 - k, 3)) + (k < 1 ? 0 : 0.04 * Math.max(0, 1 - (b.t - 0.09) * 8)));
          b.grp.position.set(e.x, e.y, e.z);
          // last 0.25 s: the block shivers before it breaks
          if (e.freezeTimer < 0.25) b.grp.rotation.y = Math.sin(b.t * 70) * 0.04;
          b.disc.material.opacity = 0.55 * Math.min(1, b.t * 6);
        } else if (S.blocks.has(e)) {
          shatter(this, e, S.blocks.get(e)); S.blocks.delete(e);
        }
      }
      // enemy died or left while frozen: break the ice too
      for (const [e, b] of S.blocks) if (!live.has(e)) { shatter(this, e, b); S.blocks.delete(e); }

      // frost-slowed enemies shed sparkles
      if (this.state === 'playing') {
        S.sparkT -= dt;
        if (S.sparkT <= 0) {
          S.sparkT = FREEZE_FX.sparkleEvery;
          const low = this.sceneMgr.quality === 'low';
          for (const e of this.enemies) {
            if (e.dead || !(e.slowTimer > 0) || e.freezeTimer > 0) continue;
            if (low && Math.random() < 0.5) continue;
            const h = heightOf(e);
            emitShards(this, e.x, e.y + h * (0.3 + Math.random() * 0.6), e.z, 1, 0.07, 1.2, 0.5, -1e9);
            const s = S.shards[S.shards.length - 1];
            if (s) { if (ICE_PHYS.on) s.phys = 'dust'; else { s.grav = -0.6; s.vy = 0.8 + Math.random() * 0.6; } }
          }
        }
      }

      // shards: fly, spin, bounce once, fade
      if (S.shards.length) {
        const g = iceGravity();
        let died = false;
        for (const s of S.shards) {
          s.life -= dt;
          if (s.phys) stepIce(s, dt, g);
          else {
          s.vy -= s.grav * dt;
          s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
          if (s.m.position.y < s.floor) { s.m.position.y = s.floor; s.vy = Math.abs(s.vy) * 0.3; s.vx *= 0.5; s.vz *= 0.5; s.sx *= 0.5; s.sz *= 0.5; }
          s.m.rotation.x += s.sx * dt; s.m.rotation.z += s.sz * dt;
          }
          s.m.material.opacity = s.op * Math.min(1, s.life / (s.max * 0.5));
          if (s.life <= 0) { releaseShard(this, s.m); s.dead = true; died = true; }
        }
        if (died || !SHARD_CNT) S.shards = S.shards.filter(s => !s.dead);
      }
    } catch (err) { console.warn('freeze fx', err); }
    return r;
  };

  function stepIce(s, dt, g) {
    const p = s.m.position;
    if (s.phys === 'dust') {
      // drag toward still air with terminal fall speed vt: tau = vt / g
      const k = Math.exp(-dt * g / ICE_PHYS.dustVt);
      s.vx *= k; s.vz *= k; s.vy = -ICE_PHYS.dustVt + (s.vy + ICE_PHYS.dustVt) * k;
      p.x += s.vx * dt; p.y += s.vy * dt; p.z += s.vz * dt;
      s.m.rotation.y += 3 * dt;
      return;
    }
    if (!s.ground) {
      s.vy -= g * dt;
      p.x += s.vx * dt; p.y += s.vy * dt; p.z += s.vz * dt;
      s.m.rotation.x += s.sx * dt; s.m.rotation.z += s.sz * dt;
      if (p.y <= s.floor) {
        p.y = s.floor;
        const vn = -s.vy, vh = Math.hypot(s.vx, s.vz);
        // friction impulse at impact, capped by what stops the slide
        const dv = Math.min(vh, ICE_PHYS.mu * (1 + ICE_PHYS.e) * vn);
        if (vh > 1e-6) { const f = (vh - dv) / vh; s.vx *= f; s.vz *= f; }
        s.vy = vn * ICE_PHYS.e;
        if (s.vy < 1.5) { s.vy = 0; s.ground = true; }
      }
      return;
    }
    // skating: kinetic friction a = mu g, tumbling at speed / radius
    const vh = Math.hypot(s.vx, s.vz);
    if (vh > 1e-4) {
      const nv = Math.max(0, vh - ICE_PHYS.mu * g * dt), f = nv / vh, step = (vh + nv) * 0.5 * dt;
      p.x += s.vx / vh * step; p.z += s.vz / vh * step;
      const r = Math.max(0.02, s.r || 0.1);
      s.m.rotation.x += (s.vz / vh) * step / r; s.m.rotation.z -= (s.vx / vh) * step / r;
      s.vx *= f; s.vz *= f;
    }
    p.y = s.floor;
  }

  const origReset = P.resetGame;
  if (origReset) P.resetGame = function (...a) {
    clearAll(this);
    return origReset.apply(this, a);
  };
})();
