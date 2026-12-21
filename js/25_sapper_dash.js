// Sapper last dash (Milestone 5: each enemy asks for a different answer).
// A sapper walks with a small lit fuse. Once it has covered DASH_AT of the road it lights the fuse
// for real and sprints at SPEED_MULT toward the castle: a bright spark over its head, a smoke-and-ember trail,
// a hiss, and the first time in a game a banner. Frost slows a dashing sapper and the king's freeze stops it
// as usual, so the answer is "kill sappers early, or keep a tower / the king / the freeze near the gate".
// Patches GameEngine after load; numbers in GameConfig.SAPPER_DASH.
(function () {
  if (typeof GameEngine === 'undefined') return;
  const C = GameConfig.SAPPER_DASH = Object.assign({ DASH_AT: 0.7, SPEED_MULT: 1.45 }, GameConfig.SAPPER_DASH || {});

  let sparkTex = null;
  function sparkTexture() {
    if (sparkTex) return sparkTex;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,230,1)'); r.addColorStop(0.25, 'rgba(255,200,80,0.95)');
    r.addColorStop(0.55, 'rgba(255,110,20,0.45)'); r.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    sparkTex = new THREE.CanvasTexture(c);
    return sparkTex;
  }
  function addSpark(e) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTexture(), color: 0xffffff, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending }));
    s.renderOrder = 5;
    e.mesh.add(s);
    e._spark = s;
  }

  const update = GameEngine.prototype.update;
  GameEngine.prototype.update = function (dt) {
    update.call(this, dt);
    if (!this.enemies || this.state !== 'playing') return;
    const len = this.worldMap.totalLen, t = this.globalTime || 0;
    for (const e of this.enemies) {
      if (e.type !== 'sapper' || e.dead) continue;
      if (!e._spark) addSpark(e);
      const vs = (GameConfig.ENEMY_VISUAL_SCALE || 1);
      const s = e._spark, frozen = e.freezeTimer > 0;
      if (!e._dash && e.dist >= len * C.DASH_AT) {
        e._dash = true;
        e.speed *= C.SPEED_MULT;
        if (e.anim && e.anim.walk) e.anim.stride = (e.anim.stride || 4.1) * 0.85;   // faster legs, not only faster feet
        this.audio.playTone(1400, 300, 0.35, 'sawtooth', 0.03);
        this.spawnParticles(e.x, e.y + 2.2, e.z, '#fbbf24', 8, 5);
        if (!this._sapperDashTold) {
          this._sapperDashTold = true;
          this.showBanner('🧨 חבלן הצית את הפתיל ורץ לשער! עצור אותו מוקדם, או עם כפור, הקפאה או המלך', 3.2);
        }
      }
      // spark: small and steady while walking, big and flickering while dashing, dim while frozen
      const base = e._dash ? 1.15 : 0.55;
      const flick = frozen ? 0.6 : (0.8 + Math.sin(t * 31 + e.wobble) * 0.2 + Math.random() * 0.15);
      s.scale.setScalar(base * flick / vs);
      s.position.set(0, (e._dash ? 2.15 : 1.95) / vs, 0.25 / vs);
      if (e._dash && !frozen) {
        e._trail = (e._trail || 0) - dt;
        if (e._trail <= 0) {
          e._trail = 0.09;
          this.spawnParticles(e.x, e.y + 2.0, e.z, Math.random() < 0.5 ? '#fb923c' : '#78716c', 1, 1.6);
        }
      }
    }
  };
})();
