// =========================================================================
// 71. THE RUN AND ITS SCORE (2026-12-29).
// Every run ends in one number, a loss too, and the first finished run of a day is the official one; every later run
// is practice. Points: 100 x wave number for each wave cleared (4,500 for all nine), part of that for the wave you
// fell in; 1,000 for winning; 30 per % of castle left; 100 per wave without a scratch; 1 per gold coin left unspent.
// So a win always beats a loss, and between two perfect wins the thriftier king wins. 10,000 is a legend's score.
// The same formula runs on the server (docs/sql/day_scores.sql, ks_score): change both or neither.
//
// An official run survives a closed tab: every wave start is saved, and coming back continues from the start of the
// wave with the gold of that moment and the castle as it was when you left (so leaving never heals anything).
// Restarting is free until wave 3 starts; after that it ends the official run with the score so far.
// The streak counts days played, not won; Shabbat and Yom Tov never break it (DayPlan.isRest).
// `?score=0` = the old stars and streak. All local (localStorage), nothing here touches game numbers.
// =========================================================================
const Score = {
  ON: !/[?&]score=0\b/.test(location.search),
  WIN: 1000, CASTLE: 30, PERFECT: 100, LOCK_WAVE: 2,       // LOCK_WAVE: index of the first wave that commits the run
  KEY: 'kingshot_days_v2', RUN_KEY: 'kingshot_run_v2',

  fmt(n) { return Math.round(n).toLocaleString('en-US'); },

  // r: { wave (1-9 reached), won, castle (0-100), gold, squares ('2' clean | '1' hurt | '0' fell), part (0-99) }
  of(r) {
    const cleared = r.won ? 9 : r.wave - 1;
    const waves = 50 * cleared * (cleared + 1) + (r.won ? 0 : r.wave * r.part);
    const win = r.won ? this.WIN : 0, castle = r.won ? this.CASTLE * r.castle : 0, gold = r.won ? r.gold : 0;
    const clean = this.PERFECT * (r.squares.split('2').length - 1);
    return { waves, win, castle, clean, gold, total: waves + win + castle + clean + gold };
  },

  // ---- history: { days: { [day]: { off: result, best, plays } }, total, streak, lastDay } ----
  load() {
    let s = null; try { s = JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch (_) {}
    if (s && s.days) return s;
    s = { days: {}, total: 0, streak: 0, longest: 0, lastDay: null };
    try {                                                   // carry over the old win streak once
      const o = JSON.parse(localStorage.getItem('kingshot_daily_v1') || 'null');
      if (o && o.lastWinDay && this.gapIsRest(o.lastWinDay, DayPlan.today())) { s.streak = o.streak || 0; s.longest = s.streak; s.lastDay = o.lastWinDay; }
    } catch (_) {}
    return s;
  },
  save(s) { try { localStorage.setItem(this.KEY, JSON.stringify(s)); } catch (_) {} },
  // true when every day strictly between a and b is a rest day (or there is none)
  gapIsRest(a, b) { if (b - a > 6) return false; for (let d = a + 1; d < b; d++) if (!DayPlan.isRest(d)) return false; return true; },
  streakNow(s = this.load(), day = DayPlan.today()) { return s.lastDay !== null && this.gapIsRest(s.lastDay, day) ? s.streak : 0; },
  official(day = DayPlan.today()) { const d = this.load().days[day]; return (d && d.off) || null; },
  // average of the last official runs before `day` (up to 7), the honest thing to compare a day with
  average(day) { const s = this.load(), v = Object.keys(s.days).map(Number).filter(d => d < day && s.days[d].off).sort((a, b) => b - a).slice(0, 7).map(d => s.days[d].off.score); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; },

  record(day, res, isOfficial) {
    const s = this.load(), d = s.days[day] || (s.days[day] = { plays: 0 }), prevBest = Math.max(0, ...Object.values(s.days).map(x => (x.off ? x.off.score : 0)));
    d.plays += 1;
    const out = { bestBefore: d.best || 0, record: false, titleUp: null };
    if (isOfficial && !d.off) {
      d.off = res;
      const before = this.title(s.total).i;
      s.total += res.score;
      if (this.title(s.total).i > before) out.titleUp = this.title(s.total).name;
      out.record = Object.values(s.days).filter(x => x.off).length > 1 && res.score > prevBest;
      if (s.lastDay !== day) { s.streak = s.lastDay !== null && this.gapIsRest(s.lastDay, day) ? s.streak + 1 : 1; s.lastDay = day; s.longest = Math.max(s.longest || 0, s.streak); }
    }
    d.best = Math.max(d.best || 0, res.score);
    for (const k of Object.keys(s.days)) if (+k < day - 120) delete s.days[k];
    this.save(s);
    return out;
  },

  // Rank from all official points ever: something that only grows, and gives no power in the game.
  TITLES: [[0, 'נושא כלים'], [6000, 'אביר'], [20000, 'ברון'], [45000, 'רוזן'], [80000, 'דוכס'], [130000, 'נסיך'], [200000, 'מלך'], [350000, 'קיסר'], [600000, 'אגדה']],
  title(total = this.load().total) { let i = 0; while (i + 1 < this.TITLES.length && total >= this.TITLES[i + 1][0]) i++; const n = this.TITLES[i + 1]; return { i, name: this.TITLES[i][1], from: this.TITLES[i][0], next: n ? n[0] : null, nextName: n ? n[1] : null, total }; }
};

(function () {
  if (typeof GameEngine === 'undefined' || !Score.ON) return;
  window.KS_SCORE = true;                                    // js/29's "today's best" pill gives way to the score pill
  const P = GameEngine.prototype;
  const waveTotal = i => { const w = WAVES[i]; return w ? w.groups.reduce((s, g) => s + g.count, 0) : 1; };

  const newRun = eng => ({ day: eng.day ? eng.day.day : null, official: !!(eng.day && eng.day.today && !Score.official(eng.day.day)), lost: [], secs: 0, kills0: 0, resumes: 0, ended: false });
  Score.newRun = newRun;

  // The result as it stands now; `won` closes it as a win.
  P.runResult = function (won) {
    const R = this.run, w = Math.min(9, this.waveIndex + 1), sq = [];
    for (let i = 0; i < w; i++) sq.push(!won && i === w - 1 ? '0' : R.lost[i] > 0 ? '1' : '2');
    const part = won || this.waveState !== 'active' ? 0 : Math.max(0, Math.min(99, Math.floor(100 * (this.totalKills - R.kills0) / waveTotal(this.waveIndex))));
    const r = { wave: w, won: !!won, castle: won ? Math.max(1, Math.min(100, Math.round(100 * this.castleHp / Math.max(1, this.castleMaxHp)))) : 0, gold: won ? Math.max(0, Math.min(4000, Math.round(this.coins + this.coinDrops.reduce((n, c) => n + c.val, 0)))) : 0, squares: sq.join(''), part, secs: Math.round(R.secs) };
    r.score = Score.of(r).total;
    return r;
  };
  // Points already in the bag while playing (nothing here can be lost any more)
  P.bankedScore = function () { const R = this.run, c = Math.min(9, this.waveIndex); let n = 50 * c * (c + 1); for (let i = 0; i < c; i++) if (!(R.lost[i] > 0)) n += Score.PERFECT; return n; };

  // ---- saving and resuming an official run ----
  const snapshot = eng => ({ day: eng.run.day, v: 1, wave: eng.waveIndex, coins: eng.coins, totalGold: eng.totalGold, kills: eng.totalKills, hp: eng.castleHp, leak: { ...eng.leak }, maxHp: eng.castleMaxHp, castleLevel: eng.castleLevel,
    pads: eng.pads.map(p => [p.id, p.level, p.paid, p.path || '']), cd: { ...eng.abilities.cd }, king: [eng.king.x, eng.king.z], run: { ...eng.run, lost: eng.run.lost.slice() } });
  let saved = null;                                          // the snapshot of this wave's start
  const write = () => { try { if (saved) localStorage.setItem(Score.RUN_KEY, JSON.stringify(saved)); } catch (_) {} };
  const drop = () => { saved = null; try { localStorage.removeItem(Score.RUN_KEY); } catch (_) {} };
  // leaving mid-wave keeps the damage taken since the wave began
  const touch = eng => { if (!saved || !eng.run.official || eng.run.ended || eng.state === 'title') return; saved.hp = Math.min(saved.hp, eng.castleHp); saved.leak = { ...eng.leak }; saved.run.lost = eng.run.lost.slice(); saved.run.secs = eng.run.secs; write(); };
  P.saveRun = function () { touch(this); };

  P.resumeRun = function () {
    let s = null; try { s = JSON.parse(localStorage.getItem(Score.RUN_KEY) || 'null'); } catch (_) {}
    if (!s || s.v !== 1 || !this.day || !this.day.today || s.day !== this.day.day || Score.official(s.day) || !(s.wave > 0) || !(s.hp > 0)) { if (s && this.day && this.day.today) drop(); return false; }
    this.waveIndex = s.wave; this.waveState = 'prep'; this.prepTimer = 8;
    this.coins = s.coins; this.totalGold = s.totalGold; this.totalKills = s.kills;
    this.castleHp = this._hpSeen = s.hp; this.castleMaxHp = s.maxHp; this.castleLevel = s.castleLevel;
    for (const [id, level, paid, path] of s.pads) { const p = this.pads.find(q => q.id === id); if (p && (p.level !== level || p.paid !== paid || path)) { p.level = level; p.paid = paid; if (path) p.path = path; this.rebuildPadMesh(p); } }
    Object.assign(this.abilities.cd, s.cd);
    this.king.x = s.king[0]; this.king.z = s.king[1];
    this.run = { ...s.run, rec: (s.run.rec || []).slice(0, s.wave), resumes: (s.run.resumes || 0) + 1 };
    this.leak = { ...s.leak };
    saved = snapshot(this); write();
    this.showBanner(`ממשיכים את הקרב מגל ${s.wave + 1}`, 3);
    return true;
  };

  const baseReset = P.resetGame;
  P.resetGame = function (keepEndless, keepTitle) { const r = baseReset.apply(this, arguments); this.run = newRun(this); this._hpSeen = this.castleHp; if (!keepTitle) saved = null; return r; };

  const baseUpdate = P.update;
  P.update = function (dt) {
    // the engine starts today's battle in its constructor, before this file is loaded: set up on the first frame
    if (!this._scoreInit) { this._scoreInit = true; P._live = this; if (!this.run) { this.run = newRun(this); this._hpSeen = this.castleHp; } if (this.state === 'playing') this.resumeRun(); }
    const wave = this.waveIndex, st = this.waveState, r = baseUpdate.apply(this, arguments), R = this.run;
    if (!R || this.endlessMode) return r;
    if (this.castleHp < this._hpSeen) R.lost[Math.min(wave, 8)] = (R.lost[Math.min(wave, 8)] || 0) + (this._hpSeen - this.castleHp);
    this._hpSeen = this.castleHp;
    if (this.state !== 'playing') return r;
    R.secs += dt;
    if (st === 'prep' && this.waveState === 'active') R.kills0 = this.totalKills;
    if (R.official && this.waveIndex > 0 && (this.waveIndex !== wave || (st === 'prep' && this.waveState === 'active'))) { saved = snapshot(this); if (this.waveState === 'active') { saved.coins = this._coinsPrep; saved.totalGold = this._goldPrep; } write(); }
    if (this.waveState === 'prep') { this._coinsPrep = this.coins; this._goldPrep = this.totalGold; }     // before the gold mine pays, which happens again on resume
    if ((this._saveT = (this._saveT || 0) + dt) > 3) { this._saveT = 0; touch(this); }
    return r;
  };
  window.addEventListener('pagehide', () => { if (P._live) touch(P._live); });
  document.addEventListener('visibilitychange', () => {
    const e = P._live; if (!e || !document.hidden) return;
    touch(e);
    if (e.state === 'playing' && !navigator.webdriver) e.togglePause();       // a phone call must not cost the castle
  });
  const baseTogglePause = P.togglePause;
  P.togglePause = function () {
    const r = baseTogglePause.apply(this, arguments), el = document.querySelector('#pause-overlay .subtitle');
    if (el && this.state === 'paused' && this.run) el.textContent = !this.run.official ? 'ריצת אימון. התוצאה הרשמית של היום כבר נקבעה.' : this.waveIndex > 0 ? 'הריצה הרשמית נשמרת. אפשר לסגור ולהמשיך אחר כך מתחילת הגל.' : 'זו הריצה הרשמית של היום.';
    return r;
  };

  // ---- restarting in the middle ----
  const baseRestart = P.restartActive;
  P.restartActive = function () {
    const R = this.run, mid = this.state === 'paused' || this.state === 'playing';
    if (R && R.official && !R.ended && mid && this.waveIndex >= Score.LOCK_WAVE && !this._confirmed) return this.askGiveUp();
    this._confirmed = false;
    if (this.day && this.day.today && this.day.day !== DayPlan.today()) { location.reload(); return; }        // a new day began: today's map
    return baseRestart.apply(this, arguments);
  };
  P.askGiveUp = function () {
    const b = document.getElementById('restart-pause-btn'); if (!b) return;
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.dataset.old = b.textContent; b.textContent = `לסיים את הריצה הרשמית עם ${Score.fmt(this.runResult(false).score)}?`; setTimeout(() => { if (b.dataset.sure === '1') { b.dataset.sure = ''; b.textContent = b.dataset.old; } }, 4000); return; }
    b.dataset.sure = ''; b.textContent = b.dataset.old;
    document.getElementById('pause-overlay').classList.add('hidden');
    this.state = 'playing';                                       // so the end screen plays its sound once
    this.showEndOverlay(false);
  };

  // ---- the end of a run ----
  const baseEnd = P.showEndOverlay;
  P.showEndOverlay = function (win) {
    const R = this.run;
    let res = null, info = null;
    if (R && !R.ended && !this.endlessMode) {
      if (this.castleHp < this._hpSeen) { const i = Math.min(this.waveIndex, 8); R.lost[i] = (R.lost[i] || 0) + (this._hpSeen - this.castleHp); this._hpSeen = this.castleHp; }
      res = this.runResult(win); R.ended = true;
      info = R.day !== null ? Score.record(R.day, res, R.official) : { bestBefore: 0 };
      if (R.official) drop();
    }
    this.lastResult = res; this.lastInfo = info;
    return baseEnd.apply(this, arguments);
  };

  // ---- the score pill in the HUD: points in the bag, and the number to beat ----
  let pill = null, last = '';
  P.scoreTarget = function () {
    const c = typeof Challenge !== 'undefined' && Challenge.target ? Challenge.target(this) : null; if (c) return c;
    if (this.day && !this.run.official) { const o = Score.official(this.day.day); if (o) return { name: 'הרשמית שלך', score: o.score }; }
    return null;
  };
  function renderPill(eng) {
    if (!pill) {
      const host = document.getElementById('map-name-badge'), row = host && host.closest('.pill'); if (!row) return;
      pill = document.createElement('div'); pill.id = 'score-pill'; pill.className = 'pill';
      pill.innerHTML = '<span class="sp-kind"></span> <b class="sp-n"></b><span class="sp-goal"><span></span><span class="sp-who"></span><span></span></span>';
      row.parentNode.insertBefore(pill, row.nextSibling);
    }
    const show = eng.run && !eng.endlessMode && eng.state !== 'title', n = show ? eng.bankedScore() : 0, g = show ? eng.scoreTarget() : null;
    const key = show ? `${eng.run.official}|${n}|${g ? g.name + g.score : ''}` : ''; if (key === last) return;
    pill.style.display = show ? '' : 'none';
    if (show) {
      pill.querySelector('.sp-kind').textContent = eng.run.official || (typeof Kingdom !== 'undefined' && Kingdom.on) ? '🏆' : 'אימון';
      pill.querySelector('.sp-n').textContent = Score.fmt(n);
      const [t, who, num] = pill.querySelector('.sp-goal').children;               // a phone shows the number without the name
      t.textContent = g ? ' 🎯 ' : ''; who.textContent = g ? `${g.name}: ` : ''; num.textContent = g ? Score.fmt(g.score) : '';
      pill.classList.toggle('ahead', !!g && n > g.score);
      if (last && n > 0) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
    }
    last = key;
  }
  const baseHud = P.updateHud;
  P.updateHud = function () { const r = baseHud.apply(this, arguments); this._spN = (this._spN || 0) + 1; if (this._spN % 12 === 1) renderPill(this); return r; };
})();
