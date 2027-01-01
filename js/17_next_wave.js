// Next-wave card (Milestone 5 "telegraph before special waves" + the daily plan "seen before battle").
// While the board is between waves, a card under the banner shows what comes next: the wave's name,
// each enemy type with its count, and a countdown. Waves with a giant get a red pulsing card and a
// warning line, so a good player can save the freeze and gold for them. UI only, no game numbers.
(function () {
  if (typeof GameEngine === 'undefined') return;
  const css = `
#next-wave-card{position:absolute;top:128px;left:50%;transform:translateX(-50%) translateY(-6px);z-index:15;
 direction:rtl;pointer-events:none;opacity:0;transition:opacity .3s ease,transform .3s ease;
 background:linear-gradient(180deg,rgba(30,27,46,.92),rgba(17,15,28,.94));border:2px solid #fde047;border-radius:14px;
 padding:7px 14px 8px;color:#fef3c7;font-weight:800;text-align:center;box-shadow:0 10px 24px rgba(0,0,0,.45);min-width:200px}
#next-wave-card.show{opacity:1;transform:translateX(-50%) translateY(0)}
#next-wave-card .nw-top{font-size:12px;color:#fcd34d;opacity:.9}
#next-wave-card .nw-top b{color:#fff;font-size:14px}
#next-wave-card .nw-label{font-size:16px;margin:2px 0 5px;white-space:nowrap}
#next-wave-card .nw-units{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
#next-wave-card .nw-units span{display:inline-flex;align-items:center;gap:3px;font-size:14px}
#next-wave-card .nw-units img{width:26px;height:26px;border-radius:50%;object-fit:cover;border:1.5px solid rgba(255,255,255,.55)}
#next-wave-card .nw-units span.b img{border-color:#f87171;width:32px;height:32px}
#next-wave-card .nw-warn{display:none;margin-top:5px;font-size:13px;color:#fecaca}
#next-wave-card.boss{border-color:#ef4444;background:linear-gradient(180deg,rgba(91,16,16,.94),rgba(40,8,8,.95));animation:nwPulse 1s ease-in-out infinite}
#next-wave-card.boss .nw-warn{display:block}
@keyframes nwPulse{0%,100%{box-shadow:0 10px 24px rgba(0,0,0,.45),0 0 0 0 rgba(239,68,68,.0)}50%{box-shadow:0 10px 24px rgba(0,0,0,.45),0 0 18px 4px rgba(239,68,68,.55)}}
@media (max-width:700px){#next-wave-card{top:104px;padding:5px 10px 6px;min-width:0}#next-wave-card .nw-label{font-size:14px}
 #next-wave-card .nw-units img{width:22px;height:22px}#next-wave-card .nw-units span.b img{width:27px;height:27px}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const card = document.createElement('div'); card.id = 'next-wave-card';
  card.innerHTML = '<div class="nw-top">הגל הבא בעוד <b class="nw-t">5</b></div><div class="nw-label"></div><div class="nw-units"></div><div class="nw-warn">💀 ענק בגל הזה: שמור את ההקפאה בשבילו</div>';
  (document.getElementById('game-container') || document.body).appendChild(card);
  const q = s => card.querySelector(s);
  let shownKey = '', lastSec = -1;
  // perf: the end overlay is static markup, so look it up once (re-look only if it left the page),
  // and touch the card's class list only when its state flips. `?nwcache=0` = old per-frame lookup.
  const NW_CACHE = !/[?&]nwcache=0\b/.test(location.search);
  let endOvEl = null, shownNow = false;
  function endOverlay() {
    if (!NW_CACHE) return document.getElementById('end-overlay');
    if (!endOvEl || !endOvEl.isConnected) endOvEl = document.getElementById('end-overlay');
    return endOvEl;
  }

  function fill(engine) {
    const w = WAVES[engine.waveIndex];
    if (!w) return false;
    const counts = {};
    for (const g of w.groups) counts[g.type] = (counts[g.type] || 0) + g.count;
    let bosses = 0; for (const t in counts) if ((EnemyRegistry.get(t) || {}).isBoss) bosses += counts[t];
    q('.nw-label').textContent = w.label;
    q('.nw-units').innerHTML = Object.entries(counts).map(([t, n]) => {
      const d = EnemyRegistry.get(t) || {};
      return `<span class="${d.isBoss ? 'b' : ''}">${d.portrait ? `<img src="${d.portrait}" alt="${d.name || t}" />` : (d.name || t)}×${n}</span>`;
    }).join('');
    q('.nw-warn').textContent = bosses > 1 ? `💀 ${bosses} ענקים בגל הזה: שמור את ההקפאה בשבילם` : '💀 ענק בגל הזה: שמור את ההקפאה בשבילו';
    card.classList.toggle('boss', bosses > 0);
    return true;
  }

  const orig = GameEngine.prototype.update;
  GameEngine.prototype.update = function (dt) {
    const r = orig.call(this, dt);
    try {
      const endOv = endOverlay();
      const ended = endOv && !endOv.classList.contains('hidden');
      const show = this.waveState === 'prep' && !this.endlessMode && !ended && !!WAVES[this.waveIndex] && this.prepTimer > 0.15;
      if (show) {
        const key = `${WorldLayout && WorldLayout.wavePlan ? WorldLayout.wavePlan.name : ''}-${this.waveIndex}`;
        if (key !== shownKey) { shownKey = fill(this) ? key : ''; }
        const sec = Math.ceil(this.prepTimer);
        if (sec !== lastSec) { lastSec = sec; q('.nw-t').textContent = String(sec); }
        if (!NW_CACHE || !shownNow) { card.classList.add('show'); shownNow = true; }
      } else if (NW_CACHE ? shownNow : card.classList.contains('show')) {
        card.classList.remove('show'); shownNow = false;
      }
    } catch (e) { /* UI only: never break the game loop */ }
    return r;
  };
})();
