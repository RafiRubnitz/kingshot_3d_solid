// =========================================================================
// 20. METEOR AIM + ABILITY READY — skill feedback for the king's abilities.
// - While aiming the meteor with a mouse, a red target circle of the real blast
//   radius follows the pointer and counts the enemies inside it ("×5").
// - When a meteor lands, a short banner grades the aim: miss / N hits / great hit.
// - When an ability comes off cooldown its button pops with a gold ring.
// Visual only: patches AbilitySystem after load, never changes damage or timing.
// =========================================================================
(function () {
  if (typeof AbilitySystem === 'undefined') return;
  const P = AbilitySystem.prototype;

  const css = document.createElement('style');
  css.textContent = `
    .ability-btn.ready-pop { animation: abilReady 0.7s ease-out; }
    @keyframes abilReady {
      0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(253,224,71,0.95), 0 5px 14px rgba(0,0,0,0.45); }
      35% { transform: scale(1.18); }
      100% { transform: scale(1); box-shadow: 0 0 0 16px rgba(253,224,71,0), 0 5px 14px rgba(0,0,0,0.45); }
    }
    #meteor-aim-count { position: fixed; z-index: 30; pointer-events: none; display: none;
      font: 900 18px system-ui, sans-serif; color: #fff; background: rgba(185,28,28,0.85);
      border: 2px solid #fde047; border-radius: 12px; padding: 1px 8px; text-shadow: 0 1px 2px #000;
      transform: translate(14px, -28px); }`;
  document.head.appendChild(css);

  const label = document.createElement('div');
  label.id = 'meteor-aim-count';
  document.body.appendChild(label);

  const mouse = { x: 0, y: 0, on: false };
  window.addEventListener('pointermove', ev => {
    mouse.on = ev.pointerType === 'mouse';
    mouse.x = ev.clientX; mouse.y = ev.clientY;
  }, { passive: true });

  function buildReticle(radius) {
    const g = new THREE.Group();
    const red = new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    const fill = new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.35, radius, 48), red);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.35, 48), fill);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.35, 16), red);
    [ring, disc, dot].forEach(m => { m.rotation.x = -Math.PI / 2; g.add(m); });
    for (let i = 0; i < 4; i++) { // tick marks pointing in from the ring
      const t = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 1.4), red);
      const a = i * Math.PI / 2;
      t.rotation.x = -Math.PI / 2; t.rotation.z = a;
      t.position.set(Math.sin(a) * (radius - 1.1), 0, Math.cos(a) * (radius - 1.1));
      g.add(t);
    }
    g.renderOrder = 5;
    g.userData = { ring, fill };
    return g;
  }

  function updateReticle(sys) {
    const e = sys.engine, A = GameConfig.ABILITIES.meteor;
    const show = sys.aiming && mouse.on && e.state === 'playing';
    let hit = null;
    if (show) hit = sys.groundPoint(mouse.x, mouse.y);
    if (!hit) {
      if (sys._reticle) sys._reticle.visible = false;
      label.style.display = 'none';
      return;
    }
    if (!sys._reticle) { sys._reticle = buildReticle(A.radius); }
    if (sys._reticle.parent !== e.entityLayer) e.entityLayer.add(sys._reticle);
    const r = sys._reticle;
    r.visible = true;
    r.position.set(hit.x, e.worldMap.getHeightAt(hit.x, hit.z) + 0.2, hit.z);
    const n = e.enemies.reduce((c, en) => c + (!en.dead && Math.hypot(en.x - hit.x, en.z - hit.z) <= A.radius ? 1 : 0), 0);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 120);
    r.userData.fill.opacity = n ? 0.18 + 0.14 * pulse : 0.1;
    r.userData.ring.material.color.set(n >= 5 ? '#fde047' : '#ef4444');
    label.textContent = n ? `×${n}` : '×0';
    label.style.left = mouse.x + 'px'; label.style.top = mouse.y + 'px';
    label.style.display = 'block';
  }

  const AB_PEND_OFF = /[?&]abpend=0\b/.test(typeof location !== 'undefined' ? location.search : '');
  const NO_LANDING = [];
  function anyLanding(list, dt) { for (let i = 0; i < list.length; i++) if (list[i].t - dt <= 0) return true; return false; }
  const origUpdate = P.update;
  P.update = function (dt) {
    // Meteors that land this frame: remember who was alive inside the blast
    const A = GameConfig.ABILITIES.meteor, e = this.engine;
    // perf: most frames nothing lands; skip the filter()/map() arrays then, and reuse the cooldown copy (?abpend=0 = old)
    const landing = (!AB_PEND_OFF && !anyLanding(this.pending, dt)) ? NO_LANDING : this.pending.filter(p => p.t - dt <= 0).map(p =>
      e.enemies.filter(en => !en.dead && Math.hypot(en.x - p.x, en.z - p.z) <= A.radius));
    let before;
    if (AB_PEND_OFF) before = Object.assign({}, this.cd);
    else { before = this._cdBefore || (this._cdBefore = {}); for (const k in this.cd) before[k] = this.cd[k]; }
    origUpdate.call(this, dt);
    landing.forEach(inside => {
      const hits = inside.length, kills = inside.filter(en => en.dead || en.hp <= 0).length;
      if (!hits) e.showBanner('☄️ החטאה', 0.9);
      else if (hits >= 5) e.showBanner(`☄️ מכה מושלמת! ${hits} אויבים${kills ? `, ${kills} חוסלו` : ''}`, 1.4);
      else e.showBanner(`☄️ ${hits} פגיעות${kills ? `, ${kills} חוסלו` : ''}`, 1.1);
    });
    // Ability back from cooldown → pop the button
    if (this.bar && e.state === 'playing') this.defs.forEach(d => {
      if (before[d.id] > 0 && this.cd[d.id] <= 0) {
        const b = this.bar.querySelector(`[data-ability="${d.id}"]`);
        if (!b) return;
        b.classList.remove('ready-pop'); void b.offsetWidth; b.classList.add('ready-pop');
      }
    });
    updateReticle(this);
  };

  const origSetAiming = P.setAiming;
  P.setAiming = function (on) {
    origSetAiming.call(this, on);
    if (!on) { if (this._reticle) this._reticle.visible = false; label.style.display = 'none'; }
  };
})();
