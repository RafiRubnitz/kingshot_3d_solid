// =========================================================================
// 11b. KING ABILITIES — aimed meteor and freeze (buttons + keys 1/2)
// Numbers live in GameConfig.ABILITIES. The engine calls update(dt) while playing.
// =========================================================================
class AbilitySystem {
  static NO_CACHE = typeof location !== 'undefined' && /[?&]abcache=0\b/.test(location.search || '');
  constructor(engine) {
    this.engine = engine;
    this.defs = [
      { id: 'meteor', icon: '☄️', label: 'מטאור', key: 'Digit1' },
      { id: 'freeze', icon: '❄️', label: 'הקפאה', key: 'Digit2' }
    ];
    this.cd = {}; this.pending = []; this.aiming = false;
    this.raycaster = new THREE.Raycaster();
    this.bar = document.getElementById('ability-bar');
    if (this.bar) {
      this.bar.innerHTML = this.defs.map(d =>
        `<button type="button" class="ability-btn" data-ability="${d.id}" title="${d.label} (${d.key.slice(-1)})">
           <span class="ability-icon">${d.icon}</span><span class="ability-cd"></span><span class="ability-key">${d.key.slice(-1)}</span>
         </button>`).join('');
      this.bar.querySelectorAll('.ability-btn').forEach(b =>
        b.addEventListener('click', ev => { ev.stopPropagation(); this.press(b.getAttribute('data-ability')); }));
    }
    window.addEventListener('keydown', e => {
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.code === 'Escape') return this.setAiming(false);
      const d = this.defs.find(x => x.key === e.code);
      if (d) this.press(d.id);
    });
    // While aiming, the next tap/click on the map picks the meteor's target (and doesn't move the king).
    window.addEventListener('pointerdown', e => {
      if (!this.aiming || e.target.closest('button, .overlay, #minimap-wrap')) return;
      const hit = this.groundPoint(e.clientX, e.clientY);
      if (!hit) return;
      e.preventDefault(); e.stopPropagation();
      this.castMeteorAt(hit.x, hit.z);
    }, true);
    this.reset();
  }

  reset() {
    this.defs.forEach(d => { this.cd[d.id] = 0; });
    this.pending.forEach(p => p.ring && this.engine.entityLayer.remove(p.ring));
    this.pending = [];
    this.setAiming(false);
    this.render();
  }

  ready(id) { return this.engine.state === 'playing' && this.cd[id] <= 0; }

  press(id) {
    if (id === 'meteor') {
      if (this.aiming) return this.setAiming(false);
      if (this.ready('meteor')) this.setAiming(true);
    } else if (id === 'freeze') {
      this.castFreeze();
    }
  }

  setAiming(on) {
    this.aiming = on;
    document.body.classList.toggle('aiming-meteor', on);
    if (on) this.engine.showBanner('☄️ גע במפה כדי לכוון את המטאור', 1.6);
    this.render();
  }

  groundPoint(clientX, clientY) {
    const sm = this.engine.sceneMgr, rect = sm.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, sm.camera);
    const hits = this.raycaster.intersectObject(this.engine.worldMap.group, true);
    return hits.length ? hits[0].point : null;
  }

  castMeteorAt(x, z) {
    if (!this.ready('meteor')) return false;
    const A = GameConfig.ABILITIES.meteor, e = this.engine;
    const y = e.worldMap.getHeightAt(x, z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(A.radius - 0.5, A.radius, 40),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.15, z);
    e.entityLayer.add(ring);
    this.pending.push({ x, y, z, t: A.delay, ring });
    this.cd.meteor = A.cooldown;
    this.setAiming(false);
    return true;
  }

  castFreeze() {
    if (!this.ready('freeze')) return false;
    const A = GameConfig.ABILITIES.freeze, e = this.engine;
    for (const en of e.enemies) {
      if (en.dead) continue;
      en.freezeTimer = A.freeze;
      e.spawnParticles(en.x, en.y + 1, en.z, '#bae6fd', 3, 3);
    }
    e.audio.frost();
    e.showBanner('❄️ האויבים קפואים!', 1.0);
    this.cd.freeze = A.cooldown;
    this.render();
    return true;
  }

  update(dt) {
    const e = this.engine;
    this.defs.forEach(d => { if (this.cd[d.id] > 0) this.cd[d.id] = Math.max(0, this.cd[d.id] - dt); });
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.t -= dt;
      if (p.ring) p.ring.material.opacity = 0.35 + 0.35 * Math.abs(Math.sin(p.t * 14));
      if (p.t > 0) continue;
      const A = GameConfig.ABILITIES.meteor;
      const dmg = Math.round(A.dmgHpMult * EnemyRegistry.get('shield').hp * e.enemyHpScale());
      for (const en of e.enemies) {
        if (en.dead) continue;
        const d = Math.hypot(en.x - p.x, en.z - p.z);
        if (d <= A.radius) e.damageEnemy(en, Math.round(dmg * (1 - (1 - A.edgeDmg) * d / A.radius)));
      }
      e.spawnParticles(p.x, p.y + 1, p.z, '#f97316', 30, 14);
      e.spawnParticles(p.x, p.y + 1, p.z, '#fde047', 16, 9);
      e.audio.boom();
      e.fx.explosion(p.x, p.y, p.z, A.radius);
      if (p.ring) e.entityLayer.remove(p.ring);
      this.pending.splice(i, 1);
    }
    this.renderTimer = (this.renderTimer || 0) - dt;
    if (this.renderTimer <= 0) { this.renderTimer = 0.1; this.render(); }
  }

  render() {
    if (!this.bar) return;
    // Perf: button refs and last written values are cached; each DOM write happens only when
    // its string changes (same strings as before, so the buttons look the same). ?abcache=0 = old.
    if (AbilitySystem.NO_CACHE) return this.renderOld();
    if (!this._btns) this._btns = Array.from(this.bar.querySelectorAll('.ability-btn')).map(b => ({
      b, id: b.getAttribute('data-ability'), cdEl: b.querySelector('.ability-cd'), cool: null, aim: null, deg: null, txt: null }));
    for (const r of this._btns) {
      const left = this.cd[r.id] || 0, total = GameConfig.ABILITIES[r.id].cooldown;
      const cool = left > 0, aim = r.id === 'meteor' && this.aiming;
      if (cool !== r.cool) { r.b.classList.toggle('cooling', cool); r.cool = cool; }
      if (aim !== r.aim) { r.b.classList.toggle('aiming', aim); r.aim = aim; }
      const deg = `${Math.round((left / total) * 360)}deg`;
      if (deg !== r.deg) { r.b.style.setProperty('--cd', deg); r.deg = deg; }
      const txt = left > 0 ? String(Math.ceil(left)) : '';
      if (txt !== r.txt && r.cdEl) { r.cdEl.textContent = txt; r.txt = txt; }
    }
  }

  renderOld() {
    this.bar.querySelectorAll('.ability-btn').forEach(b => {
      const id = b.getAttribute('data-ability');
      const left = this.cd[id] || 0, total = GameConfig.ABILITIES[id].cooldown;
      b.classList.toggle('cooling', left > 0);
      b.classList.toggle('aiming', id === 'meteor' && this.aiming);
      b.style.setProperty('--cd', `${Math.round((left / total) * 360)}deg`);
      b.querySelector('.ability-cd').textContent = left > 0 ? Math.ceil(left) : '';
    });
  }
}
