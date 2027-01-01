// =========================================================================
// 10. MAIN GAME ENGINE (Dependency Injection Orchestrator)
// =========================================================================
// Perf: hide a pad's price badge, writing to the DOM only if it was showing
function padBadgeHide(pad) {
  const bs = pad._badgeState || (pad._badgeState = {});
  if (bs.display !== 'none') { pad.badgeEl.style.display = 'none'; bs.display = 'none'; }
}

const HP_BAR_CACHE = !/[?&]hpcache=0/.test(location.search);
const WRAP_CACHE_OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('wrapcache') === '0';
const PTS_CACHE_OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('ptscache') === '0';
const PTS_OBJ_OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('ptsobj') === '0';
const PAD_GEO_SHARE = !/[?&]padgeo=0\b/.test(location.search);   // perf: pads share plane/foundation/sign-face shapes; old pad textures freed on restart
class GameEngine {
  constructor() {
    this.wrap = document.getElementById('game-wrap');
    this.labelsLayer = document.getElementById('world-labels');
    this.selectedMapId = this.resolveInitialMapId();
    this.sceneMgr = new SceneManager(document.getElementById('canvas-host'));
    this.lib = new MaterialLibrary();
    this.audio = new AudioSystem();
    this.worldMap = new WorldMap(this.sceneMgr.scene, this.lib);
    this.king = new KingActor(this.sceneMgr.scene, this.lib);
    this.input = new InputController(document.getElementById('joystick-canvas'), this.wrap);
    this.minimap = new MinimapRenderer(document.getElementById('minimap-canvas'), this.worldMap);

    this.entityLayer = new THREE.Group();
    this.sceneMgr.scene.add(this.entityLayer);

    this.state = 'title';
    this.coins = GameConfig.INITIAL_COINS;
    this.totalGold = GameConfig.INITIAL_COINS;
    this.totalKills = 0;
    this.castleHp = GameConfig.CASTLE_BASE_HP;
    this.castleMaxHp = GameConfig.CASTLE_BASE_HP;
    this.castleLevel = 1;
    this.waveIndex = 0;
    this.endlessMode = false;
    this.waveState = 'prep';
    this.prepTimer = 5.0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.globalTime = 0;
    this.lastFrame = 0;
    this.payTickTimer = 0;
    this.bannerTimer = 0;
    this.hintTimer = 14;

    this.pads = [];
    this.enemies = [];
    this.allies = [];
    this.projectiles = [];
    this.coinDrops = [];
    this.particles = [];
    this.corpses = [];
    this.floats = [];

    this.bindUI();
    this.abilities = new AbilitySystem(this);
    this.fx = new FX(this);
    this.populateStaticGalleries();
    this.populateMapPicker();
    this.resetGame(false, true);
    this.seedTitleHorde();
    this.minimap.render(this.king, this.enemies, this.pads);
    requestAnimationFrame(ts => this.loop(ts));
    // No start screen: the battle on today's map starts right away.
    // Browsers only allow sound after the first tap or key, so unlock audio then.
    const unlockAudio = () => this.audio.unlock();
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, unlockAudio, { once: true }));
    this.startBattle();
  }

  startBattle() {
    document.getElementById('start-overlay').classList.add('hidden');
    this.resetGame(false, false);
    this.state = 'playing';
    this.showBanner('הגן על הממלכה!');
  }

  // Daily battle (like Wordle): the player's local date picks the map and its wave plan (js/70_day_plan.js).
  // ?map=<id>[&plan=<id>] unlocks every map (for testing and the balance tools); ?day=<n> plays another day.
  dailyMapIndex(offsetDays = 0) {
    const n = MapRegistry.all().length, day = DayPlan.today() + offsetDays;
    return ((day % n) + n) % n;
  }

  isMapLocked(mapId) {
    if (this.allMapsUnlocked) return false;
    return MapRegistry.all()[this.dailyMapIndex()].id !== mapId;
  }

  // Sets this.day (the day being played, or null for a free ?map= game) and loads its map and waves.
  resolveInitialMapId() {
    this.allMapsUnlocked = false; this.day = null;
    const q = new URLSearchParams(window.location.search), param = q.get('map');
    if (param && MapRegistry.has(param)) {
      this.allMapsUnlocked = true;
      applyWorldMap(param, q.get('plan'));
      return param;
    }
    if (typeof Kingdom !== 'undefined') { const id = Kingdom.boot(); if (id) { this.allMapsUnlocked = true; applyWorldMap(id, 'kingdom'); WorldLayout.hpMult = null; return id; } }   // ?k=: a player's kingdom (js/82)
    const today = DayPlan.today();
    let day = typeof Challenge !== 'undefined' && Challenge.day ? Challenge.day(today) : today;
    if (/^\d+$/.test(q.get('day') || '')) day = Math.min(today + 400, +q.get('day'));
    this.day = DayPlan.forDay(day);
    this.day.today = day === today;
    DaySpawn.start(day);
    applyWorldMap(this.day.mapId, this.day.planId);
    return this.day.mapId;
  }

  populateMapPicker() {
    const grid = document.getElementById('map-grid');
    if (!grid || typeof MapRegistry === 'undefined') return;
    const maps = MapRegistry.all();
    const countEl = document.getElementById('map-count-badge');
    if (countEl) countEl.textContent = String(maps.length);

    grid.innerHTML = maps.map(m => {
      const swatch = (m.theme && (m.theme.valleyColor || m.theme.accentColor)) || '#22c55e';
      const activeClass = m.id === this.selectedMapId ? ' active' : '';
      const locked = this.isMapLocked(m.id);
      const idx = maps.indexOf(m);
      const daysAway = (idx - this.dailyMapIndex() + maps.length) % maps.length;
      const tag = locked ? (daysAway === 1 ? '🔒 מחר' : `🔒 בעוד ${daysAway} ימים`) : (m.difficulty || 'רגיל');
      return `
        <button type="button" class="map-card${activeClass}${locked ? ' locked' : ''}" data-map-id="${m.id}" title="${m.description || m.name}"${locked ? ' disabled' : ''}>
          <span class="map-card-main">
            <span class="map-swatch" style="background:${swatch}"></span>
            <span class="map-card-name">${m.name}</span>
          </span>
          <span class="map-card-diff">${tag}</span>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.map-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-map-id');
        if (id) this.selectMap(id);
      });
    });
    this.updateMapMetaUI();
  }

  updateMapMetaUI() {
    if (typeof MapRegistry === 'undefined' || !MapRegistry.has(this.selectedMapId)) return;
    const def = MapRegistry.get(this.selectedMapId);
    const badge = document.getElementById('map-name-badge');
    if (badge) badge.textContent = def.name;
    const today = document.getElementById('today-map-name');
    if (today) today.textContent = def.name;
    const descEl = document.getElementById('selected-map-desc');
    if (descEl) descEl.textContent = def.description || '';
    const diffEl = document.getElementById('selected-map-diff');
    if (diffEl) diffEl.textContent = def.difficulty || 'רגיל';
    document.querySelectorAll('#map-grid .map-card').forEach(el => {
      el.classList.toggle('active', el.getAttribute('data-map-id') === this.selectedMapId);
    });
  }

  selectMap(mapId) {
    if (typeof MapRegistry === 'undefined' || !MapRegistry.has(mapId) || this.isMapLocked(mapId)) return;
    this.selectedMapId = mapId;
    applyWorldMap(mapId);
    this.sceneMgr.applyTheme(WorldLayout.theme);
    this.worldMap.rebuild();
    this.resetGame(false, this.state === 'title');
    if (this.state === 'title') {
      this.seedTitleHorde();
    }
    this.minimap.render(this.king, this.enemies, this.pads);
    this.updateMapMetaUI();
  }

  openMapSelect() {
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.add('hidden');
    this.state = 'title';
    this.resetGame(false, true);
    this.seedTitleHorde();
    this.minimap.render(this.king, this.enemies, this.pads);
    this.updateMapMetaUI();
    document.getElementById('start-overlay').classList.remove('hidden');
  }

  populateStaticGalleries() {
    document.getElementById('map-scale-badge').textContent = String(GameConfig.MAP_SCALE);
    document.getElementById('wave-total').textContent = String(WAVES.length);

    // Title enemy portraits row
    const titleRow = document.getElementById('title-enemies');
    titleRow.innerHTML = EnemyRegistry.all().filter(d => !!d.clay === (typeof Kingdom !== 'undefined' && Kingdom.on)).map(def => `
      <div class="enemy-chip">
        <img src="${def.portrait}" alt="${def.name}" />
        <span>${def.name}</span>
      </div>
    `).join('');

    // Bestiary modal generated directly from EnemyRegistry (SOLID!)
    const bGrid = document.getElementById('bestiary-grid');
    bGrid.innerHTML = EnemyRegistry.all().filter(d => !!d.clay === (typeof Kingdom !== 'undefined' && Kingdom.on)).map(def => `
      <div class="b-card">
        <img src="${def.portrait}" alt="${def.name}" />
        <div>
          <h3>${def.name}</h3>
          <p>${def.role}</p>
          <div class="b-stats">
            <span class="b-stat">❤️ ${def.hp}</span>
            <span class="b-stat">⚡ ${def.speed.toFixed(1)}</span>
            <span class="b-stat">⚔️ ${def.dmg}</span>
            <span class="b-stat">💰 +${Economy.killReward(def.reward)}</span>
          </div>
        </div>
      </div>
    `).join('');

    const tGrid = document.getElementById('towers-grid');
    if (tGrid) {
      tGrid.innerHTML = TowerRegistry.all().filter(t => t.icon).map(def => `
        <div class="b-card">
          <img src="${def.icon}" alt="${def.label}" />
          <div>
            <h3>${def.label}</h3>
            <p>${def.role || 'מגדל הגנה משודרג'}</p>
            <div class="b-stats">
              <span class="b-stat">רמות: ${def.maxLevel}</span>
            </div>
          </div>
        </div>
      `).join('');
    }
  }

  bindUI() {
    window.addEventListener('resize', () => this.sceneMgr.resize());
    document.getElementById('start-btn').addEventListener('click', () => {
      this.audio.unlock();
      this.startBattle();
    });
    document.getElementById('resume-btn').addEventListener('click', () => this.togglePause());
    document.getElementById('pause-btn').addEventListener('click', () => this.togglePause());
    document.getElementById('restart-pause-btn').addEventListener('click', () => this.restartActive());
    document.getElementById('restart-btn').addEventListener('click', () => this.restartActive());
    const changePause = document.getElementById('change-map-pause-btn');
    if (changePause) changePause.addEventListener('click', () => this.openMapSelect());
    const changeEnd = document.getElementById('change-map-end-btn');
    if (changeEnd) changeEnd.addEventListener('click', () => this.openMapSelect());
    document.getElementById('endless-btn').addEventListener('click', () => {
      document.getElementById('end-overlay').classList.add('hidden');
      this.endlessMode = true;
      this.waveIndex += 1;
      this.state = 'playing';
      this.startNextWave(false);
    });
    document.getElementById('cam-btn').addEventListener('click', () => {
      const name = this.sceneMgr.cycleCamera();
      this.showBanner(`מצלמה: ${name}`, 1.2);
    });
    document.getElementById('mute-btn').textContent = this.audio.icon;
    document.getElementById('mute-btn').addEventListener('click', e => {
      this.audio.unlock();
      this.audio.toggleMute();
      e.currentTarget.textContent = this.audio.icon;
    });
    document.getElementById('next-wave-btn').addEventListener('click', () => {
      this.audio.unlock();
      if (this.state === 'playing' && this.waveState === 'prep') this.startNextWave(true);
    });

    const openBestiary = () => {
      document.getElementById('bestiary-overlay').classList.remove('hidden');
      if (this.state === 'playing') this.state = 'paused';
    };
    const closeBestiary = () => {
      document.getElementById('bestiary-overlay').classList.add('hidden');
      if (this.state === 'paused' && document.getElementById('pause-overlay').classList.contains('hidden')) {
        this.state = 'playing';
      }
    };
    document.getElementById('bestiary-btn').addEventListener('click', openBestiary);
    document.getElementById('wave-preview').addEventListener('click', openBestiary);
    document.getElementById('close-bestiary-btn').addEventListener('click', closeBestiary);
    const openPlan = () => {
      this.renderPlan();
      document.getElementById('plan-overlay').classList.remove('hidden');
      if (this.state === 'playing') this.state = 'paused';
    };
    const closePlan = () => {
      document.getElementById('plan-overlay').classList.add('hidden');
      if (this.state === 'paused' && document.getElementById('pause-overlay').classList.contains('hidden')) this.state = 'playing';
    };
    document.getElementById('plan-btn').addEventListener('click', openPlan);
    document.getElementById('close-plan-btn').addEventListener('click', closePlan);

    // Sprint button (touch friendly)
    const sprintBtn = document.getElementById('sprint-btn');
    sprintBtn.addEventListener('pointerdown', e => { e.stopPropagation(); this.king.sprinting = true; sprintBtn.classList.add('active'); });
    const stopSprint = () => { this.king.sprinting = false; sprintBtn.classList.remove('active'); };
    window.addEventListener('pointerup', stopSprint);
    window.addEventListener('pointercancel', stopSprint);

    // Minimap click-to-walk anywhere on 3x map
    document.getElementById('minimap-canvas').addEventListener('pointerdown', e => {
      e.stopPropagation();
      if (this.state !== 'playing') return;
      const target = this.minimap.toWorld(e.clientX, e.clientY);
      this.input.moveTarget = this.worldMap.clampWalkable(target.x, target.z);
    });

    // Mouse wheel zoom
    this.wrap.addEventListener('wheel', e => {
      e.preventDefault();
      this.sceneMgr.addZoom(e.deltaY > 0 ? 0.08 : -0.08);
    }, { passive: false });

    // Shortcuts
    window.addEventListener('keydown', e => {
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; // typing in a form
      if (e.code === 'KeyC') {
        const name = this.sceneMgr.cycleCamera();
        this.showBanner(`מצלמה: ${name}`, 1.2);
      } else if (e.code === 'KeyB') {
        if (document.getElementById('bestiary-overlay').classList.contains('hidden')) openBestiary();
        else closeBestiary();
      } else if (e.code === 'Space' && this.state === 'playing' && this.waveState === 'prep') {
        this.startNextWave(true);
      } else if (e.code === 'Escape') {
        if (!document.getElementById('bestiary-overlay').classList.contains('hidden')) closeBestiary();
        else this.togglePause();
      }
    });
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      document.getElementById('pause-overlay').classList.remove('hidden');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      document.getElementById('pause-overlay').classList.add('hidden');
    }
  }

  restartActive() {
    this.audio.musicDuck(false);
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.add('hidden');
    this.resetGame(false, false);
    this.state = 'playing';
    this.showBanner('קרב חדש מתחיל!');
  }

  clearDynamic() {
    // perf (Dec 27): the old pads' own canvas textures + materials (pad ring, price sign face) were left in GPU memory
    // on every restart; free them as the pads go away. `?padgeo=0` = old.
    if (PAD_GEO_SHARE && this.pads) for (const p of this.pads) {
      if (p.padTex && p.padTex.tex) p.padTex.tex.dispose();
      if (p.padPlane && p.padPlane.material) p.padPlane.material.dispose();
      if (p.sign) { if (p.sign.tex) p.sign.tex.dispose(); if (p.sign.face && p.sign.face.material) p.sign.face.material.dispose(); }
    }
    while (this.entityLayer.children.length > 0) this.entityLayer.remove(this.entityLayer.children[0]);
    this.labelsLayer.innerHTML = '';
    this.pads = []; this.enemies = []; this.allies = [];
    this.projectiles = []; this.coinDrops = []; this.particles = []; this.floats = []; this.corpses = [];
  }

  resetGame(keepEndless, keepTitle) {
    this.clearDynamic();
    if (this.abilities) this.abilities.reset();
    this.coins = GameConfig.INITIAL_COINS;
    this.totalGold = GameConfig.INITIAL_COINS;
    this.totalKills = 0;
    this.castleMaxHp = GameConfig.CASTLE_BASE_HP;
    this.castleHp = GameConfig.CASTLE_BASE_HP;
    this.castleLevel = 1;
    this.waveIndex = 0;
    this.endlessMode = keepEndless;
    this.waveState = 'prep';
    this.prepTimer = 5.0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.hintTimer = 14;
    document.getElementById('hint-pill').classList.remove('hidden');

    this.king.reset();
    this.king.y = this.worldMap.getHeightAt(this.king.x, this.king.z);
    this.king.mesh.position.set(this.king.x, this.king.y, this.king.z);
    this.createInitialPads();
    if (!keepTitle) this.updateHud();
  }

  createInitialPads() {
    this.pads = WorldLayout.initialPads.map(spec => {
      const def = TowerRegistry.get(spec.type);
      const x = spec.bx * SCALE;
      const z = spec.bz * SCALE;
      const y = spec.zone === 'plateau' ? WorldLayout.plateau.y : this.worldMap.getHeightAt(x, z);
      const pad = {
        id: spec.id, x, y, z, type: spec.type, level: spec.level, maxLevel: def.maxLevel,
        costs: Economy.padCosts(spec.costs, spec.level), label: def.label, paid: 0, cooldown: 0, angle: 0, recoil: 0,
        group: new THREE.Group(), structMesh: null, padPlane: null,
        padTex: TextureLibrary.createPadCanvas(), lastKey: '', badgeEl: null
      };
      pad.group.position.set(x, y, z);

      const pMat = new THREE.MeshBasicMaterial({ map: pad.padTex.tex, transparent: true, depthWrite: false });
      // perf (Dec 27): every pad, on every restart, used to get its own plane + foundation geometry (never freed);
      // now all pads share one of each. Same shapes. `?padgeo=0` = old.
      if (PAD_GEO_SHARE && !this.padGeoShared) this.padGeoShared = { plane: new THREE.PlaneGeometry(4.2, 4.2), found: new THREE.CylinderGeometry(2.25, 2.45, 0.28, 6) };
      pad.padPlane = new THREE.Mesh(PAD_GEO_SHARE ? this.padGeoShared.plane : new THREE.PlaneGeometry(4.2, 4.2), pMat);
      pad.padPlane.rotation.x = -Math.PI / 2;
      pad.padPlane.position.y = 0.3;
      pad.group.add(pad.padPlane);
      // stone hex foundation, in the KayKit hexagon style (towers stand on it)
      if (!this.padStoneMat) this.padStoneMat = new THREE.MeshStandardMaterial({ color: '#8d96a3', roughness: 0.92, flatShading: true });
      const found = new THREE.Mesh(PAD_GEO_SHARE ? this.padGeoShared.found : new THREE.CylinderGeometry(2.25, 2.45, 0.28, 6), this.padStoneMat);
      found.position.y = 0.14; found.rotation.y = Math.PI / 6; found.receiveShadow = true; found.castShadow = true;
      pad.group.add(found);

      const el = document.createElement('div');
      el.className = 'pad-badge';
      el.style.display = 'none';
      this.labelsLayer.appendChild(el);
      pad.badgeEl = el;

      this.rebuildPadMesh(pad);
      this.entityLayer.add(pad.group);
      return pad;
    });
  }

  // Hologram of the tower an empty pad will become: the real level-1 model with its own
  // materials cloned as translucent, cyan-lit glass (keeps shading so the shape reads), no shadows,
  // pulsing and growing with payment progress in the pad loop.
  makePadHologram(pad) {
    const def = TowerRegistry.get(pad.type);
    if (!def || pad.type === 'castle_upgrade') return null;
    const m = def.buildModel(1, this.lib);
    if (!m) return null;
    const cache = new Map(), mats = [];
    const holo = src => {
      if (cache.has(src)) return cache.get(src);
      const c = src.clone();
      c.transparent = true; c.opacity = 0.5; c.depthWrite = false;
      if (c.emissive) { c.emissive.set('#22d3ee'); c.emissiveIntensity = 0.55; }
      else if (c.color) c.color.lerp(new THREE.Color('#67e8f9'), 0.6);
      cache.set(src, c); mats.push(c); return c;
    };
    m.traverse(o => {
      if (o.isMesh) {
        o.material = Array.isArray(o.material) ? o.material.map(holo) : holo(o.material);
        o.castShadow = false; o.receiveShadow = false; o.raycast = () => {}; o.renderOrder = 2;
      }
      if (o.isLight) o.visible = false;
    });
    m.userData.baseScale = m.scale.clone();
    m.userData.holoMats = mats;
    m.position.z = -1.15;   // stand at the back of the pad so the price label in front stays readable
    return m;
  }

  // Boss war stomp (GameConfig.BOSS_STOMP): wind-up with a red warning ring, then nearby towers are stunned.
  // Called only while the boss isn't frozen, so the king's freeze pauses (or cancels) it.
  updateBossStomp(e, dt) {
    const S = GameConfig.BOSS_STOMP; if (!S) return;
    if (e.stompT === undefined) { e.stompT = S.firstAt; e.windT = 0; }
    if (e.windT > 0) {
      e.windT -= dt;
      if (e.windT > 0) return;
      const hit = this.pads.filter(p => p.level > 0 && Math.hypot(p.x - e.x, p.z - e.z) <= S.radius);
      hit.forEach(p => {
        p.stunT = S.stun;
        if (!p.stunEl) { p.stunEl = document.createElement('div'); p.stunEl.className = 'stun-tag'; p.stunEl.textContent = '💫'; this.labelsLayer.appendChild(p.stunEl); }
        p.stunEl.style.display = 'block';
        if (this.fx) this.fx.ring(p.x, (p.y || 0) + 0.3, p.z, 3.2, '#fbbf24', 0.5);
      });
      if (this.fx) { this.fx.ring(e.x, e.y + 0.2, e.z, S.radius, '#ef4444', 0.6); this.fx.pulse(e.x, e.y + 1, e.z, 1, '#f97316'); }
      this.sceneMgr.shake = Math.max(this.sceneMgr.shake || 0, 1.2);
      if (this.audio) this.audio.boom();
      if (hit.length) this.showBanner(`רקיעת הבוס! ${hit.length} מגדלים המומים`, 1.4);
      e.stompT = S.every;
      return;
    }
    e.stompT -= dt;
    if (e.stompT <= 0) {
      e.windT = S.windup;
      if (this.fx) this.fx.ring(e.x, e.y + 0.2, e.z, S.radius, '#b91c1c', S.windup);
    }
  }

  rebuildPadMesh(pad) {
    if (pad.structMesh) { pad.group.remove(pad.structMesh); pad.structMesh = null; }
    if (pad.holoMesh) { pad.group.remove(pad.holoMesh); pad.holoMesh.userData.holoMats.forEach(x => x.dispose()); pad.holoMesh = null; }
    pad.padPlane.visible = pad.level === 0;
    if (pad.level === 0) {
      pad.holoMesh = this.makePadHologram(pad);
      if (pad.holoMesh) pad.group.add(pad.holoMesh);
    }
    if (pad.level > 0) {
      const def = TowerRegistry.get(pad.type);
      pad.structMesh = def.buildModel(pad.level, this.lib);
      if (pad.structMesh) pad.group.add(pad.structMesh);
    }
    pad.lastKey = '';
  }

  // Range preview: when the king stands near a tower pad, a glowing ring on the ground shows the
  // range the next purchase gives (solid cyan) and, for a built tower, its current range (faint white).
  // Drawn over the terrain (depthTest off) so hills never hide it; fades in/out. Visual only.
  updateRangeRing(dt) {
    if (!this.rangeRing) {
      const g = new THREE.Group();
      const mk = (color, op) => {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 96, 1),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
        m.rotation.x = -Math.PI / 2; m.renderOrder = 5; m.raycast = () => {}; m.userData.op = op; g.add(m); return m;
      };
      const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 96),
        new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.07, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      fill.rotation.x = -Math.PI / 2; fill.renderOrder = 4; fill.raycast = () => {}; fill.userData.op = 0.07; g.add(fill);
      this.rangeRing = { g, next: mk('#67e8f9', 0.85), cur: mk('#ffffff', 0.35), fill, a: 0, pad: null };
      g.visible = false;
      this.entityLayer.add(g);
    }
    const R = this.rangeRing;
    let best = null, bd = 4.2;
    for (const pad of this.pads) {
      if (!TOWER_STATS[pad.type]) continue;
      const d = Math.hypot(this.king.x - pad.x, this.king.z - pad.z);
      if (d < bd) { bd = d; best = pad; }
    }
    if (best) R.pad = best;
    R.a = Math.max(0, Math.min(1, R.a + (best ? 5 : -4) * dt));
    R.g.visible = R.a > 0.01 && !!R.pad;
    if (!R.g.visible) return;
    const pad = R.pad;
    const lvlNext = Math.min(pad.maxLevel, pad.level + 1);
    const rNext = towerStat(pad.type, 'range', lvlNext);
    const rCur = pad.level > 0 ? towerStat(pad.type, 'range', pad.level) : 0;
    const pulse = 1 + 0.015 * Math.sin((this.holoT || 0) * 3);
    // sit at the height of the ground along the ring (the road below the plateau), so it lines up with enemies
    let gy = 0;
    for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; gy += this.worldMap.getHeightAt(pad.x + Math.cos(t) * rNext, pad.z + Math.sin(t) * rNext); }
    R.g.position.set(pad.x, Math.min(pad.y, gy / 8) + 0.3, pad.z);
    R.next.scale.setScalar(rNext * pulse);
    R.fill.scale.setScalar(rNext);
    R.cur.visible = rCur > 0 && pad.level < pad.maxLevel;
    if (R.cur.visible) R.cur.scale.setScalar(rCur);
    if (pad.level >= pad.maxLevel) R.next.scale.setScalar(towerStat(pad.type, 'range', pad.level) * pulse);
    for (const m of [R.next, R.cur, R.fill]) m.material.opacity = m.userData.op * R.a;
  }

  // Area damage: full at the centre, falling to SPLASH_EDGE_DMG at the edge, nearest targets first
  splashDamage(x, z, radius, dmg, slowDur) {
    const D = GameConfig.DIFFICULTY;
    const hits = [];
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d <= radius) hits.push({ e, d });
    }
    hits.sort((a, b) => a.d - b.d);
    for (const { e, d } of hits.slice(0, D.SPLASH_MAX_TARGETS)) {
      const k = 1 - (1 - D.SPLASH_EDGE_DMG) * (d / radius);
      this.damageEnemy(e, Math.max(1, Math.round(dmg * k)), slowDur);
    }
  }

  // Enemy HP multiplier for the current wave and map (docs/BALANCE.md)
  enemyHpScale() {
    const D = GameConfig.DIFFICULTY;
    const mapDef = (typeof MapRegistry !== 'undefined' && MapRegistry.has(this.selectedMapId)) ? MapRegistry.get(this.selectedMapId) : null;
    // per-map enemy HP multiplier, calibrated with tools/calibrate.mjs (docs/BALANCE.md)
    const mapMult = WorldLayout.hpMult || (mapDef && mapDef.hpMult) || 1;
    return D.BASE_HP_MULT * Math.pow(D.HP_GROWTH, Math.max(0, this.waveIndex)) * mapMult;
  }

  spawnEnemy(type, dist = 0, lane = null) { return DaySpawn.run(() => this.spawnEnemyNow(type, dist, lane)); }

  spawnEnemyNow(type, dist, lane) {
    const def = EnemyRegistry.get(type);
    const waveScale = this.enemyHpScale();
    const laneOffset = lane !== null ? lane : (GameRng.random() - 0.5) * 5.2;
    const built = def.buildModel(this.lib);
    const p = this.worldMap.sampleCurve(dist, laneOffset);
    built.group.position.set(p.x, p.y, p.z);
    built.group.scale.multiplyScalar(GameConfig.ENEMY_VISUAL_SCALE || 1);
    this.entityLayer.add(built.group);

    const origMats = [];
    built.group.traverse(o => {
      if (!o.isMesh) return;
      // A skinned mesh needs a skinning material, or the flash would show it in its rest pose
      if (o.isSkinnedMesh && !this.skinFlashMat) { this.skinFlashMat = this.lib.mat.flashWhite.clone(); this.skinFlashMat.skinning = true; }
      origMats.push({ mesh: o, mat: o.material, flash: o.isSkinnedMesh ? this.skinFlashMat : null });
    });

    const bar = document.createElement('div');
    bar.className = def.isBoss ? 'enemy-bar boss' : 'enemy-bar';
    bar.innerHTML = '<i style="width:100%"></i>';
    bar.style.display = def.isBoss ? 'block' : 'none';
    this.labelsLayer.appendChild(bar);

    const hp = Math.round(def.hp * waveScale);
    const e = {
      type, def, dist, lane: laneOffset, x: p.x, y: p.y, z: p.z,
      hp, maxHp: hp, speed: def.speed * (0.94 + GameRng.random() * 0.12),
      dmg: Math.round(def.dmg * (GameConfig.DIFFICULTY.DMG_MULT || 1)), reward: Economy.killReward(def.reward), radius: def.radius,
      hitFlash: 0, slowTimer: 0, wobble: GameRng.random() * Math.PI * 2,
      mesh: built.group, parts: built.parts, anim: built.anim || null, origMats, bar, dead: false
    };
    this.enemies.push(e);
    return e;
  }

  seedTitleHorde() {
    for (let i = 0; i < 14; i++) this.spawnEnemy('shield', 4 + i * 2.2, ((i % 3) - 1) * 1.9);
    for (let i = 0; i < 12; i++) this.spawnEnemy('soldier', 10 + i * 2.6, ((i % 4) - 1.5) * 1.5);
    for (let i = 0; i < 4; i++) this.spawnEnemy('sapper', 14 + i * 7, (GameRng.random() - 0.5) * 4);
    this.spawnEnemy('boss', 6, 0);
  }

  // Perf (2026-12-27): every ally soldier shares one body/head/shield geometry instead of building three new
  // geometries (and GPU buffers, never disposed) per ally. Same shapes, same materials. `?allygeo=0` = old.
  allyGeos() {
    if (GameEngine.ALLY_GEO === undefined) GameEngine.ALLY_GEO = typeof location === 'undefined' || new URLSearchParams(location.search).get('allygeo') !== '0';
    const mk = () => ({ body: new THREE.CylinderGeometry(0.32, 0.38, 0.85, 7), head: new THREE.SphereGeometry(0.26, 7, 7), shield: new THREE.BoxGeometry(0.55, 0.65, 0.12) });
    if (!GameEngine.ALLY_GEO) return mk();
    return GameEngine._allyGeo || (GameEngine._allyGeo = mk());
  }

  spawnAlly(pad) {
    const g = new THREE.Group(), ag = this.allyGeos();
    const b = new THREE.Mesh(ag.body, this.lib.mat.allyBlue);
    b.position.y = 0.45;
    const h = new THREE.Mesh(ag.head, this.lib.mat.enemySkin);
    h.position.y = 1.05;
    const sh = new THREE.Mesh(ag.shield, this.lib.mat.allyShield);
    sh.position.set(0, 0.65, 0.36);
    g.add(b, h, sh);
    g.position.set(pad.x, pad.y, pad.z + 2.5);
    this.entityLayer.add(g);
    this.allies.push({
      padId: pad.id, x: pad.x, y: pad.y, z: pad.z + 2.5,
      hp: 70 + pad.level * 25, atkCd: 0, mesh: g
    });
  }

  // Perf (2026-12-27): a finished projectile's mesh goes back to a pool keyed by geometry + material and the
  // next shot with the same pair reuses it (reset to the fresh state), instead of a new Mesh per shot.
  // `?projpool=0` = old (a new Mesh every shot).
  projMesh(geo, mat) {
    if (GameEngine.PROJ_POOL === undefined) GameEngine.PROJ_POOL = typeof location === 'undefined' || new URLSearchParams(location.search).get('projpool') !== '0';
    if (GameEngine.PROJ_POOL) {
      const free = this._projFree || (this._projFree = []);
      for (let i = free.length - 1; i >= 0; i--) {
        const m = free[i];
        if (m.geometry === geo && m.material === mat) {
          free[i] = free[free.length - 1]; free.pop();
          m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
          return m;
        }
      }
    }
    return new THREE.Mesh(geo, mat);
  }

  releaseProjMesh(m) {
    this.entityLayer.remove(m);
    if (GameEngine.PROJ_POOL && m && !m.parent && m.children.length === 0) (this._projFree || (this._projFree = [])).push(m);
  }

  spawnProjectile(spec) {
    let mesh;
    if (spec.kind === 'bomb' || spec.kind === 'boulder') {
      mesh = this.projMesh(this.lib.geo.boulder, spec.kind === 'boulder' ? this.lib.mat.boulder : this.lib.mat.bombBlack);
      if (spec.kind === 'boulder') mesh.scale.setScalar(1.35);
    } else if (spec.kind === 'cannonball') {
      mesh = this.projMesh(this.lib.geo.bomb, this.lib.mat.bombBlack);
    } else if (spec.kind === 'frost' || spec.kind === 'arcane') {
      mesh = this.projMesh(this.lib.geo.iceShard, spec.colorMat);
    } else {
      mesh = this.projMesh(this.lib.geo.arrow, spec.colorMat);
    }
    if (spec.kind === 'bomb' || spec.kind === 'boulder') this.aimBallistic(spec);
    mesh.position.set(spec.x ?? spec.startX, spec.y ?? spec.startY, spec.z ?? spec.startZ);
    this.entityLayer.add(mesh);
    this.projectiles.push({ ...spec, mesh });
  }

  // Real ballistics (2026-12-23): mortar shells and catapult boulders fly a true parabola under one world
  // gravity (GameConfig.GRAVITY), launched at a fixed elevation (mortar 55 deg, catapult 40 deg) so the flight
  // time follows from range and drop: T = sqrt(2 (R tan(a) - dy) / g). The crew leads the target: it predicts
  // where the enemy will be after T along its road (current speed, slow or freeze), solves again, twice.
  aimBallistic(spec) {
    const g = GameConfig.GRAVITY || 115;
    const ang = (spec.kind === 'bomb' ? 55 : 40) * Math.PI / 180, tanA = Math.tan(ang);
    const e = this.enemies.find(en => !en.dead && en.x === spec.targetX && en.z === spec.targetZ);
    const flight = (tx, ty, tz) => {
      const R = Math.hypot(tx - spec.startX, tz - spec.startZ), dy = ty - spec.startY;
      return Math.sqrt(Math.max(0.09, 2 * (R * tanA - dy) / g));
    };
    let T = flight(spec.targetX, spec.targetY, spec.targetZ);
    if (e && GameConfig.SHELL_LEAD) {
      // aim at the pack around the target, not its lead man: the middle of where those enemies will be
      const pack = this.enemies.filter(en => !en.dead && Math.hypot(en.x - e.x, en.z - e.z) <= (spec.splash || 4) * 1.5);
      const vel = en => en.freezeTimer > 0 ? 0 : en.speed * (en.slowTimer > 0 ? 0.52 : 1);
      for (let k = 0; k < 2; k++) {
        let sx = 0, sy = 0, sz = 0;
        for (const en of pack) { const p = this.worldMap.sampleCurve(en.dist + vel(en) * T, en.lane, en.road); sx += p.x; sy += p.y; sz += p.z; }
        spec.targetX = sx / pack.length; spec.targetY = sy / pack.length; spec.targetZ = sz / pack.length;
        T = flight(spec.targetX, spec.targetY, spec.targetZ);
      }
    }
    spec.duration = T;
    spec.vx = (spec.targetX - spec.startX) / T;
    spec.vz = (spec.targetZ - spec.startZ) / T;
    spec.vy = (spec.targetY - spec.startY + 0.5 * g * T * T) / T;
    spec.g = g;
  }

  dropCoins(x, y, z, amount) {
    const pieces = Math.min(3, Math.max(1, Math.ceil(amount / 4)));
    const per = Math.ceil(amount / pieces);
    for (let i = 0; i < pieces; i++) {
      const m = new THREE.Mesh(this.lib.geo.coin, this.lib.mat.gold);
      m.position.set(x, y + 0.6, z);
      this.entityLayer.add(m);
      this.coinDrops.push({
        mesh: m, x, y: y + 0.6, z,
        vx: (GameRng.random() - 0.5) * 6, vy: 5 + GameRng.random() * 3, vz: (GameRng.random() - 0.5) * 6,
        val: per, age: 0
      });
    }
  }

  // Fallen rigged enemies: death clip, a puff of dust when they hit the ground, then they sink away
  updateCorpses(dt) {
    if (!this.corpses.length) return;
    for (const c of this.corpses) {
      c.t += dt;
      c.e.anim.mixer.update(dt);
      if (!c.dust && c.t > 0.72) {
        c.dust = true;
        this.spawnParticles(c.e.x, c.e.y + 0.25, c.e.z, '#d6c7a1', 9, 3.2);
        this.spawnParticles(c.e.x, c.e.y + 0.2, c.e.z, '#a8a29e', 5, 2.4);
      }
      if (c.t > 2.2) c.e.mesh.position.y = c.y0 - (c.t - 2.2) * 1.1;
      if (c.t > 3.0) { c.done = true; this.entityLayer.remove(c.e.mesh); }
    }
    this.corpses = this.corpses.filter(c => !c.done);
  }

  spawnParticles(x, y, z, hex, count = 7, speed = 6) {
    this.partMats = this.partMats || {};
    const mat = this.partMats[hex] || (this.partMats[hex] = new THREE.MeshBasicMaterial({ color: hex }));
    // Perf: finished spark meshes wait in a pool and are reused (same geometry; material, position and scale reset
    // to what a new mesh has), instead of a new Mesh per spark. ?sparkpool=0 = old.
    const pool = GameEngine.SPARK_POOL ? (this._sparkPool || (this._sparkPool = [])) : null;
    for (let i = 0; i < count; i++) {
      let m = pool && pool.pop();
      if (m && !m.parent) { m.material = mat; m.scale.set(1, 1, 1); }
      else m = new THREE.Mesh(this.lib.geo.particle, mat);
      m.position.set(x, y, z);
      this.entityLayer.add(m);
      this.particles.push({
        mesh: m, vx: (Math.random() - 0.5) * speed, vy: 2 + Math.random() * speed * 0.7,
        vz: (Math.random() - 0.5) * speed, life: 0.45 + Math.random() * 0.25
      });
    }
  }

  releaseSpark(m) {
    this.entityLayer.remove(m);
    if (GameEngine.SPARK_POOL) { const pool = this._sparkPool || (this._sparkPool = []); if (pool.length < 400) pool.push(m); }
  }

  spawnFloat(x, y, z, text, color = '#fde047', size = 15) {
    // Perf: finished pop-ups are kept hidden in a pool and reused, instead of a new div per damage number.
    // A reused one is reset to exactly what a new div has (no left/top/opacity, last in the layer). ?floatpool=0 = old.
    if (GameEngine.FLOAT_POOL === undefined) GameEngine.FLOAT_POOL = new URLSearchParams(location.search).get('floatpool') !== '0';
    let el = null;
    if (GameEngine.FLOAT_POOL) {
      if (!this._floatPool) this._floatPool = [];
      while (this._floatPool.length && !el) { const c = this._floatPool.pop(); if (c.parentNode === this.labelsLayer) el = c; }
    }
    if (el) { el.style.left = ''; el.style.top = ''; el.style.opacity = ''; el.style.display = ''; }
    else { el = document.createElement('div'); el.className = 'float-pop'; }
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = `${size}px`;
    this.labelsLayer.appendChild(el);
    this.floats.push({ el, x, y, z, life: 0.85, maxLife: 0.85 });
  }

  findNearestEnemy(x, z, range, preferProgress = true) {
    let best = null, bestScore = -Infinity;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d > range) continue;
      const score = preferProgress ? e.dist - d * 0.15 : -d;
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  damageEnemy(e, dmg, slowDur = 0) {
    if (e.dead) return;
    e.hp -= dmg;
    e.hitFlash = 0.12;
    if (slowDur > 0) e.slowTimer = Math.max(e.slowTimer, slowDur);
    if (e.anim && e.hp > 0 && e.anim.hitT <= 0.1) {
      const a = e.anim;
      a.hit.reset().setEffectiveWeight(1.6).fadeIn(0.04).play();
      a.hitT = a.hit.getClip().duration; a.hitFading = false;
    }
    if (e.hp <= 0 && e.anim) {
      // Rigged enemy: play the fall, then dust, then sink into the ground (see updateCorpses)
      e.dead = true;
      this.totalKills += 1;
      this.dropCoins(e.x, e.y, e.z, e.reward);
      if (e.bar) e.bar.remove();
      e.origMats.forEach(om => { om.mesh.material = om.mat; });
      const a = e.anim;
      a.walk.fadeOut(0.1); a.hit.fadeOut(0.1);
      a.death.reset().setEffectiveWeight(1).fadeIn(0.08).play();
      this.corpses.push({ e, t: 0, dust: false, y0: e.mesh.position.y });
      this.fx.kill(e.x, e.y, e.z, !!e.def.isBoss, e.reward);
      this.spawnParticles(e.x, e.y + 0.9, e.z, '#ef4444', 5, 5);
      this.audio.hitEnemy();
      return;
    }
    if (e.hp <= 0) {
      e.dead = true;
      this.totalKills += 1;
      this.spawnParticles(e.x, e.y + 0.8, e.z, '#ef4444', e.def.isBoss ? 18 : 6);
      this.fx.kill(e.x, e.y, e.z, !!e.def.isBoss, e.reward);
      this.dropCoins(e.x, e.y, e.z, e.reward);
      this.entityLayer.remove(e.mesh);
      if (e.bar) e.bar.remove();
      this.audio.hitEnemy();
    }
  }

  buildWaveQueue(idx) {
    const w = WAVES[idx] || WAVES[WAVES.length - 1];
    const mult = idx >= WAVES.length ? 1 + (idx - WAVES.length + 1) * 0.25 : 1;
    const q = [];
    for (const g of w.groups) {
      const cnt = Math.round(g.count * mult);
      for (let i = 0; i < cnt; i++) q.push({ type: g.type, interval: g.interval });
    }
    return q;
  }

  startNextWave(bonus = false) {
    if (bonus) {
      const b = Economy.bonus(15 + this.waveIndex * 5, GameConfig.ECONOMY.EARLY_CALL_BONUS_MULT);
      this.coins += b; this.totalGold += b;
      this.spawnFloat(this.king.x, this.king.y + 3, this.king.z, `+${b} בונוס!`, '#fde047', 18);
    }
    for (const pad of this.pads) {
      if (pad.type !== 'goldmine' || pad.level <= 0) continue;
      const inc = GameConfig.GOLD_MINE.income[pad.level];
      this.coins += inc; this.totalGold += inc;
      this.spawnFloat(pad.x, pad.y + 3.2, pad.z, `+${inc} ⛏️`, '#fde047', 18);
    }
    this.waveState = 'active';
    DaySpawn.wave(this.waveIndex);
    this.spawnQueue = this.buildWaveQueue(this.waveIndex);
    this.spawnTimer = 0.1;
    const label = (WAVES[this.waveIndex] && WAVES[this.waveIndex].label) || `גל אינסופי ${this.waveIndex + 1}`;
    this.showBanner(label);
    this.audio.waveHorn();
    this.updateHud();
  }

  // Today's fixed wave plan: full list in the overlay, 9-cell strip in the HUD (skull = wave with a giant)
  renderPlan() {
    const plan = WorldLayout.wavePlan; if (!plan) return;
    document.getElementById('plan-title').textContent = `הגלים של היום: ${plan.name}`;
    document.getElementById('plan-desc').textContent = plan.desc || '';
    document.getElementById('plan-rows').innerHTML = WAVES.map((w, i) => {
      const counts = {};
      for (const g of w.groups) counts[g.type] = (counts[g.type] || 0) + g.count;
      const units = Object.entries(counts).map(([t, n]) => { const d = EnemyRegistry.get(t); return `<span><img src="${d.portrait}" alt="${d.name}" />×${n}</span>`; }).join('');
      return `<div class="plan-row${Object.keys(counts).some(t => EnemyRegistry.get(t).isBoss) ? ' boss' : ''}"><span>${w.label}</span><span class="pr-units">${units}</span></div>`;
    }).join('');
  }

  updatePlanStrip() {
    const plan = WorldLayout.wavePlan; if (!plan) return;
    const key = `${plan.name}-${this.waveIndex}`; if (key === this.planKey) return; this.planKey = key;
    document.getElementById('plan-name').textContent = plan.name;
    document.getElementById('plan-strip').innerHTML = WAVES.map((w, i) => {
      const boss = w.groups.some(g => EnemyRegistry.get(g.type).isBoss);
      return `<i class="${boss ? 'boss' : ''}${i < this.waveIndex ? ' done' : ''}${i === this.waveIndex ? ' now' : ''}">${boss ? '💀' : ''}</i>`;
    }).join('');
  }

  showBanner(text, dur = 2.0) {
    const el = document.getElementById('wave-banner');
    el.textContent = text;
    el.classList.add('show');
    this.bannerTimer = dur;
  }

  updateHud() {
    // Perf (Dec 24): the HUD runs every frame. Each text, style and the wave-preview HTML is written
    // only when its string changes (same strings, so the HUD looks the same); before, the wave preview
    // rebuilt its <img> tags every frame. Texts compare with the live value (others also set the map badge).
    // ?hudcache=0 = old behavior.
    if (this._hudCache === undefined) this._hudCache = new URLSearchParams(window.location.search).get('hudcache') === '0' ? null : {};
    const C = this._hudCache;
    // Perf (Dec 25 hourly): elements are looked up once and kept (C.el); ?hudcache=0 looks them up every frame as before.
    const byId = C ? (id) => { const E = C.el || (C.el = {}); let el = E[id]; if (el === undefined || (el && !el.isConnected)) el = E[id] = document.getElementById(id); return el; } : (id) => document.getElementById(id);
    const setText = (id, s) => { const el = byId(id); if (!el) return; if (!C || el.textContent !== s) el.textContent = s; };
    setText('coin-count', String(this.coins));
    setText('wave-num', String(this.waveIndex + 1));
    this.updatePlanStrip();
    setText('hp-text', `${Math.max(0, Math.round(this.castleHp))}/${this.castleMaxHp}`);
    let alive = 0; for (const e of this.enemies) if (!e.dead) alive++;
    setText('enemy-count', String(alive));
    const mapBadge = byId('map-name-badge');
    if (mapBadge && WorldLayout.activeMapName) setText('map-name-badge', WorldLayout.activeMapName);
    const pct = Math.max(0, Math.min(100, (this.castleHp / this.castleMaxHp) * 100));
    const fill = byId('hp-fill');
    const w = `${pct}%`, bg = pct < 30 ? 'linear-gradient(90deg,#ef4444,#b91c1c)' : 'linear-gradient(90deg,#4ade80,#16a34a)';
    if (!C || C.w !== w) { fill.style.width = w; if (C) C.w = w; }
    if (!C || C.bg !== bg) { fill.style.background = bg; if (C) C.bg = bg; }

    const nwVis = this.state === 'playing' && this.waveState === 'prep';
    if (!C || C.nw !== nwVis) { byId('next-wave-btn').classList.toggle('visible', nwVis); if (C) C.nw = nwVis; }

    // Update wave enemy portrait preview strip
    const wDef = WAVES[this.waveIndex] || WAVES[WAVES.length - 1];
    // Perf (Dec 25 hourly): the preview HTML depends only on the wave definition, so it is built only
    // when that wave object changes (before: Object.entries + map + join every frame, then compared).
    if (C && C.wpDef === wDef && C.wpGroups === wDef.groups) return;
    const counts = {};
    for (const g of wDef.groups) counts[g.type] = (counts[g.type] || 0) + g.count;
    const html = Object.entries(counts).map(([type, cnt]) => {
      const def = EnemyRegistry.get(type);
      return `<span class="wp-item" title="${def.name}"><img src="${def.portrait}" alt="${def.name}" />×${cnt}</span>`;
    }).join('');
    if (C) { C.wpDef = wDef; C.wpGroups = wDef.groups; }
    if (!C || C.wp !== html) { byId('wave-preview').innerHTML = html; if (C) C.wp = html; }
  }

  // Perf (2026-12-30): the wrap size for this frame, read once and shared with projectToScreen.
  // Overlay code (front marker, ghost tag, onboarding arrow, boss pointer) read clientWidth/Height
  // every frame after the label style writes, forcing a layout each time. ?wrapcache=0 = old.
  wrapSize() {
    if (WRAP_CACHE_OFF || PTS_CACHE_OFF) { const o = this._wsO || (this._wsO = { w: 0, h: 0 }); o.w = this.wrap.clientWidth; o.h = this.wrap.clientHeight; return o; }
    if (this._ptsAt !== this._ptsFrame || this._ptsAt === undefined) {
      this._ptsAt = this._ptsFrame; this._ptsW = this.wrap.clientWidth; this._ptsH = this.wrap.clientHeight;
    }
    const o = this._wsO || (this._wsO = { w: 0, h: 0 }); o.w = this._ptsW; o.h = this._ptsH; return o;
  }

  projectToScreen(x, y, z) {
    // Perf: one scratch vector, and the wrap size read once per update instead of per call
    // (each read between style writes forces a layout). ?ptscache=0 = old path.
    if (PTS_CACHE_OFF) {
      const v = new THREE.Vector3(x, y, z).project(this.sceneMgr.camera);
      return { x: (v.x * 0.5 + 0.5) * this.wrap.clientWidth, y: (-v.y * 0.5 + 0.5) * this.wrap.clientHeight, inFront: v.z < 1 };
    }
    if (this._ptsAt !== this._ptsFrame || this._ptsAt === undefined) {
      this._ptsAt = this._ptsFrame; this._ptsW = this.wrap.clientWidth; this._ptsH = this.wrap.clientHeight;
    }
    const v = (this._ptsV || (this._ptsV = new THREE.Vector3())).set(x, y, z).project(this.sceneMgr.camera);
    // Perf: one reused result object instead of a new {x,y,inFront} per label per frame.
    // Every caller reads it at once and keeps nothing. ?ptsobj=0 = new object each call.
    const o = PTS_OBJ_OFF ? {} : (this._ptsO || (this._ptsO = { x: 0, y: 0, inFront: false }));
    o.x = (v.x * 0.5 + 0.5) * this._ptsW;
    o.y = (-v.y * 0.5 + 0.5) * this._ptsH;
    o.inFront = v.z < 1;
    return o;
  }

  showEndOverlay(win) {
    if (this.state !== 'victory' && this.state !== 'defeat') this.audio.endJingle(win);
    this.state = win ? 'victory' : 'defeat';
    document.getElementById('end-title').textContent = win ? 'ניצחון מוחץ!' : 'הטירה נפלה';
    document.getElementById('end-badge').textContent = win ? '🏆' : '💥';
    document.getElementById('end-subtitle').textContent = win ? 'בלמת את כל הגלים!' : 'נסה לבנות מגדלי קרח ומרגמות גם בעמק.';
    document.getElementById('stat-wave').textContent = String(this.waveIndex + 1);
    document.getElementById('stat-kills').textContent = String(this.totalKills);
    document.getElementById('stat-gold').textContent = String(this.totalGold);
    document.getElementById('endless-btn').style.display = win ? 'block' : 'none';
    document.getElementById('end-overlay').classList.remove('hidden');
    // Daily result (stars, best, streak, share): only for the first end of a day run, not endless
    if (!this.endlessMode && typeof DailyResult !== 'undefined') { try { DailyResult.show(this, win); } catch (_) {} }
    try {
      const prev = Number(localStorage.getItem(GameConfig.BEST_KEY) || 0);
      if (this.waveIndex + 1 > prev) localStorage.setItem(GameConfig.BEST_KEY, String(this.waveIndex + 1));
    } catch (_) {}
  }

  update(dt) {
    // Towers built before the KayKit tower files finished loading get rebuilt once, as soon as they are in
    if (!this.kkTowersReady && typeof ModelLibrary !== 'undefined') {
      const names = ['kk_tower_base_blue', 'kk_tower_base_red', 'kk_tower_base_yellow', 'kk_tower_catapult_blue', 'kk_barracks_blue', 'kn_crystal_large', 'kn_weapon_ballista', 'kn_weapon_cannon', 'kk_prop_crate_long_A', 'kk_flag_red', 'kk_flag_yellow'];
      const es = names.map(n => ModelLibrary.cache.get(n));
      if (es.every(e => e && (e.scene || e.failed))) { this.kkTowersReady = true; this.pads.forEach(p => this.rebuildPadMesh(p)); }
    }
    this.globalTime += dt;
    this._ptsFrame = (this._ptsFrame || 0) + 1;
    if (this.worldMap && this.worldMap.updateCourtyard) this.worldMap.updateCourtyard(this.globalTime);
    if (this.worldMap && this.worldMap.updateClouds) this.worldMap.updateClouds(this.globalTime);
    if (typeof PENNANT !== 'undefined') PENNANT.uTime.value = this.globalTime;
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) document.getElementById('wave-banner').classList.remove('show');
    }
    if (this.hintTimer > 0 && this.state === 'playing') {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) document.getElementById('hint-pill').classList.add('hidden');
    }

    if (this.state !== 'playing') {
      // Animate title parade nicely
      if (this.state === 'title') {
        for (const e of this.enemies) {
          e.wobble += dt * 7;
          e.dist = (e.dist + e.speed * dt * 0.5) % (this.worldMap.totalLen * 0.85);
          const p = this.worldMap.sampleCurve(e.dist, e.lane);
          e.mesh.position.set(p.x, p.y + Math.abs(Math.sin(e.wobble)) * 0.14, p.z);
          e.mesh.rotation.y = p.yaw;
          if (e.parts.legL) {
            e.parts.legL.rotation.x = Math.sin(e.wobble) * 0.55;
            e.parts.legR.rotation.x = -Math.sin(e.wobble) * 0.55;
          }
        }
      }
      this.sceneMgr.updateCamera(dt, this.king.x, this.king.y, this.king.z, this.state === 'title');
      if (this.state === 'title') this.minimap.render(this.king, this.enemies, this.pads);
      return;
    }

    this.abilities.update(dt);

    // --- 1. FREE-ROAM KING MOVEMENT ACROSS ENTIRE 3x MAP ---
    const mv = this.input.getMoveVector(this.king);
    const sprinting = this.king.sprinting || this.input.keys['ShiftLeft'] || this.input.keys['ShiftRight'];
    const speed = GameConfig.KING_BASE_SPEED * (sprinting ? GameConfig.KING_SPRINT_MULT : 1);
    const clamped = this.worldMap.clampWalkable(this.king.x + mv.x * speed * dt, this.king.z + mv.z * speed * dt);
    this.king.x = clamped.x;
    this.king.z = clamped.z;
    this.king.y = this.worldMap.getHeightAt(this.king.x, this.king.z);

    const moving = Math.hypot(mv.x, mv.z) > 0.08;
    if (moving) {
      this.king.facing = Math.atan2(mv.x, mv.z);
      this.king.walkPhase += dt * (sprinting ? 18 : 12);
    }
    const kingAnimated = !!this.king.anim;
    this.king.mesh.position.set(this.king.x, this.king.y + (moving && !kingAnimated ? Math.abs(Math.sin(this.king.walkPhase)) * 0.2 : 0), this.king.z);
    this.king.mesh.rotation.y = this.king.facing;
    this.king.cape.rotation.x = moving ? 0.45 + Math.sin(this.king.walkPhase) * 0.16 : 0.22;

    // King auto-fire crossbow
    this.king.shootCd -= dt;
    this.king.recoil = Math.max(0, this.king.recoil - dt * 5);
    const kTarget = this.findNearestEnemy(this.king.x, this.king.z, GameConfig.KING_BASE_RANGE + this.castleLevel * 2, false);
    let kingShot = false;
    if (kTarget && !moving && this.king.anim) this.king.facing = Math.atan2(kTarget.x - this.king.x, kTarget.z - this.king.z); // turn to aim
    if (kTarget && this.king.shootCd <= 0) {
      kingShot = true;
      this.king.shootCd = GameConfig.KING_FIRE_RATE;
      this.king.recoil = 0.25;
      this.spawnProjectile({
        kind: 'bolt', x: this.king.x, y: this.king.y + 1.35, z: this.king.z,
        target: kTarget, speed: 42, dmg: GameConfig.KING_DMG + this.castleLevel * 4,
        colorMat: this.lib.mat.arrowWhite
      });
      this.audio.shoot(false);
    }
    this.king.xbow.position.z = 0.4 - this.king.recoil * 0.4;
    if (this.king.updateAnim) this.king.updateAnim(dt, moving, sprinting, kingShot);

    // --- 2. BUILD PADS (Walk on pad to auto-pay & build/upgrade!) ---
    this.payTickTimer -= dt;
    this.holoT = (this.holoT || 0) + dt;
    const holoA = 0.42 + 0.12 * Math.sin(this.holoT * 2.4);
    for (const pad of this.pads) {
      if (pad.holoMesh) {
        // ghost rises with payment progress so the player sees the tower "forming"
        const cost = pad.costs[0] || 1;
        const k = 0.35 + 0.65 * Math.min(1, pad.paid / cost);
        pad.holoMesh.position.y = 0.15 + 0.12 * Math.sin(this.holoT * 1.7 + pad.x);
        pad.holoMesh.userData.holoMats.forEach(x => { x.opacity = holoA + 0.25 * (k - 0.35); });
        pad.holoMesh.scale.copy(pad.holoMesh.userData.baseScale).multiplyScalar(0.62 * (0.85 + 0.15 * k));
      }
      pad.cooldown = Math.max(0, pad.cooldown - dt);
      pad.recoil = Math.max(0, pad.recoil - dt * 3);

      if (pad.level < pad.maxLevel) {
        const cost = pad.costs[pad.level];
        const remain = cost - pad.paid;
        const dKing = Math.hypot(this.king.x - pad.x, this.king.z - pad.z);
        if (dKing < 3.4 && this.coins > 0 && remain > 0 && this.payTickTimer <= 0) {
          const pay = Math.min(this.coins, remain, Math.max(2, Math.ceil(cost * 0.16)));
          this.coins -= pay;
          pad.paid += pay;
          this.payTickTimer = 0.08;
          this.audio.payTick();
          if (pad.paid >= cost) {
            pad.paid = 0;
            pad.level += 1;
            if (pad.type === 'castle_upgrade') {
              this.castleLevel += 1;
              this.castleMaxHp += 80;
              this.castleHp = Math.min(this.castleMaxHp, this.castleHp + 80);
              this.showBanner(`הטירה שודרגה לרמה ${this.castleLevel}!`);
            }
            this.rebuildPadMesh(pad);
            this.spawnParticles(pad.x, pad.y + 1.2, pad.z, '#fde047', 14, 8);
            this.audio.build(pad.level > 1);
          }
        }

        const affordable = this.coins >= (cost - pad.paid);
        const prog = pad.paid / cost;
        if (pad.level === 0) {
          const key = `${cost - pad.paid}-${affordable}-${Math.round(prog * 20)}`;
          if (key !== pad.lastKey) {
            pad.lastKey = key;
            TextureLibrary.drawPadTexture(pad, cost - pad.paid, affordable, prog);
          }
          padBadgeHide(pad);
        } else {
          const sc = this.projectToScreen(pad.x, pad.y + 5.4, pad.z);
          if (sc.inFront) {
            // Perf: touch the DOM only when a value changes (same strings as before)
            const bs = pad._badgeState || (pad._badgeState = {});
            const el = pad.badgeEl;
            if (bs.display !== 'inline-flex') { el.style.display = 'inline-flex'; bs.display = 'inline-flex'; }
            const left = `${sc.x}px`, top = `${sc.y}px`;
            if (bs.left !== left) { el.style.left = left; bs.left = left; }
            if (bs.top !== top) { el.style.top = top; bs.top = top; }
            if (bs.aff !== affordable) { el.classList.toggle('affordable', affordable); bs.aff = affordable; }
            const html = `<span class="mini-coin"></span>${cost - pad.paid} ▲${pad.level + 1}${prog > 0 ? `<span class="pad-prog"><i style="width:${prog * 100}%"></i></span>` : ''}`;
            if (bs.html !== html) { el.innerHTML = html; bs.html = html; }
          } else {
            padBadgeHide(pad);
          }
        }
      } else {
        padBadgeHide(pad);
      }

      if (pad.level > 0 && pad.stunT > 0) {
        // Stunned by the boss stomp: the tower wobbles and doesn't fire
        pad.stunT -= dt;
        if (pad.structMesh) pad.structMesh.rotation.z = pad.stunT > 0 ? Math.sin(this.globalTime * 26) * 0.06 * Math.min(1, pad.stunT) : 0;
        if (pad.stunT <= 0 && pad.stunEl) pad.stunEl.style.display = 'none';
        else if (pad.stunEl) { const sc = this.projectToScreen(pad.x, (pad.y || 0) + 7, pad.z); pad.stunEl.style.left = `${sc.x}px`; pad.stunEl.style.top = `${sc.y}px`; }
      } else if (pad.level > 0) {
        // One reused context per engine (was 1 object + 3 closures per built tower per frame); ?towerctx=0 = old
        let tctx = this._towerCtx;
        if (!tctx || GameEngine._towerCtxOff) {
          tctx = {
            lib: this.lib, audio: this.audio, globalTime: this.globalTime,
            allies: this.allies,
            findNearestEnemy: (x, z, r, p) => this.findNearestEnemy(x, z, r, p),
            spawnProjectile: sp => this.spawnProjectile(sp),
            spawnAlly: pd => this.spawnAlly(pd)
          };
          if (!GameEngine._towerCtxOff) this._towerCtx = tctx;
        } else {
          tctx.lib = this.lib; tctx.audio = this.audio;
          tctx.globalTime = this.globalTime; tctx.allies = this.allies;
        }
        TowerRegistry.get(pad.type).updateBehavior(pad, dt, tctx);
      }
    }

    this.updateRangeRing(dt);

    // --- 3. WAVES & SPAWNING ---
    if (this.waveState === 'prep') {
      this.prepTimer -= dt;
      if (this.prepTimer <= 0) this.startNextWave(false);
    } else if (this.waveState === 'active') {
      if (this.spawnQueue.length > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const next = this.spawnQueue.shift();
          this.spawnEnemy(next.type);
          this.spawnTimer = next.interval;
        }
      } else if (this.enemies.every(e => e.dead)) {
        if (!this.endlessMode && this.waveIndex + 1 >= WAVES.length) {
          this.showEndOverlay(true);
          return;
        }
        this.waveIndex += 1;
        this.waveState = 'prep';
        this.prepTimer = 6.5;
        const clearBonus = Economy.bonus(25 + this.waveIndex * 8, GameConfig.ECONOMY.WAVE_CLEAR_BONUS_MULT);
        this.coins += clearBonus; this.totalGold += clearBonus;
        this.showBanner(`גל הושלם! +${clearBonus} זהב`);
      }
    }

    // --- 4. ENEMIES (Articulated animation + road march + sapper boom) ---
    const barricade = this.pads.find(p => p.type === 'barricade' && p.level > 0);
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        e.origMats.forEach(om => { om.mesh.material = e.hitFlash > 0 ? (om.flash || this.lib.mat.flashWhite) : om.mat; });
      }
      let slowMult = e.slowTimer > 0 ? 0.52 : 1;
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.freezeTimer > 0) { e.freezeTimer -= dt; slowMult = 0; }
      if (e.def.isBoss && slowMult > 0) this.updateBossStomp(e, dt);

      e.dist += e.speed * slowMult * dt;
      const p = this.worldMap.sampleCurve(e.dist, e.lane, e.road);
      e.x = p.x; e.y = p.y; e.z = p.z;
      e.wobble += dt * e.speed * slowMult * 2.4;

      e.mesh.position.set(p.x, p.y + (e.anim ? 0 : Math.abs(Math.sin(e.wobble)) * 0.14), p.z);
      e.mesh.rotation.y = p.yaw;
      if (e.anim) {
        const a = e.anim;
        a.walk.timeScale = (e.speed * slowMult) / (a.stride || 4.1);
        if (a.hitT > 0) { a.hitT -= dt; if (a.hitT <= 0.12 && !a.hitFading) { a.hit.fadeOut(0.12); a.hitFading = true; } }
        a.mixer.update(slowMult === 0 ? 0 : dt);
      }

      // Articulated limb stride
      if (e.parts.legL) {
        const s = Math.sin(e.wobble) * 0.62;
        e.parts.legL.rotation.x = s;
        e.parts.legR.rotation.x = -s;
        e.parts.armL.rotation.x = -s * 0.6;
        e.parts.armR.rotation.x = s * 0.6;
      }
      if (e.parts.fuse) {
        const fs = 0.8 + Math.sin(this.globalTime * 28 + e.wobble) * 0.45;
        e.parts.fuse.scale.setScalar(fs);
      }

      // Optional barricade pushback
      if (barricade && !e.air && Math.hypot(e.x - barricade.x, e.z - barricade.z) < 2.8) {
        e.dist -= e.speed * 0.62 * dt;
      }

      // Reached Castle!
      if (p.u >= 0.99) {
        this.castleHp -= e.dmg;
        const lk = this.leak || (this.leak = {}); lk[e.type] = (lk[e.type] || 0) + e.dmg;   // js/79: who got through
        this.sceneMgr.shake = Math.min(1.6, e.def.explodeOnHitCastle ? 1.5 : 0.7);
        if (e.def.explodeOnHitCastle) {
          this.spawnParticles(e.x, e.y + 1.2, e.z, '#fb923c', 18, 12);
          this.audio.boom();
        } else {
          this.audio.castleHit();
        }
        e.dead = true;
        this.entityLayer.remove(e.mesh);
        if (e.bar) e.bar.remove();
        if (this.castleHp <= 0) { this.castleHp = 0; this.showEndOverlay(false); return; }
        continue;
      }

      // Enemy HP bar projection
      if (e.bar && (e.def.isBoss || e.hp < e.maxHp)) {
        const sc = this.projectToScreen(e.x, e.y + (e.def.isBoss ? 4.2 : 2.1) * (GameConfig.ENEMY_VISUAL_SCALE || 1), e.z);
        if (HP_BAR_CACHE) {
          // Same strings as before, written only when they change (perf, M: HP bars).
          const c = e._barC || (e._barC = { l: null, t: null, w: null });
          if (sc.inFront) {
            if (e.bar.style.display !== 'block') e.bar.style.display = 'block';
            const l = `${sc.x}px`, tp = `${sc.y}px`, w = `${Math.max(0, (e.hp / e.maxHp) * 100)}%`;
            if (c.l !== l) { e.bar.style.left = l; c.l = l; }
            if (c.t !== tp) { e.bar.style.top = tp; c.t = tp; }
            if (c.w !== w) { e.bar.firstElementChild.style.width = w; c.w = w; }
          } else if (e.bar.style.display !== 'none') e.bar.style.display = 'none';
        } else if (sc.inFront) {
          e.bar.style.display = 'block';
          e.bar.style.left = `${sc.x}px`;
          e.bar.style.top = `${sc.y}px`;
          e.bar.firstElementChild.style.width = `${Math.max(0, (e.hp / e.maxHp) * 100)}%`;
        } else e.bar.style.display = 'none';
      }
    }
    // Perf: drop dead enemies only in frames where some died, instead of a new list every frame. ?enfilt=0 = old.
    if (GameEngine.EN_FILT === undefined) GameEngine.EN_FILT = typeof location === 'undefined' || new URLSearchParams(location.search).get('enfilt') !== '0';
    let enDead = !GameEngine.EN_FILT;
    for (let i = 0, en = this.enemies; i < en.length && !enDead; i++) if (en[i].dead) enDead = true;
    if (enDead) this.enemies = this.enemies.filter(e => !e.dead);
    this.updateCorpses(dt);

    // --- 5. ALLIES ---
    for (const a of this.allies) {
      a.atkCd = Math.max(0, a.atkCd - dt);
      const t = this.findNearestEnemy(a.x, a.z, 18, true);
      if (t) {
        const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz);
        if (d > 1.8) {
          a.x += (dx / d) * 6.5 * dt;
          a.z += (dz / d) * 6.5 * dt;
        } else if (a.atkCd <= 0) {
          a.atkCd = 0.7;
          this.damageEnemy(t, a.dmg || 16, a.slow || 0);
        }
        a.y = this.worldMap.getHeightAt(a.x, a.z);
        a.mesh.position.set(a.x, a.y, a.z);
        a.mesh.rotation.y = Math.atan2(dx, dz);
      }
    }

    // --- 6. PROJECTILES ---
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.curShot = this.projectiles[i];     // js/78 reads which shot is landing
      if (pr.kind === 'bomb' || pr.kind === 'boulder') {
        pr.t += dt / pr.duration;
        const u = Math.min(1, pr.t);
        const tt = u * pr.duration; // time since launch: x = x0 + v t, y = y0 + vy t - g t^2 / 2
        const px = pr.startX + pr.vx * tt, pz = pr.startZ + pr.vz * tt;
        const py = pr.startY + pr.vy * tt - 0.5 * pr.g * tt * tt;
        pr.mesh.position.set(px, py, pz);
        pr.mesh.rotation.x += dt * 5; pr.mesh.rotation.z += dt * 3; // tumbling in flight
        if (u >= 1) {
          this.spawnParticles(pr.targetX, pr.targetY + 0.6, pr.targetZ, '#fb923c', 14, 10);
          this.audio.boom();
          this.splashDamage(pr.targetX, pr.targetZ, pr.splash, pr.dmg);
          this.releaseProjMesh(pr.mesh);
          this.projectiles.splice(i, 1);
        }
      } else {
        if (!pr.target || pr.target.dead) {
          this.releaseProjMesh(pr.mesh); this.projectiles.splice(i, 1); continue;
        }
        const tx = pr.target.x, ty = pr.target.y + 1.0, tz = pr.target.z;
        const dx = tx - pr.x, dy = ty - pr.y, dz = tz - pr.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < pr.speed * dt + 0.9) {
          if (pr.kind === 'frost') {
            this.spawnParticles(tx, ty, tz, '#38bdf8', 9, 6);
            this.splashDamage(tx, tz, pr.splash, pr.dmg, pr.slowDur);
          } else if (pr.kind === 'cannonball') {
            this.spawnParticles(tx, ty, tz, '#f97316', 12, 9);
            this.splashDamage(tx, tz, pr.splash, pr.dmg);
          } else if (pr.kind === 'arcane') {
            this.spawnParticles(tx, ty, tz, '#a3ff1a', 10, 7);
            this.damageEnemy(pr.target, pr.dmg);
            let chained = 0;
            for (const e of this.enemies) {
              if (e === pr.target || e.dead || chained >= (pr.chains || 1)) continue;
              if (Math.hypot(e.x - tx, e.z - tz) <= 9.5) {
                this.spawnParticles(e.x, e.y + 1.0, e.z, '#d9ff80', 5, 4);
                this.damageEnemy(e, Math.round(pr.dmg * 0.65));
                chained += 1;
              }
            }
          } else {
            this.damageEnemy(pr.target, pr.dmg);
          }
          this.releaseProjMesh(pr.mesh);
          this.projectiles.splice(i, 1);
        } else {
          pr.x += (dx / dist) * pr.speed * dt;
          pr.y += (dy / dist) * pr.speed * dt;
          pr.z += (dz / dist) * pr.speed * dt;
          if ((pr.kind === 'bolt' || pr.kind === 'cannonball') && GameConfig.GRAVITY) {
            // Real gravity (2026-12-23): seen from the target, a shot that reaches it in time T under gravity g
            // rises above the straight line by g t (T - t) / 2 (zero at launch and at impact, apex g T^2 / 8).
            // T = time flown + time still to go along the line, so hit timing and damage are unchanged; the
            // bolt or ball points along its true velocity, nose up on the way out and nose down at the end.
            pr.age = (pr.age || 0) + dt;
            const left = Math.max(0, dist - pr.speed * dt) / pr.speed, g = GameConfig.GRAVITY;
            const lift = 0.5 * g * pr.age * left;
            pr.mesh.position.set(pr.x, pr.y + lift, pr.z);
            if (pr.kind === 'bolt') {
              const vUp = 0.5 * g * (left - pr.age); // d(lift)/dt along the flight
              pr.mesh.lookAt(pr.x + dx / dist, pr.y + lift + dy / dist + vUp / pr.speed, pr.z + dz / dist);
            } else pr.mesh.rotation.x += dt * 6; // cannonball spins in flight
          } else {
            pr.mesh.position.set(pr.x, pr.y, pr.z);
            pr.mesh.lookAt(tx, ty, tz);
          }
        }
      }
    }

    this.curShot = null;

    // --- 7. COINS (Auto magnet across generous radius) ---
    for (let i = this.coinDrops.length - 1; i >= 0; i--) {
      const c = this.coinDrops[i];
      c.age += dt;
      c.vy -= 18 * dt;
      c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
      const gy = this.worldMap.getHeightAt(c.x, c.z) + 0.45;
      if (c.y < gy) { c.y = gy; c.vy *= -0.35; c.vx *= 0.8; c.vz *= 0.8; }

      const dk = Math.hypot(this.king.x - c.x, this.king.z - c.z);
      if (dk < 14 || c.age > 2.6) {
        c.x += (this.king.x - c.x) * Math.min(1, dt * 8);
        c.z += (this.king.z - c.z) * Math.min(1, dt * 8);
        c.y += (this.king.y + 1.0 - c.y) * Math.min(1, dt * 8);
      }
      c.mesh.position.set(c.x, c.y, c.z);
      c.mesh.rotation.y += dt * 4;
      if (dk < 2.2 || c.age > 3.6) {
        this.coins += c.val; this.totalGold += c.val;
        this.audio.coin();
        this.entityLayer.remove(c.mesh);
        this.coinDrops.splice(i, 1);
      }
    }

    // --- 8. PARTICLES & FLOATS ---
    this.fx.update(dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 14 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life * 1.5));
      if (pt.life <= 0) { this.releaseSpark(pt.mesh); this.particles.splice(i, 1); }
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt; f.y += dt * 2.2;
      const sc = this.projectToScreen(f.x, f.y, f.z);
      f.el.style.left = `${sc.x}px`; f.el.style.top = `${sc.y}px`;
      f.el.style.opacity = String(Math.max(0, f.life / f.maxLife));
      if (f.life <= 0) {
        if (GameEngine.FLOAT_POOL && this._floatPool && this._floatPool.length < 64) { f.el.style.display = 'none'; this._floatPool.push(f.el); }
        else f.el.remove();
        this.floats.splice(i, 1);
      }
    }

    this.sceneMgr.updateCamera(dt, this.king.x, this.king.y, this.king.z, false);
    this.minimap.render(this.king, this.enemies, this.pads);
    this.input.drawJoystick();
    this.updateHud();
  }

  // Returns true while the key-art loading screen is up. Hides once every model loaded (or failed),
  // after at least 1.2 s, or after 12 s at most. Headless tools (navigator.webdriver) skip it.
  updateLoadingScreen(ts) {
    if (this.loadingDone) return false;
    const el = document.getElementById('loading-screen');
    if (!el || navigator.webdriver) { if (el) el.remove(); this.loadingDone = true; return false; }
    if (this.loadingT0 == null) this.loadingT0 = ts;
    const t = (ts - this.loadingT0) / 1000;
    const p = typeof ModelLibrary !== 'undefined' ? ModelLibrary.progress() : 1;
    document.getElementById('loading-fill').style.width = Math.round(4 + 96 * Math.min(p, t / 1.5)) + '%';
    if ((p >= 1 && t >= 1.5) || t >= 12) {
      this.loadingDone = true; this.lastFrame = null;
      el.classList.add('done'); setTimeout(() => el.remove(), 700);
      return false;
    }
    return true;
  }

  loop(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - (this.lastFrame || ts)) / 1000));
    this.lastFrame = ts;
    // Loading screen: the battle waits (no game time passes) until the 3D models are in.
    if (this.updateLoadingScreen(ts)) { this.sceneMgr.render(dt); requestAnimationFrame(n => this.loop(n)); return; }
    this.update(dt);
    this.sceneMgr.render(dt);
    requestAnimationFrame(nextTs => this.loop(nextTs));
  }
}
GameEngine._towerCtxOff = /[?&]towerctx=0\b/.test(location.search);

// Bootstrap
GameEngine.SPARK_POOL = !/[?&]sparkpool=0/.test(location.search);

try {
  new GameEngine();
} catch (err) {
  console.error(err);
  document.getElementById('webgl-fallback').style.display = 'flex';
}
