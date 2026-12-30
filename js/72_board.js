// =========================================================================
// 72. TODAY'S BOARD (2026-12-29): the official score goes to the game's Supabase project and comes back as a place
// among today's players. Anonymous: a random id made on this device, and a nickname only if the player types one.
// The database side is docs/sql/day_scores.sql (the table is closed; only its functions answer). If those functions
// aren't there, or there is no network, everything else works and this part stays out of sight.
// An unsent score waits on the device and goes out on the next visit. `?board=0` = off.
// =========================================================================
const Board = {
  ON: !/[?&]board=0\b/.test(location.search) && !window.KS_PREVIEW, missing: false,     // a preview page never sends scores
  BASE: 'https://upyoqgwlpxrhevsrqeul.supabase.co/rest/v1/rpc/', KEY: 'sb_publishable_3cq9voWCoyTez9N7Kp0mPg_QncJs46D',
  PENDING: 'kingshot_pending_v1',

  player() {
    let id = null; try { id = localStorage.getItem('kingshot_player'); } catch (_) {}
    if (!/^[0-9a-f-]{36}$/.test(id || '')) {
      const b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
      const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
      id = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
      try { localStorage.setItem('kingshot_player', id); } catch (_) {}
    }
    return id;
  },
  name() { try { return localStorage.getItem('kingshot_name') || ''; } catch (_) { return ''; } },
  setName(n) { n = String(n || '').replace(/[<>&]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14); try { localStorage.setItem('kingshot_name', n); } catch (_) {} return n; },

  async rpc(fn, body) {
    if (!this.ON || this.missing) throw new Error('off');
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ctl && setTimeout(() => ctl.abort(), 7000);
    try {
      const r = await fetch(this.BASE + fn, { method: 'POST', headers: { apikey: this.KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined });
      if (r.status === 404) { this.missing = true; throw new Error('missing'); }
      if (!r.ok) { const e = new Error('http ' + r.status); e.refused = r.status === 400; throw e; }
      return await r.json();
    } finally { if (timer) clearTimeout(timer); }
  },

  // Sends the official result; returns the board, or null when there is none to show.
  async submit(day, res, ghost) {
    if (!this.ON) return null;
    const p = { day, player: this.player(), name: this.name() || null, wave: res.wave, won: res.won, castle: res.castle, gold: res.gold, squares: res.squares, part: res.part, secs: res.secs, ghost: ghost || null };
    try { localStorage.setItem(this.PENDING, JSON.stringify(p)); } catch (_) {}
    return this.flush(p);
  },
  async flush(p) {
    if (!p) { try { p = JSON.parse(localStorage.getItem(this.PENDING) || 'null'); } catch (_) {} }
    if (!p) return null;
    const drop = () => { try { localStorage.removeItem(this.PENDING); } catch (_) {} };
    if (p.day < DayPlan.today() - 1) { drop(); return null; }
    try { const b = await this.rpc('day_submit', { p }); drop(); return b; } catch (e) { if (e.refused) drop(); return null; }
  },
  async get(day) { try { return await this.rpc('day_board', { p_day: day, p_player: this.player() }); } catch (_) { return null; } },
  async rename(day, name) { try { return await this.rpc('day_name', { p_day: day, p_player: this.player(), p_name: name }); } catch (_) { return null; } },
  async run(code) { if (!/^[A-Za-z0-9]{4,12}$/.test(code || '')) return null; try { return await this.rpc('day_run', { p_code: code }); } catch (_) { return null; } }
};
if (Board.ON && !navigator.webdriver) setTimeout(() => Board.flush(), 4000);
