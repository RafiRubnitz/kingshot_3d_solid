// =========================================================================
// 62b. ENEMY STRIKES (2026-12-27, Rafi picked it, beat 2 of 3: "מכות אויבים ובוס").
// Until now an enemy that reached the castle was simply deleted on the spot, and the boss stomped
// without moving. Now:
//  - soldiers and runners leap at the castle and chop, the shield bearer raises his axe while he
//    walks. The move is scrubbed by the distance still to go, so the blade lands on exactly the
//    frame the castle loses its life, also when he is slowed, frozen or pushed back;
//  - after the blow the body stays for the follow-through, then falls and burns away (js/44);
//  - the boss lifts his axe through the whole red-ring warning and slams it at the stomp.
// Leap and chop come from js/62_enemy_moves_data.js (KayKit CC0, 11 KB for all enemies together); the
// boss's slam is keyed here, as turns around his own body axes, because he holds the axe in his left hand. Visual only: when, where and how hard an enemy hits
// is untouched, nothing random. `?strikes=0` = old.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof ENEMY_MOVES === 'undefined') return;
  if (/[?&]strikes=0\b/.test(location.search)) return;
  const P = GameEngine.prototype, M = ENEMY_MOVES;
  const HIT = { Leap: 0.76, Chop: 0.68, Slam: 0.86 };          // second in the clip where the blow lands
  const USE = { soldier: { move: 'Leap', rate: 1.05 }, runner: { move: 'Leap', rate: 1.35 }, shield: { move: 'Chop', rate: 0.9 }, boss: { move: 'Slam', rate: 0.8 } };
  const END_U = 0.99, MAX_LEFT = 6, WEIGHT = 12, STAY = { Leap: 0.34, Chop: 0.36, Slam: 0.5 };
  const clips = new Map();                                      // one clip per model file and move
  const clean = b => THREE.PropertyBinding.sanitizeNodeName(b);

  function decode(b64) {
    const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    const q = new Int16Array(u.buffer), f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = q[i] / 32767; return f;
  }
  // Boss slam: degrees around the body's own axes (x: + bends forward / swings the arm back, z: + leans to his right),
  // added to the first pose of his walk. t, then [x, z] per bone.
  M.Slam = { d: 1.5, n: 37, keys: [
    { t: 0 },
    { t: 0.34, spine: [-10, 0], chest: [-12, -4], head: [6, 0], 'upperarm.l': [-95, 10], 'lowerarm.l': [-18, 0], 'upperarm.r': [-30, -14], 'lowerarm.r': [-30, 0] },
    { t: 0.62, spine: [-16, 0], chest: [-20, -6], head: [8, 0], 'upperarm.l': [-130, 12], 'lowerarm.l': [-24, 0], 'upperarm.r': [-45, -18], 'lowerarm.r': [-40, 0] },
    { t: 0.86, spine: [26, 0], chest: [26, 4], head: [-14, 0], 'upperarm.l': [-48, 6], 'lowerarm.l': [-4, 0], 'upperarm.r': [38, -20], 'lowerarm.r': [-20, 0] },
    { t: 1.0, spine: [30, 0], chest: [28, 4], head: [-16, 0], 'upperarm.l': [-38, 6], 'lowerarm.l': [0, 0], 'upperarm.r': [44, -20], 'lowerarm.r': [-20, 0] },
    { t: 1.5 }
  ] };
  function slamTracks(m, walk, root, tracks, times) {
    const rest = {}; walk.tracks.forEach(t => { const n = t.name.split('.'); if (n[1] === 'quaternion') rest[n[0]] = new THREE.Quaternion().fromArray(t.values, 0); });
    const local = o => (rest[o.name] || o.quaternion), body = o => { const q = new THREE.Quaternion(); for (let p = o; p && p !== root; p = p.parent) q.premultiply(local(p)); return q; };
    const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), rad = Math.PI / 180;
    for (const b of ['spine', 'chest', 'head', 'upperarm.l', 'lowerarm.l', 'upperarm.r', 'lowerarm.r']) {
      const bone = root.getObjectByName(clean(b)); if (!bone) continue;
      const up = body(bone.parent), down = up.clone().invert(), v = [];
      for (const t of times) {
        let i = 0; while (i < m.keys.length - 2 && m.keys[i + 1].t < t) i++;
        const A = m.keys[i], B = m.keys[i + 1], u0 = (t - A.t) / (B.t - A.t), u = i === 2 ? u0 * u0 : u0 * u0 * (3 - 2 * u0); // the blow speeds up all the way
        const a = A[b] || [0, 0], c = B[b] || [0, 0], x = (a[0] + (c[0] - a[0]) * u) * rad, z = (a[1] + (c[1] - a[1]) * u) * rad;
        const q = down.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, z)).multiply(new THREE.Quaternion().setFromAxisAngle(X, x)).multiply(up).multiply(local(bone));
        v.push(q.x, q.y, q.z, q.w);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(clean(b) + '.quaternion', times, v));
    }
  }
  function clipFor(e, move) {
    const walk = e.anim.walk.getClip(), key = walk.uuid + move;
    if (clips.has(key)) return clips.get(key);
    const m = M[move], root = e.anim.mixer.getRoot(), tracks = [], times = Array.from({ length: m.n }, (_, i) => i / (m.n - 1) * m.d);
    if (m.keys) slamTracks(m, walk, root, tracks, times);
    else {
      for (const b in m.q) {
        if (!root.getObjectByName(clean(b))) continue;
        const v = decode(m.q[b]); tracks.push(new THREE.QuaternionKeyframeTrack(clean(b) + '.quaternion', v.length === 4 ? [0] : times, v));
      }
      for (const b in m.p) if (root.getObjectByName(clean(b))) tracks.push(new THREE.VectorKeyframeTrack(clean(b) + '.position', times, m.p[b]));
    }
    const c = new THREE.AnimationClip(move, m.d, tracks); clips.set(key, c); return c;
  }
  function action(e, move) {
    let s = e._strike;
    if (s && s.move === move) return s;
    const act = e.anim.mixer.clipAction(clipFor(e, move));
    act.setLoop(THREE.LoopOnce); act.clampWhenFinished = true; act.reset().play(); act.paused = true; act.setEffectiveWeight(0);
    return (e._strike = { move, act, t: 0, rate: 1 });
  }
  function pose(s, t, w) { s.t = Math.max(0, Math.min(M[s.move].d - 1e-3, t)); s.act.time = s.t; s.act.enabled = true; s.act.setEffectiveWeight(WEIGHT * Math.max(0, Math.min(1, w))); }
  function drop(e) { if (e._strike) { e._strike.act.stop(); e._strike = null; } }

  // sets this frame's pose before the engine runs its animation step
  function prepare(eng, e, dt, L) {
    const U = USE[e.type]; if (!U || !e.anim || e.dead) return;
    const slow = e.freezeTimer > 0 ? 0 : e.slowTimer > 0 ? 0.52 : 1;
    const left = (END_U * L - e.dist - e.speed * slow * dt) / e.speed;       // seconds to the castle at full speed
    const t = HIT[U.move] - left * U.rate;
    if (t > 0) {
      const s = action(e, U.move); s.gate = true; s.rate = U.rate; pose(s, t, t / 0.14); return;
    }
    if (e._strike && e._strike.gate) { drop(e); return; }                     // pushed back out of reach
    if (e.type !== 'boss') return;
    const S = GameConfig.BOSS_STOMP; if (!S) return;
    if (e.windT > 0) {
      const k = 1 - Math.max(0, e.windT - dt * (slow ? 1 : 0)) / S.windup, s = action(e, 'Slam');
      // up slowly, hang, then down fast: the last fifth of the warning is the blow
      const T = k < 0.8 ? 0.62 * Math.sin(k / 0.8 * Math.PI / 2) : 0.62 + (HIT.Slam - 0.62) * Math.pow((k - 0.8) / 0.2, 2);
      s.stomp = 1; pose(s, T, k / 0.12);
    } else if (e._strike && e._strike.stomp) {
      const s = e._strike, D = M.Slam.d; pose(s, s.t + dt * slow, (D - s.t) / 0.3);
      if (s.t >= D - 0.02) drop(e);
    }
  }

  const origUpdate = P.update;
  P.update = function (dt) {
    if (this.state !== 'playing' || !(dt > 0)) return origUpdate.apply(this, arguments);
    const list = this.enemies, L = this.worldMap.totalLen;
    let near = null;
    for (let i = 0; i < list.length; i++) {
      const e = list[i]; prepare(this, e, dt, L);
      if (e._strike && e._strike.gate) (near || (near = [])).push(e);
    }
    const r = origUpdate.apply(this, arguments);
    // who struck this frame: keep the body for the follow-through
    if (near) for (const e of near) {
      if (!e.dead || e.mesh.parent || e.hp <= 0) continue;
      const left = this._struck || (this._struck = []);
      if (left.length >= MAX_LEFT) continue;
      e.origMats.forEach(om => { om.mesh.material = om.mat; });
      this.entityLayer.add(e.mesh); left.push({ e, t: 0 });
    }
    const left = this._struck;
    if (left && left.length) for (let i = left.length - 1; i >= 0; i--) {
      const c = left[i], e = c.e, s = e._strike;
      if (!e.mesh.parent) { left.splice(i, 1); continue; }                    // the board was cleared
      c.t += dt; pose(s, s.t + dt * s.rate, 1); e.anim.walk.timeScale = 0; e.anim.mixer.update(0);
      if (c.t < STAY[s.move]) continue;
      s.act.fadeOut(0.12); e.anim.walk.fadeOut(0.1);
      e.anim.death.reset().setEffectiveWeight(1).fadeIn(0.1).play();
      this.corpses.push({ e, t: 0, dust: false, y0: e.mesh.position.y }); left.splice(i, 1);
    }
    return r;
  };
})();
