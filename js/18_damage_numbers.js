// =========================================================================
// 18. Damage numbers — small numbers pop over enemies as they get hit, so the
// player sees which towers and which meteor aims actually do the work.
// Hits on one enemy are summed for 0.3 s so a crowd under fire stays readable:
// white = normal, orange = big hit (a quarter of its life or more), red + bigger
// = boss. A "123" button next to the sound button turns them off (remembered).
// Visual only: wraps GameEngine.damageEnemy, never changes the damage itself.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined') return;
  const KEY = 'ks_dmgnums';
  const WINDOW = 0.3, MAX_PER_FLUSH = 14;
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (_) {}

  const pending = new Map();   // enemy -> { dmg, t }
  const orig = GameEngine.prototype.damageEnemy;
  GameEngine.prototype.damageEnemy = function (e, dmg, slowDur) {
    const alive = e && !e.dead;
    const before = alive ? e.hp : 0;
    const r = orig.apply(this, arguments);
    if (!on || !alive || !(dmg > 0)) return r;
    const dealt = Math.min(dmg, Math.max(0, before));
    if (dealt <= 0) return r;
    const p = pending.get(e);
    if (p) p.dmg += dealt; else pending.set(e, { dmg: dealt, t0: performance.now(), eng: this });
    if (e.dead) flushOne(e, pending.get(e));
    return r;
  };

  function flushOne(e, p) {
    pending.delete(e);
    const n = Math.round(p.dmg);
    if (n < 1 || !p.eng.spawnFloat) return;
    const boss = !!(e.def && e.def.isBoss);
    const big = e.maxHp ? p.dmg >= e.maxHp * 0.25 : false;
    const color = boss ? '#f87171' : big ? '#fb923c' : '#f8fafc';
    const size = boss ? 17 : big ? 16 : 12;
    // small sideways jitter so numbers from neighbours don't stack on one spot
    const jx = (Math.random() - 0.5) * 0.9, jz = (Math.random() - 0.5) * 0.9;
    p.eng.spawnFloat(e.x + jx, (e.y || 0) + (boss ? 3.6 : 1.9), e.z + jz, `\u200E${n}`, color, size);
  }

  function tick(now) {
    if (pending.size) {
      let shown = 0;
      for (const [e, p] of pending) {
        if (now - p.t0 < WINDOW * 1000) continue;
        if (shown >= MAX_PER_FLUSH) { pending.delete(e); continue; }   // crowd cap
        flushOne(e, p); shown++;
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  window.__dmgNums = { pending, isOn: () => on };

  // toggle button next to the sound button
  function addButton() {
    const mute = document.getElementById('mute-btn');
    if (!mute || document.getElementById('dmg-btn')) return;
    const b = document.createElement('button');
    b.id = 'dmg-btn'; b.className = 'icon-btn';
    b.title = 'מספרי נזק';
    b.textContent = '123';
    b.style.fontSize = '11px'; b.style.fontWeight = '900';
    const paint = () => { b.style.opacity = on ? '1' : '0.45'; b.style.textDecoration = on ? 'none' : 'line-through'; };
    paint();
    b.addEventListener('click', ev => {
      ev.stopPropagation();
      on = !on; if (!on) pending.clear();
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (_) {}
      paint();
    });
    mute.insertAdjacentElement('afterend', b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButton); else addButton();
})();
