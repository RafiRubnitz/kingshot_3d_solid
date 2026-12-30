// 32. POWER PREVIEW (Milestone 6 "DPS preview") — when the king stands at a tower pad, a small card under the
// range ring shows what the next purchase gives: damage per second (counting splash/chain targets) and how many
// metres of road the tower covers, current → next, plus the tower's special (splash, chain, slow).
// Lets a good player compare pads and pick the best value; nothing is decided for them. UI only, no game numbers.
// `?power=0` turns it off.
(function () {
  if (typeof GameEngine === 'undefined' || typeof TOWER_STATS === 'undefined') return;
  if (/[?&]power=0/.test(location.search)) return;
  const P = GameEngine.prototype;
  const orig = P.updateRangeRing;
  if (typeof orig !== 'function') return;
  const css = `
#power-card{position:absolute;z-index:12;pointer-events:none;direction:rtl;transform:translate(-50%,0);opacity:0;
 background:linear-gradient(180deg,rgba(24,30,44,.9),rgba(12,16,26,.92));border:1.5px solid #67e8f9;border-radius:11px;
 padding:4px 9px 5px;color:#e0f7fb;font:700 12px/1.35 system-ui,sans-serif;white-space:nowrap;box-shadow:0 6px 16px rgba(0,0,0,.4)}
#power-card .pc-t{color:#a5f3fc;font-size:11px;opacity:.95}
#power-card .pc-r{display:flex;gap:9px;justify-content:center;font-size:13px}
#power-card .pc-r b{color:#fff}
#power-card .pc-up{color:#86efac}
#power-card .pc-x{font-size:11px;color:#fde68a}
@media (max-width:700px){#power-card{font-size:11px;padding:3px 7px 4px}#power-card .pc-r{font-size:12px}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  let card = null;
  function ensureCard() {
    if (card) return card;
    card = document.createElement('div'); card.id = 'power-card';
    (document.getElementById('game-container') || document.body).appendChild(card);
    return card;
  }
  function targets(type, level) {
    const S = TOWER_STATS[type], st = k => towerStat(type, k, level);
    if (S.splash) return Math.min(GameConfig.DIFFICULTY.SPLASH_MAX_TARGETS, 1 + 0.5 * st('splash'));
    if (S.chains) return 1 + 0.65 * Math.round(st('chains'));
    return 1;
  }
  function dps(type, level) {
    if (level <= 0) return 0;
    return towerStat(type, 'dmg', level) / towerStat(type, 'rate', level) * targets(type, level);
  }
  function roadMetres(eng, pad, range) {
    const wm = eng.worldMap, rs = wm.roadSamples;
    if (!rs || !rs.length || range <= 0) return 0;
    let n = 0;
    for (const p of rs) if (Math.hypot(p.x - pad.x, p.z - pad.z) <= range) n++;
    return n / rs.length * (wm.totalLen || 0);
  }
  function special(type, level) {
    const S = TOWER_STATS[type], st = k => towerStat(type, k, level);
    if (type === 'frost') return `❄ האטה ${st('slow').toFixed(1)} ש׳`;
    if (S.chains) return `⚡ קופץ ל־${Math.round(st('chains')) + 1} אויבים`;
    if (S.splash) return `💥 פגיעת אזור ${st('splash').toFixed(1)} מ׳`;
    return '';
  }
  const arrow = (a, b, unit) => a > 0 && b !== a ? `${Math.round(a)}${unit} ← <span class="pc-up">${Math.round(b)}${unit}</span>` : `${Math.round(b)}${unit}`;
  P.updateRangeRing = function (dt) {
    const r = orig.apply(this, arguments);
    const R = this.rangeRing, c = ensureCard();
    const show = R && R.g.visible && R.pad && R.a > 0.01 && this.state !== 'victory' && this.state !== 'defeat';
    if (!show) { if (PC_CACHE) setCard(c, 'opacity', '0'); else if (c.style.opacity !== '0') c.style.opacity = '0'; return r; }
    const pad = R.pad;
    const max = pad.level >= pad.maxLevel;
    const lvN = max ? pad.level : pad.level + 1;
    const way = typeof TowerPaths !== 'undefined' ? TowerPaths.of(pad) : null, key = pad.id + ':' + pad.level + ':' + (pad.path || '');
    if (c.dataset.key !== key) {
      c.dataset.key = key;
      const name = pad.label || pad.type;
      const head = way ? `${name} · ${way.icon} ${way.name}` : max ? `${name} · רמה מקסימלית` : pad.level === 0 ? `${name} · בנייה` : `${name} · רמה ${pad.level} ← ${lvN}`;
      const d0 = max ? 0 : dps(pad.type, pad.level), d1 = dps(pad.type, lvN);
      const m0 = max || pad.level === 0 ? 0 : roadMetres(this, pad, towerStat(pad.type, 'range', pad.level));
      const m1 = roadMetres(this, pad, towerStat(pad.type, 'range', lvN));
      const sp = way ? way.desc : special(pad.type, lvN);
      c.innerHTML = `<div class="pc-t">${head}</div>` +
        `<div class="pc-r"><span>⚔ <b>${arrow(d0, d1, '')}</b> נזק/ש׳</span><span>🛣 <b>${arrow(m0, m1, '')}</b> מ׳ דרך</span></div>` +
        (sp ? `<div class="pc-x">${sp}</div>` : '');
    }
    const s = this.projectToScreen(pad.x, pad.y, pad.z + 3.4);
    if (!PC_CACHE) {
      if (!s.inFront) { c.style.opacity = '0'; return r; }
      c.style.left = Math.round(s.x) + 'px';
      c.style.top = Math.round(s.y + 8) + 'px';
      c.style.opacity = String(Math.min(1, R.a).toFixed(2));
      return r;
    }
    if (!s.inFront) { setCard(c, 'opacity', '0'); return r; }
    setCard(c, 'left', Math.round(s.x) + 'px');
    setCard(c, 'top', Math.round(s.y + 8) + 'px');
    setCard(c, 'opacity', String(Math.min(1, R.a).toFixed(2)));
    return r;
  };
  // Perf: the card's left/top/opacity are written only when the string changes (?pccache=0 = old).
  // Only this file writes them, so the cached string is the live one.
  const PC_CACHE = !/[?&]pccache=0\b/.test(location.search);
  function setCard(c, prop, v) {
    const k = c._pc || (c._pc = {});
    if (k[prop] !== v) { c.style[prop] = v; k[prop] = v; }
  }
})();
