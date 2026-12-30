// =========================================================================
// 76. IN THE HAND (2026-12-29): three small things a phone player feels in every battle.
// - Speed: ×1 / ×2 button (key F). The same battle, twice as fast: each frame plays two normal game steps, so
//   nothing in the rules changes. Remembered on the device. `?speed=0` = no button.
// - Vibration on the meteor's hit, the giant's stomp and fall, a hit on the castle, a finished tower and the end.
//   Android browsers only (Safari has no vibration); switch in the pause screen. `?buzz=0` = off.
// - Front marker: when no enemy is on screen, an arrow at the edge points to the one closest to the castle, red when
//   he is near it. The camera follows only the king, so this is how you know where the fight is. `?front=0` = off.
// - Phone HUD: camera, enemy guide and damage-number buttons move into the pause screen, so the top of a small screen
//   shows only what a battle needs. `?slimhud=0` = off.
// Loads last: the speed step must wrap everything else.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined') return;
  const P = GameEngine.prototype, q = k => new RegExp('[?&]' + k + '=0\\b').test(location.search);
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (_) { return d; } }, set = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };

  // ---- vibration ----
  const canBuzz = !q('buzz') && typeof navigator.vibrate === 'function';
  let buzzOn = get('kingshot_buzz', '1') === '1', lastBuzz = 0;
  const buzz = (pat, min = 0) => { if (!canBuzz || !buzzOn) return; const t = performance.now(); if (t - lastBuzz < min) return; lastBuzz = t; try { navigator.vibrate(pat); } catch (_) {} };
  if (canBuzz) {
    const boom = FX.prototype.explosion; FX.prototype.explosion = function () { buzz([35, 20, 25]); return boom.apply(this, arguments); };
    const stomp = P.updateBossStomp; P.updateBossStomp = function (e) { const w = e.windT > 0, r = stomp.apply(this, arguments); if (w && !(e.windT > 0)) buzz([60, 30, 40]); return r; };
    const dmg = P.damageEnemy; P.damageEnemy = function (e) { const was = e.dead, r = dmg.apply(this, arguments); if (!was && e.dead && e.def && e.def.isBoss) buzz([50, 40, 90]); return r; };
    const built = P.rebuildPadMesh; P.rebuildPadMesh = function (p) { const r = built.apply(this, arguments); if (this.state === 'playing' && p.level > 0 && p._bz !== p.level && this.globalTime > 1) buzz(18); p._bz = p.level; return r; };
    const end = P.showEndOverlay; P.showEndOverlay = function (win) { buzz(win ? [40, 60, 40, 60, 140] : [200]); return end.apply(this, arguments); };
    const btn = document.createElement('button'), at = document.getElementById('restart-pause-btn');
    btn.type = 'button'; btn.className = 'ke-link'; const label = () => { btn.textContent = buzzOn ? '📳 רטט: פועל' : '📴 רטט: כבוי'; }; label();
    btn.addEventListener('click', () => { buzzOn = !buzzOn; set('kingshot_buzz', buzzOn ? '1' : '0'); label(); buzz(30); });
    if (at) at.parentNode.insertBefore(btn, at.nextSibling);
  }

  // ---- phone HUD ----
  const slim = () => {
    const at = document.getElementById('restart-pause-btn'), row = document.createElement('div'); row.className = 'pause-tools';
    [['cam-btn', 'מצלמה'], ['bestiary-btn', 'אויבים ומגדלים'], ['dmg-btn', 'מספרי נזק']].forEach(([id, txt]) => {
      const el = document.getElementById(id); if (!el || !at) return;
      const w = document.createElement('label'); w.append(el, txt); row.appendChild(w);
    });
    if (at) at.parentNode.insertBefore(row, at.nextSibling);
  };
  if (!q('slimhud')) {                                       // also when a phone that was held sideways is turned upright
    let done = false; const go = () => { if (!done && window.innerWidth <= 640) { done = true; slim(); } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();   // js/18 adds its button then too
    window.addEventListener('resize', go);
  }

  // ---- front marker ----
  const mark = q('front') ? null : document.createElement('div');
  if (mark) { mark.id = 'front-marker'; mark.innerHTML = '<i></i><b></b>'; mark.style.display = 'none'; document.getElementById('game-wrap').appendChild(mark); }
  let mKey = '', mSeen = 0;
  function front(eng, dt) {
    let lead = null, n = 0, seen = false;
    const W = eng.wrap.clientWidth, H = eng.wrap.clientHeight;
    if (eng.state === 'playing' && eng.waveState === 'active') for (const e of eng.enemies) {
      if (e.dead) continue; n++;
      if (!seen) { const s = eng.projectToScreen(e.x, e.y + 1, e.z); if (s.inFront && s.x > 10 && s.x < W - 10 && s.y > 90 && s.y < H - 90) seen = true; }
      if (!lead || e.dist > lead.dist) lead = e;
    }
    mSeen = seen ? 0 : mSeen + dt;
    if (!lead || seen || mSeen < 0.4) { if (mKey) { mark.style.display = 'none'; mKey = ''; } return; }
    const s = eng.projectToScreen(lead.x, lead.y + 1, lead.z), k = s.inFront ? 1 : -1, a = Math.atan2((s.y - H / 2) * k, (s.x - W / 2) * k);
    const rx = W / 2 - 40, c = Math.cos(a), d = Math.sin(a), ry = H / 2 - (d < 0 ? 215 : 170), f = Math.min(rx / Math.max(0.001, Math.abs(c)), ry / Math.max(0.001, Math.abs(d)));
    const near = lead.dist / eng.worldMap.totalLen > 0.7, x = Math.round(W / 2 + c * f), y = Math.round(H / 2 + d * f), key = `${x},${y},${n},${near}`;
    if (key === mKey) return; if (!mKey) mark.style.display = ''; mKey = key;
    mark.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
    mark.classList.toggle('near', near); mark.firstChild.style.transform = `rotate(${Math.round(a * 180 / Math.PI)}deg)`; mark.lastChild.textContent = n;
  }

  // ---- speed ----
  const speedOn = !q('speed'); let speed = speedOn && get('kingshot_speed', '1') === '2' ? 2 : 1, sBtn = null;
  const setSpeed = v => { speed = v; set('kingshot_speed', String(v)); if (sBtn) { sBtn.textContent = `×${v}`; sBtn.classList.toggle('active', v === 2); } };
  if (speedOn) {
    const sprint = document.getElementById('sprint-btn');
    sBtn = document.createElement('button'); sBtn.id = 'speed-btn'; sBtn.type = 'button'; sBtn.className = 'icon-btn'; sBtn.title = 'מהירות המשחק (F)';
    const mute = document.getElementById('mute-btn'); if (mute) mute.parentNode.insertBefore(sBtn, mute); else if (sprint) sprint.parentNode.appendChild(sBtn);
    sBtn.addEventListener('click', () => setSpeed(speed === 1 ? 2 : 1)); setSpeed(speed);
    window.addEventListener('keydown', e => { if (e.code === 'KeyF' && !(e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) setSpeed(speed === 1 ? 2 : 1); });
  }
  const baseUpdate = P.update;
  P.update = function (dt) {
    const hp = this.castleHp, r = baseUpdate.apply(this, arguments);
    // tools step the game themselves (navigator.webdriver): always normal speed there
    if (speed === 2 && this.state === 'playing' && !navigator.webdriver) baseUpdate.apply(this, arguments);
    if (this.state === 'playing' && this.castleHp < hp) buzz(45, 250);
    if (mark) front(this, dt);
    return r;
  };
})();
