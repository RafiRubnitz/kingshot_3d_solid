// =========================================================================
// 73. THE END OF A DAY (2026-12-29): one number, how it was made, where it stands, and a reason for tomorrow.
// Replaces the stars block of js/14 + js/30 when the score is on: score counting up, nine squares (one per wave),
// the breakdown, today's board (js/72, only when it answers), the friend you were challenged by, the week strip,
// the rank bar and tomorrow's battle with a countdown. Also the "today" line at the start of the battle.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || !Score.ON) return;
  const P = GameEngine.prototype, F = n => Score.fmt(n), $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SQ = { 2: '🟩', 1: '🟨', 0: '🟥' };
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const squares = s => s.split('').map(c => SQ[c]).join('') + '⬛'.repeat(9 - s.length);
  // Players who typed no name still get one: the same run always shows the same one.
  const ALIAS = ['אמיץ', 'שקט', 'עקשן', 'נדיב', 'ערמומי', 'צעיר', 'קדמון', 'נודד', 'זהיר', 'סוער', 'חכם', 'רעב'];
  const nameOf = (n, code) => n || 'מלך ' + ALIAS[[...String(code || 'x')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % ALIAS.length];
  const left = () => { const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1), s = Math.max(0, Math.floor((m - n) / 1000)); return [s / 3600, s / 60 % 60, s % 60].map(x => String(Math.floor(x)).padStart(2, '0')).join(':'); };

  let eng = null, cur = null, tick = null;
  function dom() {
    let box = $('ks-end'); if (box) return box;
    const card = document.querySelector('#end-overlay .card'); if (!card) return null;
    box = document.createElement('div'); box.id = 'ks-end';
    box.innerHTML = '<div class="ke-tag"></div><div class="ke-score" dir="ltr">0</div><div class="ke-note"></div><div class="ke-sq"></div><div class="ke-parts"></div>' +
      '<div class="ke-vs"></div><div class="ke-board"></div><div class="ke-btns"></div><div class="ke-week"></div><div class="ke-rank"></div><div class="ke-next"></div>';
    card.insertBefore(box, $('end-subtitle'));
    card.classList.add('ke-on');
    box.querySelector('.ke-btns').append(...['endless-btn'].map($).filter(Boolean));
    const again = $('restart-btn'), btns = box.querySelector('.ke-btns');
    const mk = (id, cls, txt) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.className = cls; b.textContent = txt; return b; };
    const share = mk('ke-share', 'primary-btn', ''), ghost = mk('ke-ghost', 'secondary-btn ke-ghostbtn', ''), pic = mk('ke-pic', 'ke-link', 'שתף תמונה 🖼️');
    btns.prepend(share, again, ghost); btns.append(pic);
    share.addEventListener('click', () => challengeShare()); pic.addEventListener('click', () => pictureShare());
    again.addEventListener('click', () => { if (!Challenge.link) Ghost.set(null); }, true);            // a plain replay is played alone
    ghost.addEventListener('click', () => { if (cur && cur.ghost) playGhost(cur.ghost); });
    box.querySelector('.ke-board').addEventListener('click', async e => {
      const row = e.target.closest('[data-code]'); if (row && row.dataset.ghost === '1') { row.classList.add('wait'); const r = await Board.run(row.dataset.code); row.classList.remove('wait'); if (r && r.ghost) playGhost({ g: r.ghost, name: nameOf(r.name, row.dataset.code) }); }
      if (e.target.closest('#ke-name-save')) saveName();
    });
    return box;
  }

  function playGhost(g) { if (!Ghost.set(g.g, g.name) || !eng) return; eng.restartActive(); eng.showBanner(`👻 מתחרים ברוח: ${g.name}`, 2.6); }

  function countUp(el, to) {
    if (calm || navigator.webdriver) { el.textContent = F(to); return; }
    const t0 = performance.now(), D = 1100;
    const step = t => { const k = Math.min(1, (t - t0) / D), v = 1 - Math.pow(1 - k, 3); el.textContent = F(to * v); if (k < 1 && cur && cur.res.score === to) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  // ---- today's board ----
  function drawBoard(b) {
    const el = $('ks-end').querySelector('.ke-board'); if (cur) cur.board = b;
    if (!b || !b.n) { el.innerHTML = ''; el.style.display = 'none'; return; }
    el.style.display = '';
    const me = b.me, others = b.n - 1;
    let head;
    if (!me) head = b.n === 1 ? 'מלך אחד שיחק היום' : `${F(b.n)} מלכים שיחקו היום`;
    else if (!others) head = 'אתה הראשון ששיחק היום. עכשיו אחרים צריכים לעבור אותך';
    else if (b.n >= 20) head = `טוב יותר מ־${Math.round(100 * me.below / others)}% מהשחקנים היום (מקום ${F(me.rank)} מתוך ${F(b.n)})`;
    else head = `מקום ${me.rank} מתוך ${b.n} ששיחקו היום`;
    let rows = (b.top || []).slice(0, 5);
    const mine = (b.top || []).find(r => r.me); if (mine && !rows.includes(mine)) rows = rows.slice(0, 4).concat(mine);
    if (me && !mine) rows = rows.slice(0, 4).concat({ rank: me.rank, name: me.name, score: me.score, code: me.code, me: true });
    el.innerHTML = `<div class="ke-head">${head}</div>` + rows.map(r => `<div class="ke-row${r.me ? ' me' : ''}" data-code="${esc(r.code)}" data-ghost="${r.ghost && !r.me ? 1 : 0}"><i>${r.rank === 1 ? '👑' : r.rank}</i><span>${esc(r.me ? (r.name || 'אתה') : nameOf(r.name, r.code))}</span>${r.ghost && !r.me ? '<em title="שחק מול הרוח">👻</em>' : ''}<b dir="ltr">${F(r.score)}</b></div>`).join('') +
      (me && !me.name ? '<div class="ke-name"><input id="ke-name-in" maxlength="14" placeholder="איך לקרוא לך בטבלה?" /><button id="ke-name-save" type="button">שמור</button></div>' : '');
    const inp = $('ke-name-in'); if (inp) inp.value = Board.name();
    if (cur && !cur.ghost && me) { const up = (b.top || []).find(r => r.ghost && !r.me && r.score > me.score); if (up) offerRow(up); }
  }
  async function offerRow(r) { const run = await Board.run(r.code); if (run && run.ghost && cur && !(cur.ghost && cur.ghost.friend)) offer({ g: run.ghost, name: nameOf(run.name, r.code) }); }
  function offer(g) { if (!cur || !g || !Ghost.ON) return; cur.ghost = g; const b = $('ke-ghost'); b.style.display = ''; b.textContent = g.own ? '👻 אימון מול הריצה הרשמית שלך' : `👻 אימון מול הרוח של ${g.name}`; }
  async function saveName() { const inp = $('ke-name-in'); if (!inp || !cur) return; const n = Board.setName(inp.value); if (!n) return; const b = await Board.rename(cur.day, n); if (b) drawBoard(b); }

  // ---- sharing ----
  function shareText(d) {
    const r = d.res, day = DayPlan.forDay(d.day), st = Score.streakNow();
    return [`Kingshot · יום ${day.no} · ${day.mapName}`, `${r.won ? '👑' : '💥'} ${F(r.score)}${r.won ? ` · 🏰 ${r.castle}%` : ` · נפלתי בגל ${r.wave}`}`, squares(r.squares)].concat(st > 1 ? [`🔥 ${st} ימים ברצף`] : []).join('\n');
  }
  // The number that goes out is the official one when there is one, so a friend plays against the real thing.
  function shareData() { const off = Score.official(cur.day); return { day: cur.day, res: off || cur.res, code: cur.board && cur.board.me ? cur.board.me.code : '' }; }
  async function challengeShare() {
    const d = shareData(), url = Challenge.make(d.day, d.res.score, Board.name(), d.code), text = shareText(d) + '\nתעברו אותי באותו קרב:', b = $('ke-share'), old = b.textContent;
    const say = m => { b.textContent = m; setTimeout(() => { b.textContent = old; }, 1800); };
    if (navigator.share) { try { await navigator.share({ text, url }); } catch (_) {} return; }
    try { await navigator.clipboard.writeText(text + '\n' + url); say('הועתק ✓ עכשיו להדביק לחבר'); } catch (_) { say('לא הצלחתי להעתיק'); }
  }
  async function pictureShare() {
    const d = shareData(), c = document.createElement('canvas'); await drawCard(c, d);
    const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (!blob) return;
    const file = typeof File !== 'undefined' ? new File([blob], 'kingshot.png', { type: 'image/png' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'kingshot.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function drawCard(c, d) {
    const W = 1080, H = 1080, x = c.getContext('2d'), r = d.res, day = DayPlan.forDay(d.day); c.width = W; c.height = H;
    const art = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'assets/art/keyart.jpg'; });
    x.fillStyle = '#f4e2be'; x.fillRect(0, 0, W, H);
    if (art) { const s = Math.max(W / art.naturalWidth, 500 / art.naturalHeight); x.drawImage(art, (art.naturalWidth - W / s) / 2, (art.naturalHeight - 500 / s) / 2, W / s, 500 / s, 0, 0, W, 500); }
    const g = x.createLinearGradient(0, 330, 0, 505); g.addColorStop(0, 'rgba(244,226,190,0)'); g.addColorStop(1, '#f4e2be'); x.fillStyle = g; x.fillRect(0, 330, W, 176);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
    x.fillStyle = 'rgba(42,29,20,.72)'; x.fillRect(W / 2 - 280, 40, 560, 110); x.fillStyle = '#ffd56b'; x.font = '900 72px system-ui, Arial'; x.fillText('KINGSHOT', W / 2, 97);
    x.fillStyle = '#5a3e22'; x.font = '800 44px system-ui, Arial'; x.fillText(`יום ${day.no} · ${day.mapName}`, W / 2, 520);
    x.fillStyle = r.won ? '#1e3a8a' : '#b23a1e'; x.font = '900 190px system-ui, Arial'; x.direction = 'ltr'; x.fillText(F(r.score), W / 2, 660); x.direction = 'rtl';
    const col = { 2: '#16a34a', 1: '#eab308', 0: '#dc2626' }, s = 76, gap = 14, x0 = W / 2 + (9 * s + 8 * gap) / 2 - s;
    for (let i = 0; i < 9; i++) { x.fillStyle = i < r.squares.length ? col[r.squares[i]] : '#cdb98f'; x.fillRect(x0 - i * (s + gap), 780, s, s); }
    x.fillStyle = '#5a3e22'; x.font = '800 46px system-ui, Arial'; const st = Score.streakNow();
    x.fillText([r.won ? `🏰 ${r.castle}%` : `נפלתי בגל ${r.wave}`].concat(st > 1 ? [`🔥 ${st} ימים ברצף`] : []).join('   '), W / 2, 912);
    x.fillStyle = '#5c3700'; x.fillRect(0, H - 110, W, 110); x.fillStyle = '#ffe9b0'; x.font = '800 44px system-ui, Arial'; x.fillText('קרב חדש כל יום · תעברו אותי?', W / 2, H - 54);
  }

  // ---- streak, rank, tomorrow ----
  function week(day) {
    const s = Score.load(), d0 = day - DayPlan.date(day).getUTCDay(), L = 'אבגדהוש';
    return Array.from({ length: 7 }, (_, i) => { const d = d0 + i, x = s.days[d] && s.days[d].off, rest = DayPlan.isRest(d); return `<span class="${x ? 'on' : ''}${d === day ? ' now' : ''}"><i>${x ? (x.won ? '👑' : '⚔️') : rest ? '🕯️' : ''}</i>${L[i]}</span>`; }).join('');
  }
  function renderEnd(e, win) {
    const res = e.lastResult, info = e.lastInfo || {}; if (!res || !dom()) return;
    eng = e; $('ks-end').classList.remove('endless'); const R = e.run, day = e.day, box = $('ks-end'), q = s => box.querySelector(s);
    cur = { res, day: day ? day.day : DayPlan.today(), board: null, ghost: null };
    const parts = Score.of(res), today = !!(day && day.today), off = day ? Score.official(day.day) : null, avg = R.official ? Score.average(cur.day) : null;
    $('end-title').textContent = win ? 'ניצחון!' : `הטירה נפלה בגל ${res.wave}`;
    $('end-badge').textContent = win ? '🏆' : '💥';
    q('.ke-tag').textContent = R.official ? 'התוצאה הרשמית של היום' : today ? 'אימון' : day ? `קרב מ־${DayPlan.label(day.day)}` : 'משחק חופשי';
    q('.ke-tag').classList.toggle('off', !R.official);
    countUp(q('.ke-score'), res.score);
    const notes = [];
    if (info.titleUp) notes.push(`דרגה חדשה: ${info.titleUp}!`);
    if (info.record) notes.push('הכי הרבה שעשית אי פעם');
    else if (avg !== null) notes.push(res.score >= avg ? `${F(res.score - avg)} מעל הממוצע שלך` : `${F(avg - res.score)} מתחת לממוצע שלך`);
    if (!R.official && off && today) notes.push(res.score > off.score ? `${F(res.score - off.score)} מעל הרשמית שלך` : `הרשמית שלך: ${F(off.score)}`);
    q('.ke-note').textContent = notes.join(' · ');
    q('.ke-note').classList.toggle('up', !!(info.titleUp || info.record || (avg !== null ? res.score >= avg : off && res.score > off.score)));
    q('.ke-sq').textContent = squares(res.squares);
    q('.ke-parts').innerHTML = [['גלים', parts.waves], ['ניצחון', parts.win], [`טירה ${res.castle}%`, parts.castle], ['גלים בלי שריטה', parts.clean], ['זהב שנשאר', parts.gold]].filter(p => p[1] > 0).map(p => `<div><span>${p[0]}</span><b dir="ltr">+${F(p[1])}</b></div>`).join('');
    const c = Challenge.link, vs = q('.ke-vs');
    if (c && day && c.day === day.day) { const d = res.score - c.score; vs.style.display = ''; vs.className = 'ke-vs ' + (d > 0 ? 'win' : 'lose'); vs.textContent = d > 0 ? `עברת את ${c.name} ב־${F(d)} נקודות!` : d === 0 ? `תיקו מדויק עם ${c.name}` : `${c.name} עדיין לפניך ב־${F(-d)} נקודות`; } else vs.style.display = 'none';
    $('ke-share').textContent = c && day && c.day === day.day && (off || res).score > c.score ? `שלח ל־${c.name} את התוצאה 📤` : 'אתגר חבר 📤';
    $('ke-share').style.display = day ? '' : 'none'; $('ke-pic').style.display = day ? '' : 'none';
    $('restart-btn').textContent = today ? 'שחק שוב (אימון) 🔄' : 'שחק שוב 🔄'; $('restart-btn').className = 'secondary-btn';
    $('ke-ghost').style.display = 'none';
    if (day) {
      const packed = R.rec && Ghost.ON ? Ghost.pack(R.rec) : null;
      if (R.official) Ghost.keep(day.day, packed, res.score);
      const own = Ghost.own(day.day); if (own) offer({ g: own.g, name: 'אתה', own: true });
      if (c && c.code && c.day === day.day) Board.run(c.code).then(r => { if (r && r.ghost) offer({ g: r.ghost, name: nameOf(r.name || c.name, c.code), friend: true }); });
      drawBoard(null);
      if (R.official) Board.submit(day.day, res, packed).then(b => { if (cur && cur.res === res) drawBoard(b); });
      else Board.get(day.day).then(b => { if (cur && cur.res === res) drawBoard(b); });
    }
    const st = Score.streakNow(), t = Score.title();
    q('.ke-week').innerHTML = `<div class="ke-head">${st > 1 ? `🔥 ${st} ימים ברצף` : st === 1 ? '🔥 יום ראשון ברצף. מחר ממשיכים' : 'השבוע שלך'}</div><div class="ke-days">${week(DayPlan.today())}</div>`;
    q('.ke-rank').innerHTML = `<div><span>${t.name}</span><span>${t.next ? `עוד ${F(t.next - t.total)} ל${t.nextName}` : ''}</span></div><p><i style="width:${t.next ? Math.round(100 * (t.total - t.from) / (t.next - t.from)) : 100}%"></i></p>`;
    const n = DayPlan.forDay(DayPlan.today() + 1), nx = q('.ke-next');
    nx.innerHTML = `מחר: <b>${esc(n.mapName)}</b>, ${esc(n.planName)}<br><small>נפתח בעוד <span dir="ltr">${left()}</span></small>`;
    clearInterval(tick); if (!navigator.webdriver) tick = setInterval(() => { const x = nx.querySelector('small span'); if (x) x.textContent = left(); if ($('end-overlay').classList.contains('hidden')) clearInterval(tick); }, 1000);
    const card = document.querySelector('#end-overlay .card'); if (card) card.scrollTop = 0;
  }
  DailyResult.show = function (e, win) { renderEnd(e, win); };
  // falling in endless mode: no score, just how far
  const baseEnd = P.showEndOverlay;
  P.showEndOverlay = function (win) {
    const r = baseEnd.apply(this, arguments);
    if (this.endlessMode && dom()) {
      const b = $('ks-end'); b.classList.add('endless');
      $('end-title').textContent = 'מצב אינסופי'; b.querySelector('.ke-tag').textContent = 'החזקת עד'; b.querySelector('.ke-tag').classList.add('off');
      b.querySelector('.ke-score').textContent = String(this.waveIndex + 1); b.querySelector('.ke-note').textContent = 'גלים';
    }
    return r;
  };
  Score.ui = { shareText, drawCard, drawBoard, renderEnd, squares, nameOf };

  // ---- the first seconds of a battle: which day this is, and who to beat ----
  function hello(e) {
    if (!e.day || e.waveIndex > 0) return;
    const c = Challenge.link, st = Score.streakNow();
    if (c && c.day === e.day.day) e.showBanner(`⚔️ ${c.name} עם ${F(c.score)} נקודות. תעבור?`, 4);
    else if (Challenge.expired) e.showBanner('האתגר הזה נגמר. הנה הקרב של היום', 3.5);
    else e.showBanner(`יום ${e.day.no} · ${e.day.mapName}${st > 1 ? ` · 🔥 ${st}` : ''}`, 3.5);
  }
  const baseUpdate = P.update;
  P.update = function (dt) { const r = baseUpdate.apply(this, arguments); if (!this._helloed && this.state === 'playing') { this._helloed = true; hello(this);
      const c = Challenge.link; if (c && c.code && this.run && !this.run.official) Board.run(c.code).then(x => { if (x && x.ghost) Ghost.set(x.ghost, nameOf(x.name || c.name, c.code)); }); } return r; };
})();
