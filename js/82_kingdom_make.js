// =========================================================================
// 82. RECIPE -> A PLAYABLE BATTLE (2027-01-01): roads and gates, tower pads, creatures with numbers, six waves, and how
// hard it is. Everything is drawn from the recipe with a seeded stream, so a link opens the same battle for a friend.
// - Map: one of the ten hand-made roads bent a little, or a straight one or a maze; extra gates get their own road that
//   joins the main one; fliers cut straight through the air. Tower pads are placed beside the roads the way
//   tools/place_pads.mjs does it (each one covers 25 m of road or more at level 1).
// - Waves: same rules as the daily battle, six waves, the creature with the crown comes last.
// - Hardness: weigh() plays the whole battle as plain numbers (no pictures) with a strong player's purchases and searches
//   for the enemy HP at which he ends with about half a castle. ~0.3 s. The result travels in the link.
// `?k=<recipe>` opens a kingdom; without it this file does nothing to the daily battle. docs/KINGDOMS.md
// =========================================================================
const Kingdom = (() => {
  const q = new URLSearchParams(location.search), S3 = SCALE;
  const enc = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const dec = s => { try { return new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); } catch (_) { return ''; } };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---- creatures as numbers ----
  const SIZE = { t: { hp: 20, sp: 5.2, dmg: 4, rw: 2, r: 0.42, h: 1.15 }, s: { hp: 34, sp: 4.5, dmg: 6, rw: 3, r: 0.55, h: 1.6 }, m: { hp: 64, sp: 3.8, dmg: 9, rw: 4, r: 0.72, h: 2.15 }, l: { hp: 130, sp: 3.3, dmg: 15, rw: 7, r: 0.95, h: 2.9 }, h: { hp: 250, sp: 2.9, dmg: 24, rw: 12, r: 1.3, h: 3.9 } };
  // what a power adds to how hard a creature is to kill (used only to share the wave's HP fairly between types)
  const COST = { fly: 1.35, split: 1.35, armor: 1.3, burrow: 1.4, phase: 1.35, blink: 1.25, heal: 1.25, raise: 1.35, steal: 1.3, undead: 1.35, grow: 1.2, weave: 1.12, hop: 1.1, lay: 1.3, eat: 1.1, fire: 1.15, chill: 1.15, web: 1.08, charge: 1.1, shell: 1.25, pack: 1.05, roar: 1.05, loot: 1.05, ink: 1.08, boom: 1.1, stomp: 1 };
  function foeType(key, f, o = {}) {
    const c = KW.C[f.id], pw = KW.powersOf(f).filter(p => !(o.boss && ['many', 'tiny', 'split'].includes(p) && !f.powers.includes(p))), z = { ...SIZE[c.size] }; let hp = z.hp, sp = z.sp * Math.pow(c.pace, 0.75), h = z.h, dmg = z.dmg, rw = z.rw, r = z.r;
    const has = p => pw.includes(p);
    if (has('big')) { hp *= 2.3; h *= 1.55; dmg *= 1.6; rw *= 2; r *= 1.45; sp *= 0.85; } if (has('tiny') || o.young) { hp *= 0.42; h *= 0.58; dmg *= 0.5; rw *= 0.5; r *= 0.65; sp *= 1.12; }
    if (has('fast')) { sp *= 1.35; hp *= 0.85; } if (has('slow')) { sp *= 0.72; hp *= 1.25; } if (has('strong')) { hp *= 1.45; dmg *= 1.25; } if (has('boom')) dmg *= 2; if (has('fly')) hp *= 0.85;
    if (o.boss) { hp = 560 + hp * 1.1; h = Math.max(4.6, h * 1.65); if (has('tiny')) h = 2.6; dmg = Math.max(30, dmg * 1.5); rw = 30; r = Math.max(1.3, r * 1.3); sp = 2.15 + sp * 0.12; }
    sp = clamp(sp * 1.1, o.boss ? 2.3 : 2.5, 7.4);
    return { key, f, hp: Math.round(hp), speed: +sp.toFixed(2), dmg: Math.round(dmg), reward: Math.max(1, Math.round(rw)), radius: +r.toFixed(2), tall: h, pw, boss: !!o.boss, young: !!o.young, air: has('fly'), cost: pw.reduce((a, p) => a * (COST[p] || 1), 1) };
  }
  function types(k) {
    const out = [], W = t => t.hp;
    k.units.forEach((f, i) => out.push(foeType('k' + i, f)));
    // a lone giant creature gets its young: a swarm of little dragons before the big ones
    if (out.length === 1 && !out[0].pw.includes('tiny') && !out[0].pw.includes('many')) out.unshift(foeType('ky', k.units[0], { young: true }));
    out.sort((a, b) => W(a) - W(b)); const boss = foeType('kb', k.boss, { boss: true }); return { units: out, boss };
  }

  // ---- six waves ----
  const HPW = [1500, 1950, 2500, 3100, 3900, 3600], DUR = [11, 12, 12, 14, 13, 16];
  function plan(k, T, R) {
    const U = T.units, n = U.length, B = T.boss, name = t => (t.young ? 'גורי ' : '') + KW.C[t.f.id].hp, hard = U[n - 1], mid = U[Math.min(1, n - 1)], first = U[0];
    const bosses = k.units.length === 1 && k.boss.id === k.units[0].id && k.boss.n > 1 ? Math.min(3, k.boss.n) : 1;
    const many = f => f.pw.includes('many') ? 1.5 : 1, mixes = [[[first, 1]], n > 1 ? [[first, 0.55], [mid, 0.45]] : [[first, 1]], n > 1 ? [[hard, 0.65], [first, 0.35]] : [[first, 1]], U.map((u, i) => [u, 1 + i * 0.25]), [[first, 0.75], [n > 1 ? U[Math.floor(R() * (n - 1)) + 1] : first, 0.25]], U.map(u => [u, 1])];
    const LB = [`סיור של ${name(first)}`, n > 1 ? `עכשיו גם ${name(mid)}` : `עוד ${name(first)}`, `${name(hard)} מכל הלב`, 'הצבא כולו', `נחשול של ${name(first)}`, `${KW.one(k.boss.id)} עם כתר!`];
    const waves = mixes.map((mix, w) => {
      const sum = mix.reduce((a, m) => a + m[1], 0), groups = []; let rest = 0;
      for (const [t, part] of mix) { let c = Math.max(1, Math.round(HPW[w] * part / sum / (t.hp * t.cost) * (1 + (many(t) - 1) * 0.5))); c = Math.min(c, Math.ceil((w === 4 ? 56 : 44) * Math.max(0.35, part / sum))); rest += c; groups.push({ type: t.key, count: c, interval: 0 }); }
      for (const g of groups) g.interval = +clamp(DUR[w] / rest, 0.1, 1.5).toFixed(2);
      if (w === 3 && B.pw.includes('big') && !bosses) groups.push({ type: B.key, count: 1, interval: 1.5 });
      if (w === 5) { groups.splice(Math.min(1, groups.length), 0, { type: B.key, count: bosses, interval: 1.6 }); }
      return { label: `גל ${w + 1}: ${LB[w]}`, groups };
    });
    return { name: k.name, desc: '', waves };
  }

  // ---- roads ----
  const ROAD = {
    straight: [[16.5, 9], [12, 11.4], [6, 12.6], [-1, 12.8], [-8, 11.2]],
    maze: [[3.5, 10], [10, 9.3], [14.2, 6], [15, -1], [14.4, -9.5], [9.5, -13.2], [0, -13.8], [-10, -13.8], [-16.2, -12], [-17.2, -4], [-17.3, 5], [-16.4, 12.4], [-11.5, 15], [-3, 15.3], [0.6, 13], [-2.6, 10.4], [-8, 9.9]]
  };
  const TAIL = [[-12.6, 8.2], [-13.4, 4.4], [-10.8, 1.5], [-10.4, -2.5], [-7.6, -3.8]];
  const BASES = ['classic_kingdom', 'map_01_frost_peaks', 'map_02_desert_dunes', 'map_03_volcano_ridge', 'map_04_emerald_valley', 'map_05_crystal_canyon', 'map_06_iron_harbor', 'map_07_autumn_highlands', 'map_08_twin_bridges', 'map_09_shadow_citadel'];
  const curveOf = pts => { const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x * S3, 0.12, z * S3)), false, 'catmullrom', 0.45), L = c.getLength(), n = Math.max(24, Math.round(L / 2)), P = []; for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n); P.push([p.x, p.z]); } return { c, L, P }; };
  const dRect = (x, z, p) => Math.hypot(Math.max(p.minX - x, 0, x - p.maxX), Math.max(p.minZ - z, 0, z - p.maxZ));
  // another base road when the gates asked for don't fit, or when slow creatures would walk for too long
  function roads(k, R, sp) { let best = null, bs = -1e9; for (let i = 0; i < 7; i++) { const w = road1(k, R), v = w.more.length * 100 - Math.max(0, w.M.L / sp - 46); if (v > bs) { bs = v; best = w; } if (v >= Math.min(3, k.sides - 1) * 100 - 1) break; } return best; }
  function road1(k, R) {
    const own = ROAD[k.road], base = MapRegistry.get(own ? 'classic_kingdom' : k.road === 'winding' ? 'map_02_desert_dunes' : k.road === 'bridge' ? 'map_08_twin_bridges' : BASES[Math.floor(R() * BASES.length)]);
    const src = own ? own.concat(TAIL) : base.roadWaypointsBase, n = src.length, hw = base.halfW, hd = base.halfD;
    const main = src.map(([x, z], i) => i >= n - 5 ? [x, z] : [clamp(x + (R() - 0.5) * 1.5, -hw + 1.6, hw - 1.6), clamp(z + (R() - 0.5) * 1.1, -hd + 1.6, hd - 1.6)]);
    const M = curveOf(main), pl = { minX: base.plateau.minX * S3, maxX: base.plateau.maxX * S3, minZ: base.plateau.minZ * S3, maxZ: base.plateau.maxZ * S3 }, rampAt = M.P.findIndex(p => Math.hypot(p[0] - base.ramp.xCenter * S3, p[1] - base.ramp.zBottom * S3) < 9), last = Math.max(8, (rampAt < 0 ? M.P.length * 0.8 : rampAt) - 2);
    const gates = [M.P[0]], more = [], want = Math.min(3, k.sides - 1);
    for (let g = 0; g < want; g++) {
      let best = null;
      for (let relax = 0; relax < 4 && !best; relax++) for (let t = 0; t < 260; t++) {
        const e = R() * 4, along = (R() * 2 - 1) * 0.9, s = e < 1 ? [along * hw, -hd + 1.8] : e < 2 ? [along * hw, hd - 1.8] : e < 3 ? [-hw + 1.8, along * hd] : [hw - 1.8, along * hd], sx = s[0] * S3, sz = s[1] * S3;
        if (gates.some(p => Math.hypot(p[0] - sx, p[1] - sz) < (34 - relax * 7))) continue;
        const j = Math.floor(last * (0.3 + R() * 0.7)), to = M.P[j], a = [(R() * 2 - 1) * (hw - 2), (R() * 2 - 1) * (hd - 2)], two = R() < 0.5, b = [(R() * 2 - 1) * (hw - 2), (R() * 2 - 1) * (hd - 2)];
        const back = M.P[Math.max(0, j - 3)], dir = [to[0] - back[0], to[1] - back[1]], dl = Math.hypot(...dir) || 1, lead = [(to[0] - dir[0] / dl * 4) / S3, (to[1] - dir[1] / dl * 4) / S3], pts = [s, a].concat(two ? [b] : [], [[to[0] / S3, to[1] / S3]]);
        let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) * S3; const rest = M.L * (1 - j / (M.P.length - 1)); if (len < 26 || len + rest < M.L * 0.45 || len + rest > M.L * 1.15 || len > 190) continue;
        const C = curveOf(pts), gap = 11 - relax * 2; let ok = true, sc = 0;
        for (let i = 0; i < C.P.length && ok; i++) { const [x, z] = C.P[i], left = C.L * (1 - i / (C.P.length - 1)); if (dRect(x, z, pl) < 6.2 - relax || Math.abs(x) > hw * S3 - 4 || Math.abs(z) > hd * S3 - 4) { ok = false; break; } if (left < 15) continue; let d = 1e9; for (const p of M.P) d = Math.min(d, Math.hypot(p[0] - x, p[1] - z)); for (const o of more) for (const p of o.P) d = Math.min(d, Math.hypot(p[0] - x, p[1] - z)); if (d < gap) ok = false; sc += Math.min(d, 20); }
        for (let i = 1; i < C.P.length - 1 && ok; i++) { const u = [C.P[i][0] - C.P[i - 1][0], C.P[i][1] - C.P[i - 1][1]], v = [C.P[i + 1][0] - C.P[i][0], C.P[i + 1][1] - C.P[i][1]]; if (u[0] * v[0] + u[1] * v[1] < 0.45 * Math.hypot(...u) * Math.hypot(...v)) ok = false; }
        if (!ok) continue; sc = sc / C.P.length + Math.min(...gates.map(p => Math.hypot(p[0] - sx, p[1] - sz))) * 0.2 + R() * 3; if (!best || sc > best.sc) best = { sc, pts, join: j / (M.P.length - 1) * M.L, ...C };
      }
      if (best) { more.push(best); gates.push(best.P[0]); }
    }
    return { base, main, M, more, gates, pl };
  }

  // ---- tower pads beside the roads ----
  const COSTS = { ballista: [25, 45, 80], cannon: [50, 80, 120], catapult: [65, 100, 145], magic: [55, 90, 135], mortar: [50, 80, 120], frost: [40, 65, 105], barracks: [40, 70, 110] };
  function pads(k, T, W, R) {
    const air = T.units.filter(t => t.air).length / T.units.length, set = air > 0.6 ? ['ballista', 'ballista', 'ballista', 'magic', 'magic', 'frost', 'frost', 'cannon', 'mortar'] : air > 0 || T.boss.air ? ['ballista', 'ballista', 'ballista', 'magic', 'magic', 'frost', 'cannon', 'mortar', 'catapult'] : ['ballista', 'ballista', 'magic', 'frost', 'cannon', 'cannon', 'mortar', 'catapult', 'barracks'];
    if (k.sides > 2) set.push('ballista', 'cannon');
    const b = W.base, rp = b.ramp, road = W.M.P.concat(...W.more.map(m => m.P)), list = b.initialPads.filter(p => p.type === 'barricade' || p.type === 'castle_upgrade').map(p => ({ ...p, costs: [...p.costs] })), range = t => TOWER_STATS[t] ? towerStat(t, 'range', 1) : 16;
    const cov = new Float32Array(road.length), cand = [], hw = b.halfW * S3, hd = b.halfD * S3, placed = list.map(p => [p.bx * S3, p.bz * S3]);
    for (let x = -hw + 5; x <= hw - 5; x += 1.5) for (let z = -hd + 5; z <= hd - 5; z += 1.5) {
      if (dRect(x, z, W.pl) < 4) continue; const rx = Math.max(Math.abs(x - rp.xCenter * S3) - rp.halfWidth * S3 * 0.55, 0), rz = Math.max(rp.zTop * S3 - z, 0, z - rp.zBottom * S3); if (Math.hypot(rx, rz) < 5) continue;
      if (W.gates.some(g => Math.hypot(x - g[0], z - g[1]) < 14)) continue; let rd = 1e9; for (const p of road) rd = Math.min(rd, Math.hypot(p[0] - x, p[1] - z)); if (rd < 8.3 || rd > 11.4) continue; cand.push([Math.round(x / S3 * 4) / 4, Math.round(z / S3 * 4) / 4]);
    }
    const add = (t, bx, bz, zone, i) => { placed.push([bx * S3, bz * S3]); const r = range(t); road.forEach((p, q2) => { if (Math.hypot(p[0] - bx * S3, p[1] - bz * S3) <= r) cov[q2]++; }); list.push({ id: `k_${t}_${i}`, bx, bz, zone, type: t, level: 0, costs: [...COSTS[t]] }); };
    // one arrow and one magic tower stay by the castle: they see the last stretch and everything that flies in
    const hill = []; for (let x = W.pl.minX + 5; x <= W.pl.maxX - 5; x += 1.5) for (let z = W.pl.minZ + 5; z <= W.pl.maxZ - 5; z += 1.5) if (Math.hypot(x - b.castle.x * S3, z - b.castle.z * S3) > (b.castle.collisionRadius || 6) + 4 && Math.hypot(x - rp.xCenter * S3, z - rp.zTop * S3) > 8) hill.push([Math.round(x / S3 * 4) / 4, Math.round(z / S3 * 4) / 4]);
    ['ballista', 'magic'].forEach((t, i) => { const r = range(t); let best = null, bn = 27; for (const [bx, bz] of hill) { const x = bx * S3, z = bz * S3; if (placed.some(p => Math.hypot(p[0] - x, p[1] - z) < 8.4)) continue; let n = 0; for (const p of road) if (Math.hypot(p[0] - x, p[1] - z) <= r) n += 2; n -= Math.hypot(x - b.castle.x * S3, z - b.castle.z * S3) * 0.25; if (n > bn) { bn = n; best = [bx, bz]; } } if (best) { set.splice(set.indexOf(t), 1); add(t, best[0], best[1], 'plateau', i); } });
    set.sort((a, c) => range(c) - range(a)).forEach((t, i) => {
      let best = null, bs = -1; const r = range(t); for (const [bx, bz] of cand) { const x = bx * S3, z = bz * S3; if (placed.some(p => Math.hypot(p[0] - x, p[1] - z) < 8.4)) continue; let s = 0, n = 0; for (let j = 0; j < road.length; j++) if (Math.hypot(road[j][0] - x, road[j][1] - z) <= r) { s += 1 / (1 + 2 * cov[j]); n++; } if (n * 2 < 26) continue; s += R() * 0.6; if (s > bs) { bs = s; best = [bx, bz]; } }
      if (best) add(t, best[0], best[1], 'valley', i + 2);
    });
    const start = ['cannon', 'magic', 'ballista'].map(t => list.filter(p => p.type === t && p.zone === 'valley')[0] || list.find(p => p.type === t)).filter(Boolean); start.slice(0, air > 0.6 ? 3 : 3).forEach(p => { p.level = 1; });
    return list;
  }

  // ---- the whole battle as plain numbers: how much HP can a strong player take ----
  function track(W, T) {                                     // every road as points one unit apart, measured so that all of them end at the castle at the same distance
    const L = W.M.L, c = [W.base.castle.x * S3, W.base.castle.z * S3], out = [], step = (P, len) => { const r = []; for (let d = 0; d <= len; d++) { const f = d / len * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), k = f - i; r.push(P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k); } return r; };
    out.push({ from: 0, pts: step(W.M.P, L) }); for (const m of W.more) { const a = step(m.P, m.L), tail = out[0].pts.slice(Math.ceil(m.join) * 2); out.push({ from: m.join - m.L, pts: a.concat(tail) }); }
    const air = W.gates.map(g => { const P = airPts(g, c); let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return { from: L - len, pts: step(P, len) }; }); return { L, ground: out, air };
  }
  // fliers come from their gate, circle the castle hill once and dive: long enough for towers all around to shoot
  function airPts(g, c) {
    const a0 = Math.atan2(g[0] - c[0] * 0.3, g[1]), r0 = Math.hypot(g[0], g[1]), dir = g[0] * c[1] - g[1] * c[0] > 0 ? 1 : -1, P = [], N = 40, turn = Math.PI * 1.45, a1 = Math.atan2(c[0], c[1]); let sw = ((a1 - a0) * dir % 6.2832 + 6.2832) % 6.2832; if (sw < turn - 1.6) sw += 6.2832; if (sw > 6.2832 + 1.2) sw -= 6.2832;
    for (let i = 0; i <= N; i++) { const u = i / N, a = a0 + dir * sw * u, s = Math.min(1, u / 0.22), e = Math.max(0, (u - 0.82) / 0.18), rr = 37 + 5 * Math.cos(a * 2), r = r0 + (rr - r0) * (s * s * (3 - 2 * s)), k = e * e * (3 - 2 * e), x = Math.sin(a) * r * 1.16, z = Math.cos(a) * r * 0.84; P.push([x + (c[0] - x) * k, z + (c[1] - z) * k]); }
    P[0] = [g[0], g[1]]; return P;
  }

  function power(type, level, x, z, W) {                     // like padPower, over all roads and the air, by how many creatures use them
    if (level <= 0 || !TOWER_STATS[type]) return 0; const st = s => towerStat(type, s, level), r = st('range'); let tg = 1; if (TOWER_STATS[type].splash) tg = Math.min(GameConfig.DIFFICULTY.SPLASH_MAX_TARGETS, 1 + 0.5 * st('splash')); if (TOWER_STATS[type].chains) tg = 1 + 0.65 * Math.round(st('chains')); if (type === 'frost') tg *= 1.3;
    const len = ps => { let n = 0; for (let i = 0; i < ps.length; i += 2) if (Math.hypot(ps[i] - x, ps[i + 1] - z) <= r) n++; return n; }, k = W.key = W.key || {}, id = `${x},${z},${r}`; let m = k[id];
    if (!m) m = k[id] = [W.tr.ground.reduce((a, g) => a + len(g.pts), 0) / W.tr.ground.length, W.tr.air.reduce((a, g) => a + len(g.pts), 0) / W.tr.air.length]; const high = type === 'mortar' || type === 'catapult' ? 0 : 1; return st('dmg') / st('rate') * tg * (m[0] * (1 - W.airK) + m[1] * W.airK * high) / 100;
  }

  function battle(K, hpMult, seed) {
    const W = K.W, tr = W.tr, L = tr.L, R = KW.rng(seed), D = GameConfig.DIFFICULTY, dt = 0.1, ty = {}; for (const t of K.T.units.concat([K.T.boss])) ty[t.key] = t;
    const P = K.def.initialPads.filter(p => TOWER_STATS[p.type]).map(p => ({ t: p.type, x: p.bx * S3, z: p.bz * S3, l: p.level, c: Economy.padCosts(p.costs, p.level), cd: 0, max: 3, way: 0, off: 0 })); let coins = GameConfig.INITIAL_COINS, castle = GameConfig.CASTLE_BASE_HP, mine = 0, met = 0, kcd = 0; const late = [], kx = -1.5 * S3, kz = 0.8 * S3;
    const buy = w => { for (let g = 0; g < 6; g++) { if (!mine && w >= 1) { const c = Economy.padCosts(GameConfig.GOLD_MINE.costs, 0)[0]; if (coins < c) return; coins -= c; mine = 1; } let b = null, bv = -1; for (const p of P) { if (p.off > 50) continue; if (p.l < 3) { const c = p.c[p.l], v = (power(p.t, p.l + 1, p.x, p.z, W) - power(p.t, p.l, p.x, p.z, W)) / c; if (v > bv) { bv = v; b = [p, c]; } } else if (!p.way) { const c = Economy.roundCost(p.c[2] * 1.5), v = power(p.t, 3, p.x, p.z, W) * 0.2 / c; if (v > bv) { bv = v; b = [p, c, 1]; } } } if (!b || coins < b[1]) return; coins -= b[1]; if (b[2]) b[0].way = 1; else b[0].l++; } };
    let first = 1, E = [], thieves = 0;
    for (let w = 0; w < WN; w++) {
      const sc = D.BASE_HP_MULT * Math.pow(D.HP_GROWTH, w) * hpMult, Q = []; for (const g of K.plan.waves[w].groups) for (let i = 0; i < g.count; i++) Q.push([ty[g.type], g.interval]); let t = first ? -5 : -6.5, qi = 0, next = 0.1, gate = 0; first = 0; if (mine && w) coins += GameConfig.GOLD_MINE.income[1];
      for (let guard = 0; guard < 6000; guard++) {
        t += dt; if (guard % 5 === 0) buy(w); for (const p of P) { if (p.cd > 0) p.cd -= dt; if (p.off > 0) p.off -= dt; } if (met > 0) met -= dt;
        if (t >= 0 && qi < Q.length) { next -= dt; while (next <= 0 && qi < Q.length) { const [T, iv] = Q[qi++]; next += iv; spawn(T, 0, -1); } }
        function spawn(T, d, g0, kid) { const g = g0 >= 0 ? g0 : gate++ % (T.air ? tr.air.length : tr.ground.length), rd = (T.air ? tr.air : tr.ground)[g], hp = T.hp * sc * (kid || 1); E.push({ T, rd, g, d: Math.max(rd.from, d || rd.from), hp, mx: hp, sp: T.speed * (0.94 + R() * 0.12), slow: 0, kid: !!kid, up: T.pw.includes('undead') ? 1 : 0, ox: (R() - 0.5) * 5, oz: (R() - 0.5) * 5, x: 0, z: 0, hid: 0, ph: R() * 5 }); }
        for (const e of E) { const pw = e.T.pw; let v = e.sp * (e.slow > 0 ? 0.52 : 1); if (e.slow > 0) e.slow -= dt; if (pw.includes('blink')) v *= 1.22; if (pw.includes('roar')) v *= 1.14; if (pw.includes('pack')) v *= 1.08; if (pw.includes('hop')) v *= 1.02; if (e.loot) v = -0.8 * e.sp; if (pw.includes('charge') && e.hp < e.mx * 0.5) v *= 1.6; e.d += v * dt; e.ph += dt; e.hid = (pw.includes('burrow') && e.ph % 6 > 3.6) || (pw.includes('phase') && e.ph % 5 > 3.4) ? 1 : 0; const i = Math.min(e.rd.pts.length / 2 - 1, Math.max(0, Math.floor(e.d - e.rd.from))); e.x = e.rd.pts[i * 2] + e.ox * 0.5; e.z = e.rd.pts[i * 2 + 1] + e.oz * 0.5;
          if (pw.includes('heal') && guard % 10 === 0) for (const o of E) if (o !== e && o.hp < o.mx && Math.hypot(o.x - e.x, o.z - e.z) < 8) o.hp = Math.min(o.mx, o.hp + o.mx * 0.03); if ((pw.includes('fire') || pw.includes('chill') || pw.includes('web') || pw.includes('ink')) && guard % 20 === 0) for (const p of P) if (p.l && p.off <= 0 && Math.hypot(p.x - e.x, p.z - e.z) < 13 && R() < (e.T.boss ? 0.5 : 0.07)) { p.off = 2; break; }
          if (e.loot) { if (e.d <= e.rd.from + 2.5) { const p = e.loot; e.loot = null; p.off = 0; p.l = Math.max(0, p.l - 1); thieves--; if (!e.T.boss) { e.hp = 0; e.in = 1; } } } else if (pw.includes('steal') && !e.kid && thieves < 2 && guard % 20 === 7 && e.d > e.rd.from + 8 && (e.stole || 0) < (e.T.boss ? 3 : 1) && R() < (e.T.boss ? 0.7 : 0.35)) { let b = null, bd = e.T.air ? 9.5 : 11.5; for (const p of P) if (p.l && p.off < 50) { const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < bd) { bd = d; b = p; } } if (b) { e.loot = b; b.off = 9999; e.stole = (e.stole || 0) + 1; thieves++; } }
          if (e.d >= L * 0.99) { castle -= e.T.dmg * D.DMG_MULT; e.hp = 0; e.in = 1; } }
        const near = (x, z, r, high) => { let b = null, bs = -1e9; for (const e of E) { if (e.hp <= 0 || e.hid || (!high && e.T.air)) continue; const d = Math.hypot(e.x - x, e.z - z); if (d > r) continue; const s = e.d - d * 0.15; if (s > bs) { bs = s; b = e; } } return b; };
        const hit = (e, dm, k2) => { if (e.hp <= 0 || e.hid) return; if (e.T.pw.includes('armor') && !k2) dm = Math.max(dm * 0.45, dm - 9 * sc * 0.25); if (e.T.pw.includes('shell') && e.hp < e.mx * 0.5) dm *= 0.6; if (e.T.pw.includes('weave')) dm *= 0.88; e.hp -= dm; };
        const blast = (x, z, r, dm, slow, high, max, k2) => { const h = []; for (const e of E) { if (e.hp <= 0 || (e.T.air && !high)) continue; const d = Math.hypot(e.x - x, e.z - z); if (d <= r) h.push([d, e]); } h.sort((a, b) => a[0] - b[0]); for (const [d, e] of h.slice(0, max)) { hit(e, dm * (1 - 0.65 * d / r), k2); if (slow) e.slow = Math.max(e.slow, slow); } };
        for (const p of P) { if (!p.l || p.cd > 0 || p.off > 0) continue; const st = s => towerStat(p.t, s, p.l), high = p.t !== 'mortar' && p.t !== 'catapult', e = near(p.x, p.z, st('range'), high); if (!e) continue; p.cd = st('rate'); const dm = st('dmg') * (p.way ? 1.35 : 1);
          if (!high) { late.push([t + 1, e.x, e.z, st('splash'), dm]); continue; } late.push([t + Math.hypot(p.x - e.x, p.z - e.z) / 34 + 0.08, 0, 0, TOWER_STATS[p.t].splash ? st('splash') : 0, dm, p.t, e, p.t === 'magic' ? Math.round(st('chains')) : 0, p.t === 'frost' ? st('slow') : 0]); }
        for (let i = late.length - 1; i >= 0; i--) if (late[i][0] <= t) { const b = late.splice(i, 1)[0], e = b[6]; if (!e) { blast(b[1], b[2], b[3], b[4], 0, 0, 4); continue; } if (e.hp <= 0) continue;        // a shot whose target fell on the way is wasted, as in the game
          if (b[5] === 'ballista') hit(e, b[4]); else if (b[5] === 'magic') { hit(e, b[4], 1); let n = b[7]; for (const o of E) { if (n <= 0) break; if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.z - e.z) <= 9.5) { hit(o, b[4] * 0.65, 1); n--; } } } else blast(e.x, e.z, b[3], b[4], b[8], 1, 4); }
        kcd -= dt; if (kcd <= 0) { const e = near(kx, kz, 20, 1); if (e) { hit(e, 14); kcd = 0.6; } }
        if (met <= 0 && E.length) { let b = null, bn = 0; for (const e of E) { if (e.hp <= 0) continue; let n = e.T.boss ? 5 : 0; for (const o of E) if (Math.hypot(o.x - e.x, o.z - e.z) < 4.2) n++; if (n > bn) { bn = n; b = e; } } if (b && bn >= 4) { met = 20; blast(b.x, b.z, 6, 65 * sc * 0.95, 0, 1, 99, 1); } }
        let dead = 0; for (const e of E) if (e.hp <= 0) { dead = 1; if (e.loot) { e.loot.off = 0; e.loot = null; thieves--; } if (e.in) continue; if (e.up) { e.up = 0; e.hp = e.mx * 0.35; continue; } coins += e.kid ? 0 : Economy.killReward(e.T.reward); if (e.T.pw.includes('split') && !e.kid) for (let i = 0; i < (e.T.boss ? 6 : 2); i++) spawn(e.T, e.d - i * 1.2, e.g, e.T.boss ? 0.06 : 0.28); } if (dead) E = E.filter(e => e.hp > 0);
        if (castle <= 0) return -(WN - w) / WN; if (qi >= Q.length && !E.length) break;
      }
      if (K.log) K.log.push([Math.round(castle), P.map(p => p.l).join(''), Math.round(t), Math.round(coins)]);
      coins += Economy.bonus(25 + (w + 1) * 8, GameConfig.ECONOMY.WAVE_CLEAR_BONUS_MULT);
    }
    return castle / GameConfig.CASTLE_BASE_HP;
  }
  const WN = 6, AIM = { easy: 0.97, hard: 0.3, insane: 0.05 }, FIT = { a: 1.06, air: 1.1, bigAir: 0.86 };
  const thin = K => { for (const w of K.plan.waves) for (const g of w.groups) if (g.type !== 'kb') { g.count = Math.max(1, Math.round(g.count * 0.66)); g.interval = +(g.interval * 1.4).toFixed(2); } };
  function weigh(K) {
    const aim = AIM[K.k.level] || 0.72, avg = (h, n) => { let a = 0; for (let i = 0; i < n; i++) a += battle(K, h, 11 + i * 18); return a / n; }, tune = FIT.a * (K.W.airK === 1 && K.T.boss.air ? (K.T.units[K.T.units.length - 1].hp > 90 ? FIT.bigAir : FIT.air) : 1) * (K.k.level === 'easy' ? 0.8 : K.k.level === 'insane' ? 1.12 : 1);
    for (let round = 0; ; round++) {
      let lo = 0.12, hi = 16; for (let i = 0; i < 9; i++) { const m = Math.sqrt(lo * hi); if (avg(m, i < 5 ? 1 : 3) > aim) lo = m; else hi = m; } const h = Math.sqrt(lo * hi); if (h > 0.4 || round > 2) return Math.round(h * tune * 100) / 100;
      thin(K); K.cut = round + 1;      // too many bodies for any number of towers: fewer, stronger ones
    }
  }

  // ---- put it together ----
  function make(recipe, hp, cut = 0) {
    const k = KW.parse(recipe); if (!k) return null; k.name = KW.name(k); const R = KW.rng(KW.hash(recipe) ^ 0x6b1d), T = types(k), W = roads(k, R, Math.min(...T.units.filter(t => !t.air).concat(T.units.every(t => t.air) ? [{ speed: 9 }] : []).map(t => t.speed))); W.airK = T.units.filter(t => t.air).length / T.units.length; W.tr = track(W, T);
    const land = typeof KLand !== 'undefined' ? KLand.theme(k) : null, b = W.base, K = { recipe, k, T, W, WN };
    K.def = { id: 'kingdom', name: k.name, description: '', difficulty: { easy: 'קל', hard: 'קשה', insane: 'סיוט' }[k.level] || 'רגיל', hpMult: 1, theme: land, halfW: b.halfW, halfD: b.halfD, plateau: { ...b.plateau }, ramp: { ...b.ramp }, castle: { ...b.castle }, roadWaypointsBase: W.main, initialPads: [] };
    K.def.initialPads = pads(k, T, W, R); K.plan = plan(k, T, R); K.cut = cut; for (let i = 0; i < cut; i++) thin(K); K.def.hpMult = hp > 0 ? hp : weigh(K); return K;
  }

  const api = { on: false, WN, enc, dec, make, weigh, battle, power, airPts, FIT, cur: null, text: '', from: null };
  // Called by the engine when it picks the map. Returns the map id, or null for the daily battle.
  api.boot = function () {
    const raw = q.get('k'); if (!raw) return null; const recipe = dec(raw), h = parseInt(q.get('h') || '', 36) || 0, hp = h % 1e4 / 100, K = make(recipe, hp >= 0.1 && hp <= 20 ? hp : 0, hp >= 0.1 ? Math.min(3, Math.floor(h / 1e4)) : 0); if (!K) return null;
    api.on = true; api.cur = K; const t = dec(q.get('w') || '').slice(0, 140); api.text = t && !KW.rude(t) ? t : '';
    const s = /^(\d{1,5})(?:\.(.{0,40}))?$/.exec(q.get('s') || ''); if (s && +s[1] <= 12000) api.from = { score: +s[1], name: (s[2] || '').replace(/[<>&]/g, '').trim().slice(0, 14) }; if (api.from && KW.rude(api.from.name)) api.from.name = '';
    MapRegistry.register('kingdom', K.def); WAVE_PLANS.kingdom = K.plan; if (api.onMake) api.onMake(K); return 'kingdom';
  };
  api.link = function (K, text, score, name) { const u = new URL(location.href); u.search = ''; u.hash = ''; return `${u.href}?k=${enc(K.recipe)}&h=${(Math.round(K.def.hpMult * 100) + K.cut * 1e4).toString(36)}${text ? '&w=' + enc(text) : ''}${score ? '&s=' + score + (name ? '.' + encodeURIComponent(name) : '') : ''}`; };
  return api;
})();
