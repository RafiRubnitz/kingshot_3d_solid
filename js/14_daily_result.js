// Daily result (Milestone 4): stars from castle HP, today's best kept locally, win streak, share text.
// Local only (localStorage), no network. Hooked from GameEngine.showEndOverlay.
const DailyResult = {
  KEY: 'kingshot_daily_v1',
  dayNum(d = new Date()) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); },
  starsFor(win, castleHp, castleMax) {
    if (!win) return 0;
    const pct = castleMax > 0 ? castleHp / castleMax : 0;
    return pct >= 0.8 ? 3 : pct >= 0.4 ? 2 : 1;
  },
  load() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (_) { return {}; } },
  save(s) { try { localStorage.setItem(this.KEY, JSON.stringify(s)); } catch (_) {} },
  // Records one finished day run and returns what the end screen shows.
  record(win, stars, wave, pct) {
    const s = this.load();
    const today = this.dayNum();
    s.days = s.days || {};
    const prev = s.days[today] || null;
    const better = !prev || stars > prev.stars || (stars === prev.stars && (wave > prev.wave || pct > prev.pct));
    if (better) s.days[today] = { stars, wave, pct };
    // Streak: consecutive days with a win, counting today only once.
    if (win && s.lastWinDay !== today) {
      s.streak = s.lastWinDay === today - 1 ? (s.streak || 0) + 1 : 1;
      s.lastWinDay = today;
    } else if (!win && s.lastWinDay !== undefined && s.lastWinDay < today - 1) {
      s.streak = 0;
    }
    // Keep only the last 60 days.
    for (const k of Object.keys(s.days)) if (Number(k) < today - 60) delete s.days[k];
    this.save(s);
    return { best: s.days[today], newBest: better && !!prev, streak: s.streak || 0 };
  },
  starLine(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); },
  shareText(mapName, stars, pct, wave, streak) {
    const d = new Date();
    const date = `${d.getDate()}.${d.getMonth() + 1}`;
    const head = `Kingshot ${date} · ${mapName}`;
    const body = stars > 0 ? `${this.starLine(stars)} 🏰 ${pct}%` : `💥 נפלתי בגל ${wave}/9`;
    return `${head}\n${body}${streak > 1 ? `\n🔥 ${streak} ימים ברצף` : ''}`;
  },
  ensureDom() {
    let box = document.getElementById('daily-result');
    if (box) return box;
    const card = document.querySelector('#end-overlay .card');
    const grid = card && card.querySelector('.stats-grid');
    if (!grid) return null;
    box = document.createElement('div');
    box.id = 'daily-result';
    box.style.cssText = 'margin:6px 0 10px;text-align:center;';
    box.innerHTML = '<div id="dr-stars" style="font-size:38px;letter-spacing:6px;color:#f5b301;text-shadow:0 2px 0 #7a4a00;line-height:1.1"></div>' +
      '<div id="dr-line" style="font-size:13px;font-weight:800;color:#6b533b;margin-top:2px"></div>' +
      '<button id="dr-share" type="button" class="secondary-btn" style="margin-top:8px">שתף תוצאה 📤</button>';
    grid.parentNode.insertBefore(box, grid);
    box.querySelector('#dr-share').addEventListener('click', () => this.share());
    return box;
  },
  share() {
    const text = this.lastText || '';
    const btn = document.getElementById('dr-share');
    const done = (msg) => { if (btn) { btn.textContent = msg; setTimeout(() => { btn.textContent = 'שתף תוצאה 📤'; }, 1800); } };
    if (navigator.share) { navigator.share({ text }).catch(() => {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => done('הועתק ✓'), () => done('לא הצלחתי להעתיק'));
  },
  show(engine, win) {
    const box = this.ensureDom();
    if (!box) return;
    const pct = Math.max(0, Math.round(100 * engine.castleHp / Math.max(1, engine.castleMaxHp)));
    const stars = this.starsFor(win, engine.castleHp, engine.castleMaxHp);
    const wave = engine.waveIndex + 1;
    const r = this.record(win, stars, wave, pct);
    let mapName = '';
    try { const m = MapRegistry.all().find(x => x.id === engine.selectedMapId); mapName = (m && (m.name || m.title)) || ''; } catch (_) {}
    box.querySelector('#dr-stars').textContent = this.starLine(stars);
    const bits = [];
    if (r.best && r.best.stars > stars) bits.push(`השיא של היום: ${this.starLine(r.best.stars)}`);
    else if (r.newBest) bits.push('שיא חדש להיום!');
    if (r.streak > 1) bits.push(`🔥 ${r.streak} ימים ברצף`);
    if (!bits.length) bits.push(win ? 'מחר מחכה מפה חדשה' : 'אפשר לנסות שוב, מפה חדשה מחר');
    box.querySelector('#dr-line').textContent = bits.join(' · ');
    this.lastText = this.shareText(mapName, stars, pct, wave, r.streak);
  }
};
