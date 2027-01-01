// =========================================================================
// 86. THE FORGE (2027-01-01): where a player writes a sentence and watches it come alive. While typing, the land, the sky
// and the creatures appear on a small stage, and a row of tags says exactly what was understood (and which words were not).
// "Build" weighs the battle and opens it; the link of the page is the kingdom, so it can be sent as it is.
// Also here: the card before a kingdom's battle, its own score and end screen, sending it to a friend, and "my kingdoms"
// (kept on this device only). Nothing the player types leaves the device unless they send the link themselves.
// =========================================================================
const Forge = (() => {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), F = n => Math.round(n).toLocaleString('en-US'), $ = id => document.getElementById(id);
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, KEY = 'ks_kingdoms', api = { open: false };
  const mine = { load() { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; } }, save(a) { try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, 30))); } catch (_) {} },
    put(o) { const a = this.load(), i = a.findIndex(x => x.r === o.r), old = i >= 0 ? a.splice(i, 1)[0] : {}; a.unshift({ ...old, ...o, best: Math.max(old.best || 0, o.best || 0), at: Date.now() }); this.save(a); } };

  const SAMPLES = ['דרקון שגונב מגדלים', 'תרנגולות ענקיות בארץ הממתקים, בראשות בננה', 'פינגווינים שמחליקים משני צדדים בסופת שלג', 'חזירים מעופפים בחלל והבוס הוא אסלה', 'עכבישים קטנים שמתפצלים במבוך בלילה', 'שודדי ים ותמנון ענק על אי בים', 'רובוטים שמתפוצצים מכל הצדדים בעיר', 'רוחות רפאים שנעלמות בבית קברות', 'חתולים שיורקים אש בהר געש', 'דינוזאורים קופצים ביער'];
  function surprise() {
    const pick = a => a[Math.floor(Math.random() * a.length)], C = KW.C, ids = Object.keys(C), P = ['steal', 'split', 'fire', 'fly', 'blink', 'boom', 'hop', 'grow', 'burrow', 'eat', 'chill', 'heal', 'armor'];
    for (let i = 0; i < 20; i++) { const a = pick(ids), b = pick(ids), p = pick(P), l = pick(Object.keys(KW.B)); if (a === b || C[a].powers.includes(p)) continue; const d = KW.tell({ id: a, powers: [p] }).does, t = `${C[a].hp} ש${d} ב${KW.B[l].hn.replace(/^ה/, 'ארץ ה')}${Math.random() < 0.35 ? ' משני צדדים' : ''}${Math.random() < 0.3 ? ' בלילה' : ''}, והבוס הוא ${KW.one(b)}`, m = KW.make(t); if (m.k.units[0] && m.k.units[0].id === a && m.k.boss.id === b && !m.read.unknown.length) return t; } return pick(SAMPLES);
  }

  // ---- the stage: a little painted scene, sprites cached so that typing stays smooth ----
  const SP = new Map();
  function sprite(key, fig, o) { const n = o.frames || 8, size = o.px || 150; let s = SP.get(key); if (!s) { if (SP.size > 60) SP.clear(); s = { f: [], n, size }; SP.set(key, s); } return s; }
  function frame(s, fig, i, o) { if (!s.f[i]) { const c = document.createElement('canvas'); c.width = Math.round(s.size * 1.7); c.height = Math.round(s.size * 1.5); Clay.paint(c.getContext('2d'), fig, { x: c.width / 2, y: c.height * 0.9, size: s.size, yaw: o.yaw, t: i / s.n * (6.283 / (fig.w || 6)), phase: i / s.n * 6.283, fly: o.fly, tilt: 0.3 }); s.f[i] = c; } return s.f[i]; }
  class Stage {
    constructor(cv) { this.cv = cv; this.x = cv.getContext('2d'); this.k = null; this.t = 0; this.cast = []; this.on = false; }
    show(k) {
      const th = KLand.theme(k), same = this.k && this.k.lands.join() === k.lands.join(); this.th = th; this.k = k; const old = this.cast; this.cast = [];
      const kinds = k.units.concat([{ ...k.boss, boss: true }]); kinds.forEach((f, i) => { const fig = Clay.of(f, !!f.boss), key = fig.key + (Clay.flies(f) ? 'f' : ''), was = old.find(o => o.key === key); this.cast.push({ key, fig, f, boss: !!f.boss, fly: Clay.flies(f), born: was ? was.born : this.t, big: KW.powersOf(f).includes('big') ? 1.3 : KW.powersOf(f).includes('tiny') ? 0.66 : 1 }); });
      if (!same) { const r = KW.rng(KW.hash(k.lands.join('.'))), set = k.lands.flatMap(l => KLand.SET[l].filter(s => s[2] !== 'w' || th.liquid)); this.props = []; for (let i = 0; i < 9; i++) { const s = set[i % set.length], lump = new Clay.Lump(); KLand.P[s[0]](lump); let h = 0; for (let j = 1; j < lump.v.length; j += 3) h = Math.max(h, lump.v[j]); this.props.push({ key: 'p' + s[0], fig: { parts: [{ kind: '', i: 0, pv: [0, 0, 0], k: lump }], h, w: 1 }, x: (i + 0.2 + r() * 0.6) / 9, back: i % 3 !== 2, s: Math.min(1.5, 0.5 + h * 0.13) * (0.85 + r() * 0.3), born: this.t + i * 0.05 }); } this.flakes = Array.from({ length: 46 }, () => [r(), r(), 0.4 + r()]); }
    }
    start() { if (this.on) return; this.on = true; let last = 0; const go = ts => { if (!this.on) return; requestAnimationFrame(go); if (ts - last < 40) return; this.t += Math.min(0.1, (ts - last) / 1000 || 0.03); last = ts; this.draw(); }; requestAnimationFrame(go); }
    stop() { this.on = false; }
    draw() {
      const cv = this.cv, dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !this.k) return; if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const x = this.x, t = this.t, th = this.th, hz = h * 0.46, pop = b => { const q = Math.max(0, Math.min(1, (t - b) * 2.6)); return q >= 1 ? 1 : q * (1 + Math.sin(q * 3.14) * 0.35); }; x.setTransform(dpr, 0, 0, dpr, 0, 0);
      let g = x.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, th.skyColor); g.addColorStop(1, th.fogColor); x.fillStyle = g; x.fillRect(0, 0, w, hz + 2);
      if (['night', 'storm'].includes(this.k.sky) || this.k.lands.includes('space')) { x.fillStyle = '#fff'; for (const [a, b, c] of this.flakes) { x.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(t * c + a * 9)); x.fillRect(a * w, b * hz, 1.6, 1.6); } x.globalAlpha = 1; }
      if (this.k.sky === 'rainbow') ['#ff5a5a', '#ffa23c', '#ffe24a', '#5ad26a', '#4aa8ff', '#9a6aff'].forEach((c, i) => { x.strokeStyle = c; x.globalAlpha = 0.6; x.lineWidth = 5; x.beginPath(); x.arc(w * 0.5, hz + 30, w * 0.42 - i * 5, Math.PI, 0); x.stroke(); x.globalAlpha = 1; });
      x.fillStyle = Clay.mix(hx(th.valleyColor), hx(th.fogColor), 0.45); x.beginPath(); x.moveTo(0, hz + 3); for (let i = 0; i <= 12; i++) x.lineTo(i / 12 * w, hz - 8 - 9 * Math.sin(i * 1.7 + this.k.v) - 6 * Math.sin(i * 0.9)); x.lineTo(w, hz + 3); x.fill();
      g = x.createLinearGradient(0, hz, 0, h); g.addColorStop(0, Clay.mix(hx(th.valleyColor), hx(th.fogColor), 0.2)); g.addColorStop(1, th.valleyColor); x.fillStyle = g; x.fillRect(0, hz, w, h - hz);
      if (th.liquid) { x.fillStyle = th.liquid.stars ? '#14102e' : th.liquid.sky ? th.skyColor : th.liquid.glow || th.liquid.c; x.beginPath(); x.ellipse(w * 0.5, hz + 9, w * 0.56, 8, 0, 0, 7); x.fill(); }
      x.fillStyle = Clay.mix(hx(th.roadColor), '#000000', 0.2); x.fillRect(0, h * 0.72, w, h * 0.2); x.fillStyle = th.roadColor; x.fillRect(0, h * 0.735, w, h * 0.17);
      const put = (p, px, py, size, o) => { const s = sprite(p.key + (o.px || 150), p.fig, o), im = frame(s, p.fig, o.still ? 0 : Math.floor((t * (o.rate || 1) % 1) * s.n) % s.n, o), k = size / s.size * pop(p.born); if (k > 0) x.drawImage(im, px - im.width * k / 2, py - im.height * 0.9 * k, im.width * k, im.height * k); };
      for (const p of this.props) if (p.back) put(p, p.x * w, hz + 16, 62 * p.s, { still: 1, yaw: 0.5, frames: 1, px: 110 });
      // the march: everyone walks across, the crowned one last
      const small = this.cast.filter(c => !c.boss), boss = this.cast.find(c => c.boss), lane = h * 0.86, N = 6; if (small.length) for (let i = 0; i < N; i++) { const c = small[i % small.length], u = ((t * 0.045 + i / N) % 1), px = w * (1.12 - u * 1.24), dy = c.fly ? -h * 0.2 + Math.sin(t * 2 + i) * 5 : 0; x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(px, lane + (i % 2) * 9 - 2, 17 * c.big, 4, 0, 0, 7); x.fill(); put(c, px, lane + (i % 2) * 9 + dy, 54 * c.big, { yaw: -1.05, fly: c.fly, rate: 1.1 + (i % 3) * 0.12 }); }
      if (boss) { const bx = w * 0.3 + Math.sin(t * 0.5) * 10, by = h * 0.8 + (boss.fly ? -h * 0.16 + Math.sin(t * 1.7) * 7 : 0); x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(bx, h * 0.8, 46, 8, 0, 0, 7); x.fill(); put(boss, bx, by, h * 0.52, { yaw: 0.55, fly: boss.fly, px: 230, rate: 0.7 }); }
      for (const p of this.props) if (!p.back) put(p, p.x * w, h * 1.02, 74 * p.s, { still: 1, yaw: 0.4, frames: 1, px: 110 });
      const wx = { snow: ['#fff', 0.1, 2.6], embers: ['#ffb040', -0.12, 2.4], sand: ['#fff0c0', 0.02, 1.6], ash: ['#b8b0c8', 0.05, 2], rain: ['#d8e8ff', 0.9, 1.4], leaves: ['#e08a2a', 0.08, 3.4], petals: ['#ffc2dd', 0.07, 3.2], sprinkles: ['#ff6fa8', 0.08, 2.6], sparkle: ['#c8fbff', -0.02, 2.2], stars: ['#fff', -0.01, 1.6], fireflies: ['#dcff8a', -0.02, 2.8], pollen: ['#fff6c8', -0.02, 1.8] }[th.weather]; if (wx) { x.fillStyle = wx[0]; for (const [a, b, c] of this.flakes) { const yy = ((b + t * wx[1] * c) % 1 + 1) % 1, xx = (a + Math.sin(t * 0.6 + b * 9) * 0.02 + 1) % 1; x.globalAlpha = 0.75; if (wx[1] > 0.5) x.fillRect(xx * w, yy * h, 1, 9); else { x.beginPath(); x.arc(xx * w, yy * h, wx[2] * c * 0.7, 0, 7); x.fill(); } } x.globalAlpha = 1; }
    }
  }
  const hx = c => '#' + new THREE.Color(c).getHexString();

  // ---- the writing screen ----
  let root = null, stage = null, now = null, pal = false;
  function dom() {
    if (root) return root; root = document.createElement('div'); root.id = 'kf'; root.dir = 'rtl'; root.hidden = true;
    root.innerHTML = `<div class="kf-in"><div class="kf-top"><b>בנה ממלכה ממשפט</b><button type="button" class="kf-x" aria-label="סגור">✕</button></div>
      <canvas class="kf-stage" aria-hidden="true"></canvas><div class="kf-name"></div>
      <textarea class="kf-text" maxlength="140" rows="2" placeholder="דרקונים שגונבים מגדלים בארץ הקרח…" aria-label="המשפט שלך"></textarea>
      <div class="kf-got"></div><div class="kf-miss"></div>
      <div class="kf-row"><button type="button" class="kf-b kf-dice">🎲 תפתיע אותי</button><button type="button" class="kf-b kf-pal">מה אפשר לכתוב?</button></div><div class="kf-words" hidden></div>
      <div class="kf-foot"><button type="button" class="kf-go">⚒️ לבנות ולשחק</button></div><div class="kf-mine"></div></div><div class="kf-wait" hidden><div class="kf-ham">🔨</div><b></b><span>מודד כמה חזקים הם צריכים להיות, כדי שיהיה קרב ולא טיול</span></div>`;
    (document.getElementById('game-wrap') || document.body).appendChild(root); stage = new Stage(root.querySelector('.kf-stage'));
    const ta = root.querySelector('.kf-text'); ta.addEventListener('input', () => read(ta.value)); for (const ev of ['keydown', 'keyup', 'pointerdown', 'pointermove', 'touchstart', 'touchmove', 'wheel']) root.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); build(); } if (e.key === 'Escape') close(); });
    root.querySelector('.kf-x').addEventListener('click', close); root.querySelector('.kf-dice').addEventListener('click', () => { ta.value = surprise(); read(ta.value); }); root.querySelector('.kf-go').addEventListener('click', build);
    root.querySelector('.kf-pal').addEventListener('click', () => { pal = !pal; const w = root.querySelector('.kf-words'); w.hidden = !pal; if (pal && !w.firstChild) words(w, ta); });
    root.querySelector('.kf-mine').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { const o = mine.load()[+b.dataset.i]; if (o) location.href = link(o); } });
    return root;
  }
  const link = o => { const u = new URL(location.href); return `${u.origin}${u.pathname}?k=${Kingdom.enc(o.r)}&h=${o.h}${o.w ? '&w=' + Kingdom.enc(o.w) : ''}`; };
  function words(w, ta) {
    const add = t => { ta.value = (ta.value.trim() + ' ' + t).trim().slice(0, 140); read(ta.value); }, grp = (title, L) => { const d = document.createElement('div'); d.className = 'kf-g'; d.innerHTML = `<i>${title}</i>`; for (const [em, t, put] of L) { const b = document.createElement('button'); b.type = 'button'; b.textContent = em + ' ' + t; b.addEventListener('click', () => add(put || t)); d.appendChild(b); } w.appendChild(d); };
    grp('איפה', Object.values(KW.B).map(b => [b.em, b.hn.slice(1), 'ב' + (b.id === 'grave' ? 'בית קברות' : b.hn.replace(/^ה/, 'ארץ ה'))])); grp('מה הם עושים', Object.values(KW.T).map(p => [p.em, p.ht, 'ש' + p.ht])); grp('מאיפה, מתי וכמה קשה', [['🚪', 'משני צדדים'], ['🚪', 'משלושה צדדים'], ['🚪', 'מכל הצדדים'], ['🛤️', 'במבוך'], ...Object.values(KW.SKY).map(s => [s[0], s[3], s[3] === 'לילה' ? 'בלילה' : 'ב' + s[3]]), ['🎚️', 'קל'], ['🎚️', 'קשה'], ['🎚️', 'סיוט']]); grp('מי בא (אפשר גם אמוג׳י)', Object.values(KW.C).map(c => [c.em, c.hp]));
  }
  function read(text) {
    const m = KW.make(text); now = { ...m, text: text.trim() }; stage.show(m.k); const rude = KW.rude(text); now.rude = rude; root.querySelector('.kf-name').textContent = KW.name(m.k);
    root.querySelector('.kf-got').innerHTML = KW.chips(m.k, { ...m.read, lang: 'he' }).map(c => `<span class="${c.auto ? 'auto' : ''}${c.boss ? ' boss' : ''}">${c.em} ${esc(c.t)}</span>`).join('');
    const u = m.read.unknown.slice(0, 6); root.querySelector('.kf-miss').innerHTML = rude ? 'את המילים האלה לא אראה לאף אחד. הממלכה תקבל את השם שלמעלה.' : u.length ? `לא הכרתי: <b>${u.map(esc).join(', ')}</b>` : text.trim() && m.k.drew.length ? 'מה שבמסגרת מקווקוות הוא השלמה שלי. אפשר לכתוב אחרת.' : '';
  }
  function open(text) {
    dom(); if (api.open) return; api.open = true; root.hidden = false; const ta = root.querySelector('.kf-text'); if (typeof text === 'string') ta.value = text; if (!ta.value) ta.value = SAMPLES[Math.floor(Math.random() * SAMPLES.length)]; read(ta.value); stage.start();
    const L = mine.load(); root.querySelector('.kf-mine').innerHTML = L.length ? '<i>הממלכות שלי</i>' + L.slice(0, 8).map((o, i) => `<button type="button" data-i="${i}"><b>${esc(o.n)}</b><span>${o.best ? F(o.best) + ' נק׳' : 'עוד לא שוחקה'}</span></button>`).join('') : ''; if (!('ontouchstart' in window)) { ta.focus(); ta.select(); }
  }
  function close() { if (!api.open) return; api.open = false; root.hidden = true; stage.stop(); }
  function build() {
    if (!now || root.classList.contains('busy')) return; root.classList.add('busy'); const w = root.querySelector('.kf-wait'); w.hidden = false; w.querySelector('b').textContent = `בונה את ${KW.name(now.k)}`; root.querySelector('.kf-text').blur();
    setTimeout(() => { try { const K = Kingdom.make(now.recipe), text = now.rude ? '' : now.text, h = (Math.round(K.def.hpMult * 100) + K.cut * 1e4).toString(36); mine.put({ r: now.recipe, h, w: text, n: K.k.name, mine: 1 }); location.href = Kingdom.link(K, text); } catch (e) { console.error(e); root.classList.remove('busy'); w.hidden = true; root.querySelector('.kf-miss').textContent = 'משהו השתבש בבנייה. נסה לשנות מילה.'; } }, 120);
  }

  // ---- the card before the battle ----
  let card = null; const FREE = () => /[?&]intro=0/.test(location.search) || (navigator.webdriver && !/[?&]intro=1/.test(location.search));
  function intro() {
    const K = Kingdom.cur, foes = K.T.units.filter(t => !t.young).concat([K.T.boss]), fr = Kingdom.from; api.card = true; card = document.createElement('div'); card.id = 'kc'; card.dir = 'rtl';
    card.innerHTML = `<div class="kc-in">${fr ? `<div class="kc-fr">${esc(fr.name || 'חבר')} החזיק כאן <b>${F(fr.score)}</b> נקודות. תעבור אותו?</div>` : ''}<h2>${esc(K.k.name)}</h2>${Kingdom.text ? `<p class="kc-say">״${esc(Kingdom.text)}״</p>` : ''}<div class="kc-foes">${foes.map(t => { const d = EnemyRegistry.get(t.key), say = KW.tell({ id: t.f.id, powers: KW.powersOf(t.f).filter(p => p !== 'many') }); return `<div class="${t.boss ? 'boss' : ''}"><img src="${d.portrait}" alt="" /><b>${t.boss ? '👑 ' + esc(KW.one(t.f.id)) : esc(say.name)}</b><span>${esc((t.boss ? KW.does1({ id: t.f.id, powers: KW.powersOf(t.f) }) : say.does) || (t.boss ? 'בראש הצבא' : 'באים בהמונים'))}</span></div>`; }).join('')}</div><button type="button" class="kf-go">⚔️ לקרב</button></div>`;
    (document.getElementById('game-wrap') || document.body).appendChild(card); const go = () => { api.card = false; card.remove(); }; card.querySelector('.kf-go').addEventListener('click', go); for (const ev of ['pointerdown', 'pointermove', 'touchstart', 'touchmove']) card.addEventListener(ev, e => e.stopPropagation(), { passive: true }); window.addEventListener('keydown', function f(e) { if (e.key === 'Enter' && api.card) { go(); window.removeEventListener('keydown', f); } });
  }

  // ---- score of a kingdom: 10,000 at most ----
  const WAVE = 500, CLEAN = 200, WIN = 2000;
  function score(eng, won) { const R = eng.run || { lost: [] }, n = Kingdom.WN, c = won ? n : Math.min(n, eng.waveIndex); let clean = 0; for (let i = 0; i < c; i++) if (!(R.lost[i] > 0)) clean++; const castle = won ? Math.round(3000 * Math.max(0, Math.min(1, eng.castleHp / Math.max(1, eng.castleMaxHp)))) : 0, gold = won ? Math.min(800, Math.round((eng.coins + eng.coinDrops.reduce((a, b) => a + b.val, 0)) * 2)) : 0, part = won || eng.waveState !== 'active' ? 0 : Math.round(WAVE * 0.8 * Math.max(0, Math.min(1, (eng.totalKills - (R.kills0 || 0)) / Math.max(1, WAVES[Math.min(eng.waveIndex, n - 1)].groups.reduce((a, g) => a + g.count, 0))))); return { c, clean, castle, gold, part, won, total: c * WAVE + clean * CLEAN + (won ? WIN : 0) + castle + gold + part }; }
  api.score = score;

  function end(eng, won) {
    const s = score(eng, won), K = Kingdom.cur, q = new URLSearchParams(location.search), rec = mine.load().find(x => x.r === K.recipe), before = rec ? rec.best || 0 : 0, fr = Kingdom.from; mine.put({ r: K.recipe, h: q.get('h') || (Math.round(K.def.hpMult * 100) + K.cut * 1e4).toString(36), w: Kingdom.text, n: K.k.name, best: s.total }); api.last = s;
    const host = document.querySelector('#end-overlay .card'); let b = $('kk-end'); if (!b) { b = document.createElement('div'); b.id = 'kk-end'; b.dir = 'rtl'; host.insertBefore(b, host.firstChild); host.classList.add('kk-on'); }
    const sq = Array.from({ length: Kingdom.WN }, (_, i) => i < s.c ? ((eng.run && eng.run.lost[i] > 0) ? '🟨' : '🟩') : i === s.c && !won ? '🟥' : '⬛').join(''), vs = fr ? (s.total > fr.score ? `עברת את ${esc(fr.name || 'החבר שלך')} ב־<b>${F(s.total - fr.score)}</b>!` : s.total === fr.score ? 'תיקו מדויק.' : `חסרו <b>${F(fr.score - s.total)}</b> כדי לעבור את ${esc(fr.name || 'החבר שלך')}.`) : before && s.total > before ? `שיא חדש כאן. הקודם היה ${F(before)}.` : before ? `השיא שלך כאן: ${F(before)}.` : '';
    const row = (t, v) => v ? `<div><span>${t}</span><b>${F(v)}</b></div>` : '', saved = eng._kSaved ? `החזרת ${eng._kSaved === 1 ? 'מגדל גנוב אחד' : eng._kSaved + ' מגדלים גנובים'}. ` : '', lost = eng._kLost ? `${eng._kLost === 1 ? 'מגדל אחד נגנב' : eng._kLost + ' מגדלים נגנבו'} ולא חזר${eng._kLost === 1 ? '' : 'ו'} שלם${eng._kLost === 1 ? '' : 'ים'}.` : '';
    b.innerHTML = `<div class="kk-tag">${won ? '👑 החזקת את' : '💥 נפלת ב'}${won ? ' ' : 'גל ' + (s.c + 1) + ' ב'}${esc(K.k.name)}</div><div class="kk-n" dir="ltr">${F(s.total)}</div><div class="kk-sq">${sq}</div>${vs ? `<div class="kk-vs">${vs}</div>` : ''}<div class="kk-parts">${row('גלים שעברת', s.c * WAVE + s.part)}${row('גלים בלי מכה לטירה', s.clean * CLEAN)}${row('ניצחון', won ? WIN : 0)}${row('הטירה שנשארה', s.castle)}${row('זהב שנשאר', s.gold)}</div>${saved || lost ? `<div class="kk-coach">${saved}${lost}</div>` : ''}<button type="button" class="primary-btn kk-send">⚔️ לשלוח לחבר שינסה לעבור</button><button type="button" class="secondary-btn kk-again">🔄 עוד פעם</button><button type="button" class="secondary-btn kk-new">⚒️ לכתוב ממלכה חדשה</button><button type="button" class="ke-link kk-day">לקרב של היום</button>`;
    b.querySelector('.kk-again').addEventListener('click', () => eng.restartActive()); b.querySelector('.kk-new').addEventListener('click', () => open('')); b.querySelector('.kk-day').addEventListener('click', () => { location.href = location.pathname; }); b.querySelector('.kk-send').addEventListener('click', e => send(e.currentTarget, s));
  }
  async function send(btn, s) {
    const K = Kingdom.cur, name = typeof Board !== 'undefined' ? Board.name() : '', url = Kingdom.link(K, Kingdom.text, s.total, name), text = `${Kingdom.text ? `״${Kingdom.text}״\n` : ''}${s.won ? '👑' : '💥'} ${F(s.total)} נקודות ב${K.k.name}. אותו קרב בדיוק, תנסה לעבור אותי:`, old = btn.textContent, say = m => { btn.textContent = m; setTimeout(() => { btn.textContent = old; }, 2200); };
    if (navigator.share) { try { await navigator.share({ text, url }); } catch (_) {} return; } try { await navigator.clipboard.writeText(text + '\n' + url); say('הועתק ✓ עכשיו להדביק לחבר'); } catch (_) { say('לא הצלחתי להעתיק'); }
  }

  // ---- into the game ----
  const css = document.createElement('style'); css.textContent = `
#kf,#kc{position:absolute;inset:0;z-index:60;font-family:inherit;color:#fff6e0}#kf[hidden],.kf-wait[hidden],.kf-words[hidden]{display:none!important}
#kf{background:linear-gradient(180deg,#2a1a3a,#170f26 60%);overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y}.kf-in{max-width:520px;margin:0 auto;padding:calc(10px + env(safe-area-inset-top)) 14px 28px;display:flex;flex-direction:column;gap:9px}
.kf-top{display:flex;justify-content:space-between;align-items:center;font-size:19px}.kf-x{width:40px;height:40px;border-radius:12px;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:17px;cursor:pointer}
.kf-stage{width:100%;height:min(34vh,270px);border-radius:20px;border:3px solid #e6b84f;box-shadow:0 10px 30px rgba(0,0,0,.5);display:block}.kf-name{text-align:center;font-size:23px;font-weight:900;color:#ffe08a;text-shadow:0 2px 0 #000;margin-top:-4px}
.kf-text{width:100%;box-sizing:border-box;border-radius:16px;border:3px solid #e6b84f;background:#fffaf0;color:#2b2118;font-weight:800;font-size:18px;line-height:1.35;font-family:inherit;padding:11px 13px;resize:none}.kf-text:focus{outline:3px solid #7cc4ff}
.kf-got{display:flex;flex-wrap:wrap;gap:6px}.kf-got span{background:#3a2a54;border:2px solid #8f6fd0;border-radius:11px;padding:5px 9px;font-size:13.5px;font-weight:700}.kf-got .boss{background:#5c1f2c;border-color:#ff8a6a}.kf-got .auto{border-style:dashed;opacity:.72}
.kf-miss{font-size:13.5px;color:#ffc9a0;min-height:18px}.kf-row{display:flex;gap:8px}.kf-b{flex:1;min-height:44px;border-radius:13px;border:2px solid #7a63a8;background:#35264d;color:#fff;font-weight:800;font-size:14.5px;font-family:inherit;cursor:pointer}
.kf-go{width:100%;min-height:56px;border-radius:17px;border:3px solid #fff0b8;background:linear-gradient(180deg,#ffb52e,#e07a10);color:#3a1c00;font-weight:900;font-size:20px;font-family:inherit;box-shadow:0 6px 0 #8a4406;cursor:pointer}.kf-go:active{transform:translateY(4px);box-shadow:0 2px 0 #8a4406}.kf-foot{position:sticky;bottom:10px;z-index:2}
.kf-words{max-height:38vh;overflow-y:auto;background:rgba(0,0,0,.28);border-radius:14px;padding:8px 10px}.kf-g{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.kf-g i{width:100%;font-style:normal;font-size:12.5px;color:#d8c8f4}.kf-g button{border:0;border-radius:10px;background:#4a3868;color:#fff;font-weight:700;font-size:13px;font-family:inherit;padding:8px 9px;cursor:pointer}
.kf-mine{display:flex;flex-wrap:wrap;gap:7px;margin-top:6px}.kf-mine i{width:100%;font-style:normal;font-size:13px;color:#d8c8f4}.kf-mine button{flex:1 1 46%;text-align:right;border:2px solid #5d4a80;border-radius:12px;background:#2a1e3e;color:#fff;padding:8px 10px;font-family:inherit;cursor:pointer}.kf-mine b{display:block;font-size:14px}.kf-mine span{font-size:12px;color:#ffe08a}
.kf-wait{position:fixed;inset:0;background:rgba(18,10,30,.93);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;padding:24px;font-size:15px;z-index:3}.kf-wait b{font-size:24px;color:#ffe08a}.kf-ham{font-size:64px;animation:kfh .55s ease-in infinite alternate;transform-origin:85% 85%}@keyframes kfh{from{transform:rotate(-38deg)}to{transform:rotate(18deg)}}
#kf-open{position:absolute;left:8px;bottom:calc(74px + env(safe-area-inset-bottom));z-index:6;min-height:38px;border-radius:13px;border:2px solid #ffe08a;background:linear-gradient(180deg,#7a3fd0,#4a1f96);color:#fff;font-weight:800;font-size:13.5px;font-family:inherit;padding:0 11px;cursor:pointer;pointer-events:auto;box-shadow:0 4px 0 #2a0f5c}#kf-open.small span{display:none}
#kc{display:flex;align-items:flex-end;justify-content:center;background:linear-gradient(180deg,rgba(10,6,20,.15),rgba(10,6,20,.72));padding:14px 12px calc(18px + env(safe-area-inset-bottom))}.kc-in{width:100%;max-width:460px;background:rgba(32,20,48,.94);border:3px solid #e6b84f;border-radius:22px;padding:15px 15px 16px;text-align:center;max-height:82vh;overflow-y:auto}#kc h2{margin:2px 0 4px;font-size:25px;color:#ffe08a}.kc-say{margin:0 0 10px;font-size:15.5px;line-height:1.4}.kc-fr{background:#5c1f2c;border-radius:12px;padding:8px 10px;margin-bottom:9px;font-size:15px}
.kc-foes{display:flex;gap:8px;justify-content:center;margin-bottom:14px;flex-wrap:wrap}.kc-foes div{flex:1 1 76px;max-width:128px;background:#3a2a54;border-radius:14px;padding:7px 5px}.kc-foes .boss{background:#5c1f2c}.kc-foes img{width:64px;height:64px;border-radius:12px;display:block;margin:0 auto 4px}.kc-foes b{display:block;font-size:13.5px}.kc-foes span{font-size:12px;color:#dccdf2}
.card.kk-on>*:not(#kk-end){display:none!important}.kk-tag{font-size:17px;font-weight:900}.kk-n{font-size:52px;font-weight:900;line-height:1.1;color:#b45309}.kk-sq{font-size:21px;letter-spacing:2px;margin:3px 0 8px}.kk-vs{background:#fde68a;border-radius:12px;padding:8px;font-weight:700;margin-bottom:8px}.kk-parts div{display:flex;justify-content:space-between;font-size:14.5px;padding:2px 6px}.kk-parts{margin-bottom:10px}.kk-coach{font-size:14px;background:rgba(91,62,34,.12);border-radius:12px;padding:8px 10px;margin-bottom:10px}`;
  document.head.appendChild(css);

  if (typeof GameEngine !== 'undefined') {
    const P = GameEngine.prototype, up0 = P.update, show0 = DailyResult.show, bank0 = P.bankedScore, tgt0 = P.scoreTarget, plan0 = P.renderPlan, pause0 = P.togglePause;
    // the battle waits while the player writes or reads the card
    P.update = function (dt) { if (api.open || api.card) { if (api.card) { this.globalTime += dt; this.sceneMgr.updateCamera(dt, this.king.x, this.king.y, this.king.z, false); if (this.worldMap.updateClouds) this.worldMap.updateClouds(this.globalTime); } return; } if (!this._kfBtn) hud(this); if (SHOT && !this._shot) shot(this); const r = up0.apply(this, arguments), b = this._kfBtn; if (b && b !== true) { const s = this.waveIndex > 0 || this.waveState !== 'prep'; if (s !== b._s) { b._s = s; b.classList.toggle('small', s); } } return r; };
    DailyResult.show = function (eng, win) { if (Kingdom.on) return end(eng, win); return show0.apply(this, arguments); };
    P.bankedScore = function () { if (!Kingdom.on) return bank0.apply(this, arguments); const R = this.run, c = Math.min(Kingdom.WN, this.waveIndex); let n = c * WAVE; for (let i = 0; i < c; i++) if (!(R.lost[i] > 0)) n += CLEAN; return n; };
    P.scoreTarget = function () { if (!Kingdom.on) return tgt0.apply(this, arguments); return Kingdom.from ? { name: Kingdom.from.name || 'חבר', score: Kingdom.from.score } : null; };
    P.renderPlan = function () { const r = plan0.apply(this, arguments); if (Kingdom.on) { $('plan-title').textContent = Kingdom.cur.k.name; $('plan-desc').textContent = Kingdom.text ? `״${Kingdom.text}״` : 'ממלכה ששחקן בנה ממשפט אחד.'; } return r; };
    P.togglePause = function () { const r = pause0.apply(this, arguments), el = document.querySelector('#pause-overlay .subtitle'); if (Kingdom.on && el && this.state === 'paused') el.textContent = `${Kingdom.cur.k.name} מחכה לך.`; return r; };
    // ?shot=<wave>.<seconds>: a picture of a kingdom in the middle of a wave (towers up, king beside the crowd, no buttons). For tools only.
    const SHOT = Kingdom.on && /[?&]shot=(\d)\.(\d+)/.exec(location.search);
    function shot(eng) { if (eng.globalTime < 0.05 || eng.state !== 'playing') return; eng._shot = true; eng.castleHp = eng.castleMaxHp = 1e6; for (const p of eng.pads) if (TOWER_STATS[p.type]) { p.level = 2; eng.rebuildPadMesh(p); } eng.waveIndex = +SHOT[1] - 1; eng.startNextWave(false); for (let i = 0; i < SHOT[2] * 20; i++) { for (const e of eng.enemies) e.hp = e.maxHp; up0.call(eng, 0.05); } const L = eng.enemies.filter(e => !e.dead), b = L.find(e => e.def.isBoss) || L.sort((a, c) => c.dist - a.dist)[L.length >> 1]; if (b) { eng.king.x = b.x + 3; eng.king.z = b.z + 9; } document.querySelector('.hud').style.display = 'none'; for (const id of ['world-labels', 'wave-banner']) $(id).style.visibility = 'hidden'; document.querySelectorAll('[id*=coach],#onb-bubble,#onb-edge').forEach(x => { x.style.display = 'none'; }); eng.sceneMgr.shake = 0; for (let i = 0; i < 60; i++) eng.sceneMgr.updateCamera(0.05, eng.king.x, eng.king.y, eng.king.z, false); P.update = function () { this.globalTime += 0.016; }; }
    function hud(eng) {
      eng._kfBtn = true; const host = document.querySelector('.hud'), pause = document.querySelector('#pause-overlay .card'); if (host) { const b = document.createElement('button'); b.type = 'button'; b.id = 'kf-open'; b.title = 'בנה ממלכה ממשפט'; b.innerHTML = '⚒️ <span>בנה ממלכה</span>'; b.addEventListener('click', e => { e.stopPropagation(); open(Kingdom.on ? Kingdom.text || '' : ''); }); host.appendChild(b); eng._kfBtn = b; }
      if (pause) { const mk = (t, f) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary-btn'; b.textContent = t; b.addEventListener('click', f); pause.insertBefore(b, pause.querySelector('.feedback-open-btn')); }; mk('⚒️ לבנות ממלכה ממשפט', () => open('')); if (Kingdom.on) mk('לקרב של היום', () => { location.href = location.pathname; }); }
      const eb = document.querySelector('#ks-end .ke-btns') || null; if (!Kingdom.on) { const at = document.querySelector('#end-overlay .card'); if (at) { const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary-btn'; b.id = 'kf-end'; b.textContent = '⚒️ לבנות ממלכה משלך ממשפט אחד'; b.addEventListener('click', () => open('')); at.insertBefore(b, at.querySelector('.feedback-open-btn')); } }
    }
    if (Kingdom.on) { document.title = `${Kingdom.cur.k.name} · Kingshot`; if (!FREE()) intro(); } else if (/[?&]forge=1\b/.test(location.search)) open('');
  }
  return Object.assign(api, { open_: open, close, build, intro, end, mine, surprise, Stage, SAMPLES, now: () => now });
})();
