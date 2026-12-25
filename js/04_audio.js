// =========================================================================
// 4. AUDIO SYSTEM (Single Responsibility)
// Real CC0 sounds + battle music from assets/audio (see docs/AUDIO.md).
// Nothing plays before the first tap/key (unlock), as browsers and iOS require.
// The 🔊 button cycles: everything -> sound effects only -> silent; the choice is
// remembered in localStorage ('ks_audio'). If a file is missing, the old synth tone plays.
// =========================================================================
const AUDIO_FILES = ['bow', 'cannon', 'boom', 'frost', 'arcane', 'coin', 'tick', 'build', 'upgrade',
  'hit1', 'hit2', 'castle', 'wave', 'victory', 'defeat', 'music_battle'];
// per sound: volume, minimum gap between two plays (s), max overlapping copies
const AUDIO_MIX = {
  bow: [0.35, 0.06, 4], cannon: [0.55, 0.08, 3], boom: [0.6, 0.07, 3], frost: [0.45, 0.1, 2],
  arcane: [0.35, 0.08, 3], coin: [0.35, 0.09, 2], tick: [0.25, 0.04, 2], build: [0.8, 0, 2],
  upgrade: [0.7, 0, 2], hit1: [0.3, 0.05, 3], hit2: [0.3, 0.05, 3], castle: [0.8, 0.15, 2],
  wave: [0.7, 0, 1], victory: [0.9, 0, 1], defeat: [0.9, 0, 1]
};
const AUDIO_MODES = ['all', 'sfx', 'off'];
const AUDIO_ICONS = { all: '🔊', sfx: '🔉', off: '🔇' };

