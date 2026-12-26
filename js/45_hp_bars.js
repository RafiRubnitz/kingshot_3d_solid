// 45. ENEMY HP BARS — commercial-style life bars. Visual only, `?hpbars=0` = old flat bars.
// Each bar gets a pale "damage trail" that lags behind the red fill and then drains, so a big hit
// reads as a chunk falling off; the fill turns icy cyan while frost-slowed and pale blue while frozen;
// a hit worth 12%+ of an enemy's life jolts the bar; the boss bar has quarter ticks.
// Hooks GameEngine.prototype.update (the engine is built before late scripts load).
(function () {
  if (typeof GameEngine === 'undefined') return;
  if (/[?&]hpbars=0\b/.test(location.search)) return;
  const css = document.createElement('style');
  css.textContent = `
.enemy-bar.hpx{height:7px;border:1px solid rgba(20,12,4,.95);background:linear-gradient(#1b1310,#2b211b);
  box-shadow:0 0 0 1px rgba(255,236,190,.55),0 2px 4px rgba(0,0,0,.55);position:absolute}
.enemy-bar.hpx.boss{height:10px;border:1px solid #2a1606;box-shadow:0 0 0 1.5px #f5c542,0 0 8px rgba(245,197,66,.55),0 2px 5px rgba(0,0,0,.6)}
.enemy-bar.hpx > i{position:absolute;left:0;top:0;bottom:0;z-index:2;border-radius:999px;
  background:linear-gradient(180deg,#ff8a6b 0%,#ef4444 45%,#b91c1c 100%);transition:filter .15s}
.enemy-bar.hpx.boss > i{background:linear-gradient(180deg,#ffd27a 0%,#f97316 40%,#b91c1c 100%)}
.enemy-bar.hpx > b{position:absolute;left:0;top:0;bottom:0;z-index:1;border-radius:999px;background:linear-gradient(180deg,#fff7e0,#f5d9a8)}
.enemy-bar.hpx > u{position:absolute;inset:0;z-index:3;pointer-events:none;text-decoration:none;
  background:linear-gradient(180deg,rgba(255,255,255,.38),rgba(255,255,255,0) 55%)}
.enemy-bar.hpx.boss > u{background:linear-gradient(180deg,rgba(255,255,255,.35),rgba(255,255,255,0) 55%),
  repeating-linear-gradient(90deg,transparent 0 calc(25% - 1px),rgba(20,10,4,.85) calc(25% - 1px) 25%)}
.enemy-bar.hpx.slow > i{background:linear-gradient(180deg,#b9f3ff 0%,#38bdf8 45%,#0e7490 100%)}
.enemy-bar.hpx.frozen > i{background:linear-gradient(180deg,#ffffff 0%,#bfe9ff 50%,#7cc4f0 100%)}
.enemy-bar.hpx.low > i{animation:hpxLow .5s ease-in-out infinite alternate}
@keyframes hpxLow{from{filter:brightness(1)}to{filter:brightness(1.55)}}
.enemy-bar.hpx.jolt{animation:hpxJolt .18s ease-out}
@keyframes hpxJolt{0%{transform:translate(-50%,-100%) scale(1.25,1.5)}60%{transform:translate(calc(-50% + 2px),-100%) scale(1.08)}100%{transform:translate(-50%,-100%)}}
`;
  document.head.appendChild(css);

  function dress(e) {
    const bar = e.bar;
    bar.classList.add('hpx');
    const trail = document.createElement('b'); trail.style.width = '100%';
    const shine = document.createElement('u');
    bar.appendChild(trail); bar.appendChild(shine);
    e.hpx = { trail, frac: 1, trailFrac: 1, hold: 0, lastHp: e.hp, state: '', jolt: 0 };
  }

  // perf: write the trail width only when its text changes (a full-health bar re-wrote "100.0%" every frame); `?hpwcache=0` = old
  const W_CACHE = !/[?&]hpwcache=0\b/.test(location.search);
  // perf: flip the 'low' class only when it changes (classList.toggle ran on every bar every frame); `?hplowcache=0` = old
  const LOW_CACHE = !/[?&]hplowcache=0\b/.test(location.search);
  const P = GameEngine.prototype;
  const origUpdate = P.update;
  if (typeof origUpdate !== 'function') return;
  P.update = function (dt) {
    const r = origUpdate.apply(this, arguments);
    const list = this.enemies;
    if (!list || !list.length) return r;
    const d = Math.min(0.1, dt || 0.016);
    for (let k = 0; k < list.length; k++) {
      const e = list[k];
      if (!e.bar || e.dead || !e.bar.isConnected) continue;
      if (!e.hpx) dress(e);
      const h = e.hpx, frac = Math.max(0, e.hp / (e.maxHp || 1));
      if (e.hp < h.lastHp) {
        if ((h.lastHp - e.hp) / (e.maxHp || 1) >= 0.12 && h.jolt <= 0) {
          e.bar.classList.remove('jolt'); void e.bar.offsetWidth; e.bar.classList.add('jolt'); h.jolt = 0.2;
        }
        h.hold = 0.35;
      } else if (e.hp > h.lastHp) h.trailFrac = Math.max(h.trailFrac, frac);
      h.lastHp = e.hp;
      if (h.jolt > 0) { h.jolt -= d; if (h.jolt <= 0) e.bar.classList.remove('jolt'); }
      if (h.hold > 0) h.hold -= d;
      else h.trailFrac = Math.max(frac, h.trailFrac - d * 1.1);
      if (h.trailFrac < frac) h.trailFrac = frac;
      if (Math.abs(h.trailFrac - h.frac) > 0.002 || h.frac === 1) { const w = (h.trailFrac * 100).toFixed(1) + '%'; if (!W_CACHE || h.w !== w) { h.trail.style.width = w; h.w = w; } h.frac = h.trailFrac; }
      const st = e.freezeTimer > 0 ? 'frozen' : e.slowTimer > 0 ? 'slow' : '';
      if (st !== h.state) { if (h.state) e.bar.classList.remove(h.state); if (st) e.bar.classList.add(st); h.state = st; }
      const low = frac > 0 && frac < 0.25;
      if (!LOW_CACHE || h.low !== low) { e.bar.classList.toggle('low', low); h.low = low; }
    }
    return r;
  };
})();
