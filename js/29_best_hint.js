// =========================================================================
// 29. TODAY'S BEST ON THE BATTLE HUD + RUN TIME (Milestone 4 "left" items).
// A small "🎯" pill under the map badge shows today's best on this device
// (stars + castle %, or the wave you fell on) and turns green while this run
// is still on pace to beat it, red once it can't. The end screen adds the run
// time (only time in 'playing', pauses don't count), keeps today's fastest win,
// and the share text gets ⏱ m:ss. Local only; never changes game numbers.
// ?besthint=0 turns it off.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof DailyResult === 'undefined') return;
  if (/[?&]besthint=0/.test(location.search) || window.KS_SCORE) return;   // js/71's score pill replaces it
  const P = GameEngine.prototype;

  const fmt = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const todayBest = () => { const s = DailyResult.load(); return (s.days && s.days[DailyResult.dayNum()]) || null; };

  let pill = null;
  function ensurePill() {
    if (pill) return pill;
    const badge = document.getElementById('map-name-badge');
    const host = badge && badge.closest('.pill');
    if (!host || !host.parentNode) return null;
    pill = document.createElement('div');
    pill.id = 'best-hint';
    pill.className = 'pill';
    pill.style.cssText = 'font-size:11px;padding:3px 10px;display:none;transition:background .4s,color .4s;';
    host.parentNode.insertBefore(pill, host.nextSibling);
    return pill;
  }

  // 'ahead' | 'behind' | 'even' for this run against today's best.
  function pace(eng, best) {
    const pct = Math.round(100 * eng.castleHp / Math.max(1, eng.castleMaxHp));
    if (best.stars > 0) {
      // castle HP only goes down, so below the best % means this run can't beat it
      if (pct < best.pct) return 'behind';
      return pct > best.pct ? 'ahead' : 'even';
    }
    const wave = eng.waveIndex + 1;
    return wave > best.wave ? 'ahead' : wave === best.wave ? 'even' : 'behind';
  }

  let lastKey = '';
  function render(eng) {
    const el = ensurePill();
    if (!el) return;
    const best = eng.endlessMode ? null : todayBest();
    if (!best || eng.state === 'title') { if (el.style.display !== 'none') el.style.display = 'none'; lastKey = ''; return; }
    const p = pace(eng, best);
    const what = best.stars > 0 ? `${DailyResult.starLine(best.stars)} 🏰${best.pct}%` : `גל ${best.wave}/9`;
    const time = best.t ? ` ⏱${fmt(best.t)}` : '';
    const key = what + time + p;
    if (key === lastKey) return;
    lastKey = key;
    el.textContent = `🎯 השיא היום: ${what}${time}`;
    el.title = p === 'behind' ? 'הריצה הזאת כבר מתחת לשיא של היום' : 'הריצה הזאת עדיין בדרך לשיא';
    el.style.display = '';
    el.style.background = p === 'behind' ? 'rgba(127,29,29,.82)' : p === 'ahead' ? 'rgba(20,83,45,.85)' : '';
    el.style.color = p === 'even' ? '' : '#fff';
  }

  const origUpdate = P.update;
  P.update = function (dt) {
    const r = origUpdate.apply(this, arguments);
    if (this.state === 'playing' && !this.endlessMode) this.bhTime = (this.bhTime || 0) + (dt || 0);
    this.bhTick = (this.bhTick || 0) + (dt || 0);
    if (this.bhTick > 0.25) { this.bhTick = 0; render(this); }
    return r;
  };

  const origReset = P.resetGame;
  P.resetGame = function () { this.bhTime = 0; lastKey = ''; return origReset.apply(this, arguments); };

  // Run time on the end screen; keep today's fastest win; time in the share text.
  const origShow = DailyResult.show;
  DailyResult.show = function (eng, win) {
    const t = eng.bhTime || 0;
    this.bhRunTime = win ? t : 0;
    origShow.apply(this, arguments);
    if (win && t > 0) {
      const s = this.load(); const d = s.days && s.days[this.dayNum()];
      if (d && d.stars > 0 && (!d.t || t < d.t)) { d.t = Math.round(t); this.save(s); }
    }
    const line = document.getElementById('dr-line');
    if (line && t > 0) line.textContent = `⏱ ${fmt(t)} · ` + line.textContent;
    this.lastText = this.shareText.apply(this, this.bhShareArgs || []);
    lastKey = '';
  };
  const origShare = DailyResult.shareText;
  DailyResult.shareText = function () {
    this.bhShareArgs = Array.prototype.slice.call(arguments);
    const txt = origShare.apply(this, arguments);
    if (!(this.bhRunTime > 0)) return txt;
    const lines = txt.split('\n');
    if (lines.length > 1) lines[1] += ` ⏱ ${fmt(this.bhRunTime)}`;
    return lines.join('\n');
  };
})();