class AudioSystem {
  constructor() {
    this.ctx = null;
    this.mode = AUDIO_MODES.includes(this._load()) ? this._load() : 'all';
    this.muted = this.mode === 'off';
    this.raw = {};      // name -> ArrayBuffer (fetched early, decoded after unlock)
    this.buf = {};      // name -> AudioBuffer
    this.last = {};     // name -> ctx time of last play
    this.live = {};     // name -> playing copies
    this.music = null;
    this._fetchAll();
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {});
      else this.ctx.resume().catch(() => {});
    });
  }
  _load() { try { return localStorage.getItem('ks_audio'); } catch (e) { return null; } }
  _save() { try { localStorage.setItem('ks_audio', this.mode); } catch (e) {} }
  get icon() { return AUDIO_ICONS[this.mode]; }

  _fetchAll() {
    if (typeof fetch !== 'function') return;
    const v = (window.KS_VERSION ? '?v=' + window.KS_VERSION : '');
    const get = n => fetch(`assets/audio/${n}.mp3${v}`).then(r => r.ok ? r.arrayBuffer() : null)
      .then(ab => { if (ab) { this.raw[n] = ab; this._decode(n); } }).catch(() => {});
    // Perf (download): the 640 KB battle music no longer races the 3D models during the loading
    // screen. It is fetched once the models are in (or after 12 s), and only while the sound mode
    // plays music; switching to 🔊 fetches it then. Music starts as before, on decode after unlock.
    // ?lazymusic=0 = old (fetch everything at once).
    const lazy = new URLSearchParams(location.search).get('lazymusic') !== '0';
    AUDIO_FILES.forEach(n => { if (!(lazy && n === 'music_battle')) get(n); });
    if (!lazy) return;
    const t0 = Date.now();
    this._musicCheck = () => {
      if (!this._musicCheck || this.mode !== 'all') return;
      const p = typeof ModelLibrary !== 'undefined' && ModelLibrary.progress ? ModelLibrary.progress() : 1;
      if (p < 1 && Date.now() - t0 < 12000) return;
      clearInterval(this._musicTimer); this._musicCheck = null; get('music_battle');
    };
    this._musicTimer = setInterval(() => this._musicCheck && this._musicCheck(), 250);
  }
  _decode(n) {
    if (!this.ctx || !this.raw[n] || this.buf[n]) return;
    const ab = this.raw[n]; this.raw[n] = null;
    const done = b => { this.buf[n] = b; if (n === 'music_battle') this._startMusic(); };
    try {
      const p = this.ctx.decodeAudioData(ab, done, () => {});
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain(); this.musicGain.connect(this.master);
      this._applyMode(true);
      Object.keys(this.raw).forEach(n => this._decode(n));
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  _applyMode(instant) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = instant ? 0.001 : 0.25;
    this.sfxGain.gain.setTargetAtTime(this.mode === 'off' ? 0 : 1, t, k);
    this.musicGain.gain.setTargetAtTime(this.mode === 'all' ? 0.32 : 0, t, k);
  }
  // Cycles all -> sfx only -> off. Returns true when fully silent (old callers expect a bool).
  toggleMute() {
    this.mode = AUDIO_MODES[(AUDIO_MODES.indexOf(this.mode) + 1) % AUDIO_MODES.length];
    this.muted = this.mode === 'off';
    this._save(); this._applyMode(false);
    if (this._musicCheck) this._musicCheck();
    return this.muted;
  }

  _startMusic() {
    if (this.music || !this.buf.music_battle || !this.ctx) return;
    const s = this.ctx.createBufferSource();
    const b = this.buf.music_battle; s.buffer = b; s.loop = true;
    // MP3 adds a few ms of silence at both ends; loop the 64 s musical phrase itself.
    const lead = 0.026;
    if (b.duration > 64 + lead) { s.loopStart = lead; s.loopEnd = 64 + lead; }
    s.connect(this.musicGain); s.start(0, lead);
    this.music = s;
  }
  musicDuck(on) {
    if (!this.ctx) return;
    this.musicGain.gain.setTargetAtTime(this.mode === 'all' ? (on ? 0.08 : 0.32) : 0, this.ctx.currentTime, 0.3);
  }

  // Returns true if the sample played, false so callers can fall back to the synth.
  play(name, rate = 1) {
    if (!this.ctx || this.mode === 'off') return this.mode === 'off';
    const b = this.buf[name]; if (!b) return false;
    const [vol, gap, maxLive] = AUDIO_MIX[name] || [0.5, 0, 3];
    const now = this.ctx.currentTime;
    if (now - (this.last[name] || -9) < gap || (this.live[name] || 0) >= maxLive) return true;
    this.last[name] = now; this.live[name] = (this.live[name] || 0) + 1;
    const s = this.ctx.createBufferSource(); s.buffer = b;
    s.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const g = this.ctx.createGain(); g.gain.value = vol;
    s.connect(g); g.connect(this.sfxGain);
    s.onended = () => { this.live[name] = Math.max(0, (this.live[name] || 1) - 1); };
    s.start(now);
    return true;
  }

  playTone(freq, endFreq, dur, type = 'triangle', vol = 0.07, delay = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, endFreq), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.sfxGain || this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  shoot(heavy = false) {
    if (this.play(heavy ? 'cannon' : 'bow')) return;
    if (heavy) this.playTone(230, 85, 0.14, 'sawtooth', 0.07);
    else this.playTone(620 + Math.random() * 90, 260, 0.07, 'triangle', 0.04);
  }
  frost() { if (!this.play('frost')) this.playTone(880, 1280, 0.12, 'sine', 0.045); }
  arcane() { if (!this.play('arcane')) this.frost(); }
  coin() {
    if (this.play('coin')) return;
    this.playTone(900, 1360, 0.08, 'sine', 0.055);
    this.playTone(1240, 1680, 0.1, 'sine', 0.04, 0.04);
  }
  payTick() { if (!this.play('tick')) this.playTone(520, 690, 0.04, 'square', 0.02); }
  build(upgrade = false) {
    if (this.play(upgrade ? 'upgrade' : 'build')) { if (upgrade) this.play('build', 1.2); return; }
    this.playTone(330, 440, 0.1, 'triangle', 0.08);
    this.playTone(440, 660, 0.12, 'triangle', 0.08, 0.07);
    this.playTone(660, 880, 0.18, 'triangle', 0.09, 0.15);
  }
  boom() {
    if (this.play('boom')) return;
    this.playTone(145, 36, 0.28, 'sawtooth', 0.1);
    this.playTone(90, 28, 0.34, 'triangle', 0.09, 0.02);
  }
  hitEnemy() {
    if (this.play(Math.random() < 0.5 ? 'hit1' : 'hit2')) return;
    this.playTone(190 + Math.random() * 55, 90, 0.045, 'square', 0.018);
  }
  castleHit() { if (!this.play('castle')) this.playTone(105, 42, 0.24, 'sawtooth', 0.13); }
  waveHorn() {
    if (this.play('wave')) return;
    this.playTone(196, 196, 0.26, 'sawtooth', 0.065);
    this.playTone(261, 261, 0.38, 'sawtooth', 0.075, 0.18);
  }
  endJingle(win) { this.musicDuck(true); this.play(win ? 'victory' : 'defeat'); }
}
