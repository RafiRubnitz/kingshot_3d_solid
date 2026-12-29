// =========================================================================
// 74. CHALLENGE A FRIEND + GHOST KING (2026-12-29).
// The share link carries the day and the score to beat: ?vs=<code>.<day>.<score>[.<name>] (base 36 numbers). The
// friend opens it straight into that same battle with the number on the HUD. A link up to 7 days old replays its own
// day as practice; an older one just opens today.
// Ghost: every run records the king's path (3 times a second) and what he built, per wave. In practice you can play
// beside the ghost of your own official run, a friend's, or a leader's: a see-through blue king who walks and builds
// where they did. Never during an official run: the first try of the day is yours alone.
// This part loads before the engine (it picks the day); the ghost hooks in after the page has loaded.
// `?challenge=0` = links ignored, `?ghost=0` = no recording, no ghost.
// =========================================================================
const Challenge = {
  ON: !/[?&]challenge=0\b/.test(location.search), MAX_AGE: 7, link: null, expired: false,

  parse() {
    if (!this.ON) return null;
    const v = new URLSearchParams(location.search).get('vs'); if (!v) return null;
    const m = /^([A-Za-z0-9]{0,12})\.([0-9a-z]{1,5})\.([0-9a-z]{1,4})(?:\.(.{1,40}))?$/.exec(v); if (!m) return null;
    const day = parseInt(m[2], 36), score = parseInt(m[3], 36), name = (m[4] || '').replace(/[<>&]/g, '').trim().slice(0, 14);
    if (!(score > 0 && score <= 20000)) return null;
    return { code: m[1], day, score, name: name || 'חבר' };
  },
  // called by the engine: the day to play
  day(today) {
    const c = this.parse(); if (!c) return today;
    if (c.day > today || c.day < today - this.MAX_AGE) { this.expired = c.day < today; return today; }
    this.link = c; return c.day;
  },
  target(eng) { const c = this.link; return c && eng.day && eng.day.day === c.day ? { name: c.name, score: c.score } : null; },
  make(day, score, name, code) {
    const u = new URL(location.href); u.search = ''; u.hash = '';
    return `${u.href}?vs=${code || ''}.${day.toString(36)}.${score.toString(36)}${name ? '.' + encodeURIComponent(name) : ''}`;
  }
};

// ---- ghost data: { v: 1, w: [ per wave { p: base64 of x,z byte pairs at 3/s, b: [[t, pad, level]], m: [[t, x, z]] } ] } ----
const Ghost = {
  ON: !/[?&]ghost=0\b/.test(location.search), HZ: 3, KEY: 'kingshot_ghost_v1', MAX: 23000,
  data: null, name: '',
  enc(v) { return Math.max(0, Math.min(255, Math.round((v + 64) * 2))); },
  dec(b) { return b / 2 - 64; },
  pack(rec) {
    const s = JSON.stringify({ v: 1, w: rec.map(w => ({ p: btoa(String.fromCharCode(...w.p)), b: w.b, m: w.m })) });
    return s.length <= this.MAX ? s : null;
  },
  unpack(s) {
    try {
      const o = typeof s === 'string' ? JSON.parse(s) : s; if (!o || o.v !== 1 || !Array.isArray(o.w) || o.w.length > 9) return null;
      return o.w.map(w => ({ p: Uint8Array.from(atob(String(w.p || '')), c => c.charCodeAt(0)), b: (w.b || []).filter(x => Array.isArray(x) && x.every(Number.isFinite)).slice(0, 80), m: (w.m || []).filter(x => Array.isArray(x) && x.every(Number.isFinite)).slice(0, 80) }));
    } catch (_) { return null; }
  },
  keep(day, packed, score) { if (packed) try { localStorage.setItem(this.KEY, JSON.stringify({ day, g: packed, score })); } catch (_) {} },
  own(day) { try { const o = JSON.parse(localStorage.getItem(this.KEY) || 'null'); return o && o.day === day ? o : null; } catch (_) { return null; } },
  set(packed, name) { this.data = packed ? this.unpack(packed) : null; this.name = this.data ? name : ''; return !!this.data; }
};
