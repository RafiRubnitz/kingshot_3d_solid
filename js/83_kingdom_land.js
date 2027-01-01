// =========================================================================
// 83. THE LAND OF A KINGDOM (2027-01-01): sixteen lands (ice, lava, desert, sea, forest, swamp, graves, sweets, space,
// crystals, city, clouds, autumn, blossom, mountains, farm), six skies and a colour, mixed from the recipe.
// A land = ground colours + light + weather + a shape (islands in a sea, rocks floating in space, high mountains...) +
// a handful of low-poly props made of Clay lumps, one instanced mesh per prop. Extra gates get their own road here.
// The road, the tower pads and the plateau keep their height, so a battle plays the same in every land.
// Only runs when js/82 opened a kingdom; the daily maps never enter this file's code.
// =========================================================================
const KLand = (() => {
  const rgb = h => new THREE.Color(h), mixHex = (a, b, k) => '#' + rgb(a).lerp(rgb(b), k).getHexString();
  // valley, plateau, road, fog, sky, kind (which of the five old moods lights it), weather, leaves, liquid {y,color,...}, shape
  const L = {
    ice:     { c: ['#e4eef6', '#eef4f8', '#a9bfd0', '#cfe4f4', '#9cc8ea'], kind: 'snow', w: 'snow', liq: { y: -0.75, c: '#6fb4d6', rough: 0.12, op: 0.96, still: 1 }, sh: { bias: -0.9 }, light: { sun: '#e6efff', sunI: 1.08, hemi: '#cfe4ff', ground: '#7f9bb8', hemiI: 0.58 } },
    lava:    { c: ['#3b2b2c', '#4a3634', '#7d6157', '#5a2016', '#2c0d12'], kind: 'dark', w: 'embers', noTrees: 1, noBush: 1, liq: { y: -0.7, c: '#6a1a06', glow: '#ff4a0a', op: 1 }, sh: { bias: -1.3, amp: 1.35 }, light: { sun: '#ffb38a', sunI: 1.15, hemi: '#ff9a70', ground: '#7a2a12', hemiI: 0.85 } },
    desert:  { c: ['#e3b869', '#e8c684', '#b98d50', '#f5d8a0', '#e8b070'], kind: 'dry', w: 'sand', noTrees: 1, sh: { amp: 1.15 } },
    sea:     { c: ['#ecd7a0', '#8fbf6a', '#c9a66b', '#a8e0ef', '#58b4e0'], kind: 'muted', w: 'sparkle', noTrees: 1, noBush: 1, liq: { y: -0.45, c: '#1583ab', rough: 0.25, op: 0.86 }, sh: { isle: 3.2, hill: 0.45 }, light: { sun: '#fff1d0', sunI: 1.35, hemi: '#d8f3ff', ground: '#3f8f9c', hemiI: 0.62 } },
    forest:  { c: ['#2f6a35', '#3c8040', '#8a7448', '#a9d0a0', '#7ab7c9'], kind: 'green', w: 'pollen', lush: 1, leaves: ['#1d4d28', '#2f7136', '#5a9a3c'] },
    swamp:   { c: ['#56663a', '#657545', '#7b6a45', '#9fb07a', '#6f8a5a'], kind: 'muted', w: 'pollen', leaves: ['#33462a', '#4d6030', '#76853c'], liq: { y: -0.5, c: '#56701c', rough: 0.3, op: 0.88 }, sh: { bias: -1.5, amp: 0.7 }, light: { sun: '#f0f0b0', sunI: 1.0, hemi: '#c8dca0', ground: '#4a5a28', hemiI: 0.66 } },
    grave:   { c: ['#3d3d50', '#4b4a60', '#6d6878', '#4a4768', '#1d1a38'], kind: 'dark', w: 'ash', noTrees: 1, noBush: 1, light: { sun: '#b9b4ff', sunI: 0.95, hemi: '#8f8ad0', ground: '#3a3050', hemiI: 0.85 } },
    candy:   { c: ['#ffc2dc', '#ffe3ef', '#fff4e0', '#ffe0ee', '#9fdcff'], kind: 'muted', w: 'sprinkles', leaves: ['#ff7fb4', '#8fe0c0', '#ffd36a'], liq: { y: -0.6, c: '#5a2c14', rough: 0.2, op: 1 }, sh: { bias: -1.2, amp: 0.9 }, light: { sun: '#fff0e0', sunI: 1.15, hemi: '#ffe6f4', ground: '#d58fb0', hemiI: 0.7 } },
    space:   { c: ['#8c8a9e', '#9a98ac', '#5f5d78', '#1a1636', '#0a0820'], kind: 'dark', w: 'stars', noTrees: 1, noBush: 1, liq: { y: -9, stars: 1 }, sh: { isle: 13, hill: 0.6, cliff: 1 }, light: { sun: '#e8ecff', sunI: 1.35, hemi: '#9a90e0', ground: '#3a2f6a', hemiI: 0.7 } },
    crystal: { c: ['#54468c', '#6a59a6', '#a99ad0', '#7a68c0', '#3a2a80'], kind: 'dark', w: 'sparkle', leaves: ['#7a4fd0', '#a86ae8', '#f0a0f0'], noBush: 1, liq: { y: -0.8, c: '#2f9cc0', glow: '#1f6f90', op: 0.9 }, sh: { bias: -0.9, amp: 1.2 }, light: { sun: '#ffe0ff', sunI: 1.1, hemi: '#c0a8ff', ground: '#4a3a90', hemiI: 0.9 } },
    city:    { c: ['#767d88', '#8a919c', '#3d434d', '#aab6c4', '#7e93ac'], kind: 'muted', w: 'rain', noTrees: 1, noBush: 1, sh: { amp: 0.12 }, light: { sun: '#e8eeff', sunI: 1.05, hemi: '#d0dcf0', ground: '#4a5058', hemiI: 0.66 } },
    sky:     { c: ['#f6f8ff', '#ffffff', '#f2d79a', '#cfe9ff', '#6fb8f0'], kind: 'snow', w: 'pollen', noTrees: 1, noBush: 1, liq: { y: -9, sky: 1 }, sh: { isle: 13, hill: 0.8, puffy: 1 }, light: { sun: '#fff0c8', sunI: 1.1, hemi: '#e8f4ff', ground: '#a8c8f0', hemiI: 0.6 } },
    autumn:  { c: ['#b5793a', '#c08a48', '#8f6f4a', '#f0cfa0', '#d8a890'], kind: 'dry', w: 'leaves', lush: 1, leaves: ['#8f2f14', '#c85a1c', '#eba32c'] },
    bloom:   { c: ['#86c26a', '#9ad080', '#d8c09a', '#ffe0ec', '#a8d8f8'], kind: 'muted', w: 'petals', lush: 1, leaves: ['#d85a94', '#f58fbc', '#ffc6dd'], light: { sun: '#fff0e0', sunI: 1.25, hemi: '#ffe8f2', ground: '#6a9a50', hemiI: 0.62 } },
    mount:   { c: ['#717a80', '#858e92', '#94836a', '#d5dde4', '#9ab8d8'], kind: 'muted', w: 'pollen', leaves: ['#26442c', '#3a6238', '#5f7f48'], sh: { amp: 2.5, up: 1.5 } },
    farm:    { c: ['#8cae45', '#9dbd58', '#b8935a', '#f2e2b0', '#a8d0e8'], kind: 'green', w: 'pollen', leaves: ['#3f6a26', '#5f8a2e', '#9ab04a'] }
  };
  const SKYS = {
    night:   t => { t.fogColor = mixHex(t.fogColor, '#141a3c', 0.82); t.skyColor = mixHex(t.skyColor, '#070a22', 0.9); t.dim = 0.8; t.light = { sun: '#b8c8ff', sunI: 0.85, hemi: '#8fa2e8', ground: '#2a2f58', hemiI: 0.72 }; if (!['snow', 'embers', 'stars'].includes(t.weather)) t.weather = 'fireflies'; },
    dusk:    t => { t.fogColor = mixHex(t.fogColor, '#ff9a66', 0.6); t.skyColor = mixHex(t.skyColor, '#a04a8a', 0.6); t.light = { sun: '#ffa860', sunI: 1.4, hemi: '#ffb8a0', ground: '#6a3a58', hemiI: 0.62 }; },
    storm:   t => { t.fogColor = mixHex(t.fogColor, '#4a5468', 0.7); t.skyColor = mixHex(t.skyColor, '#2a3044', 0.8); t.weather = 'rain'; t.flash = 1; t.dim = 0.86; t.light = { sun: '#c8d4ee', sunI: 0.8, hemi: '#a8b8d8', ground: '#3a4250', hemiI: 0.78 }; },
    rain:    t => { t.fogColor = mixHex(t.fogColor, '#8796a8', 0.55); t.skyColor = mixHex(t.skyColor, '#66788e', 0.6); t.weather = 'rain'; t.light = { sun: '#e0e8f4', sunI: 0.95, hemi: '#c8d4e4', ground: '#4a5460', hemiI: 0.72 }; },
    fog:     t => { t.fogColor = mixHex(t.fogColor, '#d5dbe0', 0.6); t.mist = 1; },
    rainbow: t => { t.rainbow = 1; }
  };

  function theme(k) {
    const a = L[k.lands[0]], b = L[k.lands[1]] || null, c = a.c.slice(); if (b) { c[1] = mixHex(c[1], b.c[1], 0.5); c[3] = mixHex(c[3], b.c[3], 0.35); c[4] = mixHex(c[4], b.c[4], 0.35); }
    const t = { valleyColor: c[0], plateauColor: c[1], roadColor: c[2], fogColor: c[3], skyColor: c[4], accentColor: c[1], kind: a.kind, weather: b && !a.liq ? b.w : a.w, foliage: a.leaves || (b && b.leaves) || null, noTrees: !!a.noTrees, noBush: !!a.noBush, lush: !!(a.lush || (b && b.lush)), light: a.light || null, liquid: a.liq || (b && b.liq) || null, shape: a.sh || (b && b.sh) || null, noRiver: true, dim: 1, lands: k.lands.slice(), seed: KW.hash(KW.str(k)) };
    if (b && b.sh && a.liq && b.liq) t.shape = a.sh;
    if (k.hue) { const h = KW.HUES[k.hue][2]; t.valleyColor = mixHex(t.valleyColor, Clay.light(h, 0.15), 0.66); t.plateauColor = mixHex(t.plateauColor, h, 0.35); t.fogColor = mixHex(t.fogColor, h, 0.25); t.foliage = (t.foliage || ['#2d6a1e', '#4c9a2a', '#74c425']).map((x, i) => mixHex(x, h, 0.55 + i * 0.1)); if (t.kind === 'green') t.kind = 'muted'; }
    if (k.sky) SKYS[k.sky](t);
    const cap = (c, m) => { const x = rgb(c), l = x.r * 0.299 + x.g * 0.587 + x.b * 0.114; return l > m ? '#' + x.multiplyScalar(m / l).getHexString() : c; }; t.valleyColor = cap(t.valleyColor, 0.6); t.plateauColor = cap(t.plateauColor, 0.62); t.roadColor = cap(t.roadColor, 0.47);   // the sun adds about 60%: brighter ground burns out to white
    if (t.dim < 1) { t.valleyColor = mixHex(t.valleyColor, '#1a2044', 0.25); t.plateauColor = mixHex(t.plateauColor, '#1a2044', 0.2); if (t.kind === 'green') t.kind = 'muted'; }
    return t;
  }

  // ---- props: small low-poly things, each a Clay.Lump. [footprint radius, where, how many, scale range] ----
  const O = [0, 0, 0], D = (c, k) => Clay.dark(c, k), LI = (c, k) => Clay.light(c, k);
  const P = {
    spike(m) { m.cone('#bfe6fa', 0.9, 4.2, [0, -0.3, 0], [0.08, 0, 0.1], 5).cone('#dff4ff', 0.6, 2.6, [0.9, -0.2, 0.3], [0.1, 0, -0.25], 5).cone('#a6d8f2', 0.5, 1.9, [-0.7, -0.2, 0.5], [0.2, 0, 0.3], 5); },
    igloo(m) { m.ball('#f4f9fd', [2.1, 1.7, 2.1], [0, 0.1, 0], O, 10, 6).cyl('#e2eef7', 0.85, 0.85, 1.6, [0, 0.55, 1.5], [1.57, 0, 0], 8).ball('#223040', [0.6, 0.6, 0.1], [0, 0.55, 3.08], O, 7, 4); },
    snowpine(m) { m.cyl('#6a4a30', 0.22, 0.18, 0.9, O, O, 5); for (let i = 0; i < 3; i++) m.cone('#2f6a55', 1.35 - i * 0.32, 1.5, [0, 0.7 + i * 0.95, 0], O, 7).cone('#f2f8fc', 1.0 - i * 0.26, 0.9, [0, 1.35 + i * 0.95, 0], O, 7); },
    volcano(m) { m.cyl('#3a2a2c', 5.2, 1.5, 5.6, [0, -0.6, 0], O, 11).cyl('#ff6a1a', 1.45, 1.2, 0.2, [0, 4.95, 0], O, 11); for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3; m.wedge(i % 2 ? '#ff7a20' : '#ffb030', [0.9, 0.16], [0.35, 0.16], 5.0, [Math.sin(a) * 4.7, 0, Math.cos(a) * 4.7], [-0.62, a, 0]); } },
    basalt(m) { for (const [x, z, h] of [[0, 0, 3], [0.8, 0.3, 2.1], [-0.6, 0.6, 1.5], [0.2, -0.8, 2.4], [-0.8, -0.4, 1.1]]) m.cyl('#4b3a3d', 0.46, 0.42, h, [x, -0.3, z], O, 6).cyl('#6a5254', 0.42, 0.4, 0.08, [x, h - 0.3, z], O, 6); },
    emberrock(m) { m.ball('#2f2325', [1.1, 0.9, 1], [0, 0.3, 0], O, 7, 5).ball('#ff6a1a', [0.8, 0.35, 0.72], [0.1, 0.72, 0.1], O, 7, 4).ball('#3a2b2d', [0.6, 0.35, 0.5], [0.1, 1.0, 0], O, 6, 4); },
    pyramid(m) { for (let i = 0; i < 6; i++) { const s = 6.4 - i * 1.05; m.box(i % 2 ? '#dcb269' : '#e8c27c', [s, 0.85, s], [0, 0.3 + i * 0.85, 0]); } m.cone('#ffd65a', 0.75, 0.9, [0, 5.0, 0], [0, 0.785, 0], 4).box('#3a2a1c', [1.0, 1.3, 0.3], [0, 0.6, 3.15]); },
    cactus(m) { const g = '#4f8f45'; m.cyl(g, 0.38, 0.34, 2.6, O, O, 7).ball(g, [0.35, 0.3, 0.35], [0, 2.6, 0], O, 7, 4).cyl(g, 0.2, 0.2, 0.8, [0.3, 1.1, 0], [0, 0, -1.57], 6).cyl(g, 0.2, 0.18, 0.9, [1.05, 1.05, 0], O, 6).cyl(g, 0.2, 0.2, 0.7, [-0.3, 1.5, 0], [0, 0, 1.57], 6).cyl(g, 0.2, 0.18, 0.8, [-0.95, 1.45, 0], O, 6).ball('#ff6fa0', [0.16, 0.14, 0.16], [0, 2.95, 0], O, 5, 3); },
    palm(m) { let y = 0, x = 0; for (let i = 0; i < 5; i++) { m.cyl(i % 2 ? '#9a7246' : '#8a643c', 0.24 - i * 0.02, 0.2 - i * 0.02, 0.85, [x, y, 0], [0, 0, -0.12 * i], 6); y += 0.8; x += 0.07 * i; } for (let i = 0; i < 7; i++) { const a = i * 0.9, s = Math.sin(a), c = Math.cos(a); m.sheet(i % 2 ? '#3f9a44' : '#56b04c', [[x, y, 0], [x + s * 1.1 + c * 0.32, y + 0.35, c * 1.1 - s * 0.32], [x + s * 2.3, y - 0.55, c * 2.3], [x + s * 1.1 - c * 0.32, y + 0.35, c * 1.1 + s * 0.32]]); } m.ball('#6a4526', [0.17, 0.19, 0.17], [x + 0.2, y - 0.15, 0.15], O, 5, 4).ball('#6a4526', [0.17, 0.19, 0.17], [x - 0.2, y - 0.15, 0.05], O, 5, 4); },
    bones(m) { m.ball('#efe6cf', [0.6, 0.5, 0.75], [0, 0.45, 1.5], O, 7, 5).ball('#2a2420', [0.14, 0.16, 0.1], [-0.25, 0.55, 2.1], O, 5, 3).ball('#2a2420', [0.14, 0.16, 0.1], [0.25, 0.55, 2.1], O, 5, 3); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) m.cyl('#e6dcc2', 0.09, 0.05, 1.5 - i * 0.18, [s * 0.15, 0, 0.5 - i * 0.6], [0, 0, -s * 0.5], 4); m.box('#e6dcc2', [0.16, 0.16, 2.8], [0, 0.12, -0.3]); },
    ship(m) { m.wedge('#7a4f2c', [1.1, 3.6], [2.0, 5.2], 1.4, [0, -0.5, 0]).box('#9a6a3c', [1.7, 0.15, 4.6], [0, 0.85, 0]).cyl('#6a4526', 0.14, 0.1, 4.4, [0, 0.8, 0.2], O, 6).sheet('#f6efe0', [[-1.3, 2.2, 0.35], [1.3, 2.2, 0.35], [1.0, 4.6, 0.3], [-1.0, 4.6, 0.3]]).box('#d8342c', [0.9, 0.3, 0.04], [0.45, 5.05, 0.2]); },
    shell(m) { m.ball('#ffd9c8', [0.8, 0.4, 0.7], [0, 0.25, 0], O, 9, 4); for (let i = -2; i <= 2; i++) m.box('#f5a890', [0.06, 0.1, 1.1], [i * 0.26, 0.55 - Math.abs(i) * 0.08, 0], [0, i * 0.2, 0]); },
    coral(m) { for (const [x, z, h, c] of [[0, 0, 1.7, '#ff6f7d'], [0.5, 0.2, 1.2, '#ff9a5a'], [-0.5, 0.3, 1.3, '#f06ab0']]) { m.cyl(c, 0.17, 0.12, h, [x, -0.3, z], [0.1, 0, -x * 0.5], 5); for (const s of [-1, 1]) m.cyl(c, 0.1, 0.07, 0.6, [x + x * 0.2, h * 0.45, z], [0, 0, s * 0.9], 4); } },
    mushroom(m) { m.cyl('#f2e6d0', 0.42, 0.32, 1.6, O, O, 7).ball('#d83a34', [1.35, 0.85, 1.35], [0, 1.65, 0], O, 9, 5); for (const [x, y, z] of [[0.6, 2.2, 0.5], [-0.5, 2.3, 0.4], [0, 2.46, -0.2], [0.3, 2.1, -0.85], [-0.9, 2.0, -0.3]]) m.ball('#fff6e8', [0.2, 0.12, 0.2], [x, y, z], O, 5, 3); },
    bigtree(m) { m.cyl('#5f4128', 0.85, 0.5, 3.6, [0, -0.3, 0], O, 7); for (const a of [0.3, 2.4, 4.5]) m.cone('#5f4128', 0.35, 1.3, [Math.sin(a) * 0.6, 0.1, Math.cos(a) * 0.6], [1.25 * Math.cos(a), 0, -1.25 * Math.sin(a)], 4); m.ball('#2f7a38', [2.3, 1.5, 2.3], [0, 4.2, 0], O, 9, 6).ball('#469a44', [1.5, 1.1, 1.5], [0.8, 5.2, 0.4], O, 8, 5).ball('#27682f', [1.4, 1.0, 1.4], [-1.2, 4.6, -0.5], O, 8, 5); },
    deadtree(m, c = '#4a3d3a') { m.cyl(c, 0.36, 0.2, 2.6, [0, -0.2, 0], [0.06, 0, 0.05], 6); for (const [a, y, l] of [[0.4, 1.6, 1.5], [2.5, 2.0, 1.3], [4.4, 1.3, 1.2], [5.4, 2.3, 1.0]]) m.cyl(c, 0.14, 0.04, l, [0, y, 0], [0.95 * Math.cos(a), 0, -0.95 * Math.sin(a)], 4); },
    reeds(m) { for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.12 * i, h = 1.3 + (i % 3) * 0.35; m.cyl('#7f9440', 0.05, 0.03, h, [Math.sin(a) * r, -0.3, Math.cos(a) * r], [0.1 * Math.cos(a), 0, -0.1 * Math.sin(a)], 4); if (i % 2) m.cyl('#6a4426', 0.1, 0.1, 0.36, [Math.sin(a) * r * 1.3, h - 0.5, Math.cos(a) * r * 1.3], O, 5); } },
    lily(m) { m.cyl('#4f9a4a', 0.9, 0.9, 0.06, [0, 0.5, 0], O, 9).ball('#ffb0d8', [0.24, 0.2, 0.24], [0.2, 0.62, 0.1], O, 6, 4); },
    tomb(m) { m.box('#8d8c9c', [1.1, 1.3, 0.34], [0, 0.55, 0], [0.06, 0, 0.05]).ball('#8d8c9c', [0.55, 0.5, 0.17], [0, 1.2, 0.05], O, 9, 5).box('#5e5d70', [0.5, 0.09, 0.05], [0, 0.95, 0.22]).box('#5e5d70', [0.09, 0.5, 0.05], [0, 0.9, 0.22]).box('#4f4a44', [1.0, 0.2, 1.7], [0, 0.02, 1.0]); },
    crypt(m) { m.box('#77768a', [3.2, 2.3, 3.6], [0, 1.0, 0]).wedge('#55546a', [3.8, 4.2], [0.2, 4.2], 1.3, [0, 2.15, 0]).box('#1c1a28', [1.1, 1.7, 0.2], [0, 0.85, 1.8]); for (const s of [-1, 1]) m.cyl('#9a99ac', 0.2, 0.2, 2.2, [s * 1.2, 0, 2.05], O, 7); m.ball('#8cff9a', [0.16, 0.2, 0.1], [0, 1.95, 1.95], O, 6, 4); },
    pumpkin(m) { m.ball('#ef7d1e', [0.95, 0.75, 0.9], [0, 0.55, 0], O, 9, 5).cyl('#4f7a2c', 0.1, 0.07, 0.35, [0, 1.2, 0], [0.2, 0, 0.1], 5); for (const s of [-1, 1]) m.cone('#ffe45a', 0.17, 0.26, [s * 0.3, 0.62, 0.8], [0.1, 0, 0], 3); m.box('#ffe45a', [0.6, 0.13, 0.1], [0, 0.35, 0.84]); },
    lollipop(m) { m.cyl('#fff8f0', 0.1, 0.1, 2.6, [0, -0.2, 0], O, 6).cyl('#ff4f86', 1.05, 1.05, 0.34, [0, 3.2, -0.17], [1.57, 0, 0], 14).cyl('#ffffff', 0.72, 0.72, 0.4, [0, 3.2, -0.2], [1.57, 0, 0], 12).cyl('#ff8fb4', 0.4, 0.4, 0.46, [0, 3.2, -0.23], [1.57, 0, 0], 10); },
    cane(m) { for (let i = 0; i < 6; i++) m.cyl(i % 2 ? '#ffffff' : '#e8323c', 0.2, 0.2, 0.5, [0, i * 0.5 - 0.1, 0], O, 7); for (let i = 0; i < 5; i++) { const a = i * 0.62; m.cyl(i % 2 ? '#ffffff' : '#e8323c', 0.2, 0.2, 0.45, [0.6 - Math.cos(a) * 0.6, 2.9 + Math.sin(a) * 0.6, 0], [0, 0, -a], 7); } },
    cupcake(m) { m.cyl('#8f5a34', 0.95, 1.25, 1.1, O, O, 10).ball('#ff9fcb', [1.4, 0.75, 1.4], [0, 1.35, 0], O, 10, 5).ball('#ffc2df', [0.95, 0.6, 0.95], [0, 1.95, 0], O, 9, 5).ball('#e8323c', [0.28, 0.28, 0.28], [0, 2.6, 0], O, 7, 5); for (const [x, z, c] of [[0.8, 0.6, '#5ad0ff'], [-0.7, 0.8, '#ffe45a'], [0.2, -1, '#7fe08a'], [-0.9, -0.5, '#ffffff']]) m.box(c, [0.1, 0.1, 0.3], [x, 1.95, z], [0.5, x, 0]); },
    gumdrop(m) { m.cyl('#7fe0b0', 0.85, 0.6, 0.8, O, O, 9).ball('#a2f0c8', [0.6, 0.4, 0.6], [0, 0.8, 0], O, 9, 5); },
    icecream(m) { m.cone('#e0a860', 0.9, 2.2, [0, 2.1, 0], [3.1416, 0, 0], 9).ball('#fff0c8', [0.95, 0.85, 0.95], [0, 2.5, 0], O, 9, 6).ball('#ff9fb8', [0.8, 0.75, 0.8], [0, 3.4, 0], O, 9, 6).ball('#7a4322', [0.5, 0.3, 0.5], [0, 3.95, 0], O, 8, 4); },
    crater(m) { m.ring('#a9a7bc', 1.7, 0.42, [0, 0.02, 0], O, 13, 5).cyl('#5f5d74', 1.6, 1.6, 0.06, [0, 0.06, 0], O, 13); },
    planet(m) { m.ball('#e88a4a', [2.2, 2.2, 2.2], [0, 4, 0], O, 12, 9).ring('#ffe0a0', 3.2, 0.22, [0, 4, 0], [0.45, 0, 0.3], 20, 4).ball('#c46a34', [2.23, 0.35, 2.23], [0, 4.5, 0], O, 12, 4); },
    rocket(m) { m.cyl('#f4f4f8', 0.75, 0.75, 2.8, [0, 1.1, 0], O, 9).cone('#e8323c', 0.76, 1.3, [0, 3.9, 0], O, 9).ball('#5ad0ff', [0.32, 0.32, 0.12], [0, 3, 0.72], O, 8, 5).cyl('#4a4a58', 0.6, 0.45, 0.45, [0, 0.7, 0], O, 8); for (let i = 0; i < 3; i++) { const a = i * 2.1; m.box('#e8323c', [0.12, 1.4, 0.9], [Math.sin(a) * 1.0, 0.9, Math.cos(a) * 1.0], [0, a, 0]); } },
    meteor(m) { m.ball('#6f6d84', [1.2, 0.95, 1.1], [0, 0.5, 0], O, 7, 5).ball('#8a88a0', [0.5, 0.3, 0.5], [0.4, 1.2, 0.3], O, 6, 4); },
    gem(m, c = '#62e6ff') { for (const [x, z, h, r, t] of [[0, 0, 3.4, 0.62, 0.05], [0.85, 0.3, 2.2, 0.45, -0.3], [-0.75, 0.4, 2.0, 0.42, 0.32], [0.1, -0.8, 1.6, 0.36, 0.1]]) m.cyl(c, r * 0.8, r, h * 0.7, [x, -0.3, z], [0.05, 0, t], 6).cone(Clay.light(c, 0.35), r, h * 0.3, [x - Math.sin(t) * h * 0.7, h * 0.7 * Math.cos(t) - 0.3, z + 0.03 * h], [0.05, 0, t], 6); },
    gempink(m) { P.gem(m, '#ff7ae0'); }, gemgold(m) { P.gem(m, '#ffd24a'); },
    house(m, c = '#8f98a8', hh = 6.5, w = 3.4) { m.box(c, [w, hh, w], [0, hh / 2 - 0.2, 0]).box(Clay.dark(c, 0.25), [w + 0.3, 0.3, w + 0.3], [0, hh - 0.1, 0]).box(Clay.dark(c, 0.35), [1, 0.8, 1], [0.5, hh + 0.4, -0.4]); for (let y = 1; y < hh - 0.8; y += 1.2) for (let i = -1; i <= 1; i++) { const lit = (Math.round(y * 7) + i * 5) % 3; m.box(lit ? '#ffe28a' : '#3a4658', [0.6, 0.7, 0.06], [i * 1.0, y, w / 2 + 0.02]); m.box(lit === 1 ? '#3a4658' : '#ffe28a', [0.06, 0.7, 0.6], [w / 2 + 0.02, y, i * 1.0]); m.box(lit ? '#ffe28a' : '#3a4658', [0.06, 0.7, 0.6], [-w / 2 - 0.02, y, i * 1.0]); } },
    tower2(m) { P.house(m, '#a86a5a', 4.6, 3.8); }, tower3(m) { P.house(m, '#5f7f9a', 8.6, 3.0); },
    lamp(m) { m.cyl('#3a3f48', 0.09, 0.07, 3.2, O, O, 5).box('#3a3f48', [0.9, 0.08, 0.1], [0.4, 3.15, 0]).box('#fff0a8', [0.36, 0.12, 0.2], [0.75, 3.06, 0]); },
    car(m) { m.box('#e8463c', [1.2, 0.5, 2.5], [0, 0.5, 0]).wedge('#f2f6fa', [1.1, 1.5], [0.9, 1.0], 0.5, [0, 0.74, -0.1]); for (const x of [-1, 1]) for (const z of [-0.8, 0.8]) m.cyl('#1c1c22', 0.28, 0.28, 0.16, [x * 0.6 + 0.08, 0.28, z], [0, 0, 1.57], 8); },
    puff(m) { m.ball('#ffffff', [1.9, 1.2, 1.6], [0, 0.5, 0], O, 9, 6).ball('#f2f6ff', [1.3, 0.95, 1.2], [1.6, 0.35, 0.3], O, 8, 5).ball('#fafcff', [1.4, 0.9, 1.2], [-1.6, 0.3, -0.1], O, 8, 5); },
    column(m) { m.box('#f0e8d0', [1.3, 0.3, 1.3], [0, 0.1, 0]).cyl('#fff8e4', 0.42, 0.36, 3.4, [0, 0.2, 0], O, 9).box('#f2d27a', [1.15, 0.35, 1.15], [0, 3.7, 0]); },
    flower(m) { m.cyl('#4f9a3c', 0.07, 0.05, 1.2, O, O, 4); for (let i = 0; i < 6; i++) { const a = i * 1.047; m.ball(i % 2 ? '#ff6fa8' : '#ff9cc4', [0.3, 0.1, 0.3], [Math.sin(a) * 0.36, 1.25, Math.cos(a) * 0.36], O, 6, 3); } m.ball('#ffe04a', [0.22, 0.16, 0.22], [0, 1.3, 0], O, 6, 4); },
    torii(m) { const c = '#d8402c'; for (const s of [-1, 1]) m.cyl(c, 0.2, 0.17, 3.6, [s * 1.5, -0.1, 0], [0, 0, s * 0.03], 7); m.box(c, [4.4, 0.3, 0.45], [0, 3.55, 0]).box('#26262e', [4.8, 0.16, 0.55], [0, 3.78, 0]).box(c, [3.4, 0.22, 0.3], [0, 2.8, 0]); },
    peak(m) { m.cone('#7f7d72', 3.4, 7.2, [0, -0.8, 0], [0, 0.4, 0.04], 6).cone('#f4f8fc', 1.3, 2.75, [-0.24, 3.72, 0], [0, 0.4, 0.04], 6).cone('#8d8b80', 2.2, 4.6, [2.4, -0.7, 0.8], [0, 1, -0.06], 5).cone('#76746a', 1.9, 3.8, [-2.3, -0.7, 0.9], [0, 2, 0.08], 5); },
    boulder(m) { m.ball('#94918a', [1.5, 1.15, 1.35], [0, 0.5, 0], O, 7, 5).ball('#85827a', [0.8, 0.6, 0.8], [1.3, 0.3, 0.5], O, 6, 4); },
    hay(m) { m.cyl('#e0b84a', 0.85, 0.85, 1.3, [0.65, 0.85, 0], [0, 0, 1.57], 11).cyl('#f0d070', 0.55, 0.55, 1.34, [0.67, 0.85, 0], [0, 0, 1.57], 9); },
    barn(m) { m.box('#c23a30', [3.6, 2.4, 4.4], [0, 1.1, 0]).wedge('#7a4a3a', [4.1, 4.8], [2.2, 4.8], 1.0, [0, 2.25, 0]).wedge('#7a4a3a', [2.2, 4.8], [0.1, 4.8], 0.6, [0, 3.25, 0]).box('#f4ece0', [1.5, 1.7, 0.1], [0, 0.8, 2.22]).box('#c23a30', [1.2, 1.4, 0.12], [0, 0.8, 2.24]); },
    mill(m) { m.cyl('#e8dcc4', 1.3, 0.85, 4, [0, -0.1, 0], O, 9).cone('#8a4a34', 1.15, 1.2, [0, 3.85, 0], O, 9); for (let i = 0; i < 4; i++) m.box('#fff8ea', [0.5, 2.5, 0.07], [Math.sin(i * 1.571 + 0.5) * 1.4, 3.5 + Math.cos(i * 1.571 + 0.5) * 1.4, 1.25], [0, 0, -(i * 1.571 + 0.5)]); m.ball('#6a4a34', [0.22, 0.22, 0.22], [0, 3.5, 1.25], O, 6, 4); },
    crops(m) { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) m.cone(j % 2 ? '#e0c04a' : '#c8b040', 0.2, 0.9, [i * 0.7, -0.1, j * 0.7], O, 4); }
  };
  // land -> [prop, radius, where (l = land, w = liquid, e = edge of the map), how many, min scale, max scale]
  const SET = {
    ice: [['spike', 2, 'l', 26, 0.7, 1.5], ['igloo', 3.2, 'l', 5, 0.9, 1.15], ['spike', 2, 'w', 10, 0.6, 1.1]], lava: [['volcano', 6, 'e', 7, 0.8, 1.35], ['basalt', 1.6, 'l', 26, 0.7, 1.4], ['emberrock', 1.5, 'l', 26, 0.6, 1.3]],
    desert: [['pyramid', 5, 'e', 5, 0.75, 1.35], ['cactus', 1.4, 'l', 34, 0.7, 1.25], ['palm', 1.6, 'l', 9, 0.9, 1.2], ['bones', 2.2, 'l', 5, 0.9, 1.3]], sea: [['palm', 1.8, 'l', 40, 0.9, 1.35], ['ship', 3.4, 'w', 5, 0.9, 1.25], ['coral', 1.2, 'w', 26, 0.9, 1.6], ['shell', 1, 'l', 16, 0.6, 1.1]],
    forest: [['bigtree', 2.8, 'l', 30, 0.8, 1.25], ['mushroom', 1.7, 'l', 20, 0.6, 1.25]], swamp: [['deadtree', 1.5, 'l', 22, 0.9, 1.4], ['reeds', 1, 'l', 34, 0.9, 1.4], ['lily', 1.1, 'w', 34, 0.8, 1.3], ['mushroom', 1.6, 'l', 12, 0.5, 0.9]],
    grave: [['tomb', 1.6, 'l', 60, 0.85, 1.25], ['deadtree', 1.5, 'l', 24, 0.9, 1.5], ['crypt', 3, 'e', 6, 0.9, 1.2], ['pumpkin', 1.2, 'l', 22, 0.6, 1.1]], candy: [['lollipop', 1.5, 'l', 30, 0.8, 1.4], ['cane', 1.3, 'l', 24, 0.8, 1.3], ['cupcake', 1.8, 'l', 14, 0.8, 1.4], ['gumdrop', 1.2, 'l', 26, 0.6, 1.3], ['icecream', 1.5, 'e', 9, 1, 1.5]],
    space: [['crater', 2.4, 'l', 22, 0.5, 1.2], ['meteor', 1.5, 'l', 22, 0.5, 1.2], ['rocket', 1.6, 'l', 5, 1, 1.25], ['planet', 4, 'w', 7, 0.7, 1.5], ['meteor', 1.5, 'w', 20, 0.8, 2.2], ['gem', 1.4, 'l', 8, 0.5, 0.8]], crystal: [['gem', 1.8, 'l', 26, 0.7, 1.5], ['gempink', 1.8, 'l', 20, 0.6, 1.4], ['gemgold', 1.8, 'l', 9, 0.5, 1]],
    city: [['house', 3.4, 'e', 14, 0.85, 1.1], ['tower2', 3.4, 'e', 12, 0.85, 1.1], ['tower3', 3.2, 'e', 10, 0.85, 1.1], ['lamp', 0.8, 'l', 26, 1, 1.15], ['car', 1.5, 'l', 16, 0.9, 1.1]], sky: [['puff', 3, 'w', 34, 0.9, 2.4], ['puff', 2.6, 'l', 20, 0.4, 0.9], ['column', 1.2, 'l', 18, 0.9, 1.3]],
    autumn: [['pumpkin', 1.2, 'l', 20, 0.6, 1], ['hay', 1.3, 'l', 10, 0.8, 1.1], ['mushroom', 1.5, 'l', 14, 0.45, 0.8]], bloom: [['flower', 0.6, 'l', 90, 0.7, 1.4], ['torii', 2.6, 'l', 6, 0.95, 1.2]], mount: [['peak', 4.4, 'e', 12, 0.8, 1.35], ['boulder', 2, 'l', 24, 0.6, 1.3], ['snowpine', 1.4, 'l', 24, 0.8, 1.2]],
    farm: [['barn', 3.4, 'e', 5, 0.95, 1.15], ['mill', 2.6, 'e', 5, 0.95, 1.2], ['hay', 1.4, 'l', 22, 0.8, 1.1], ['crops', 2.2, 'l', 26, 0.9, 1.2]]
  };

  function geo(lump) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lump.v, 3)); const c = new Float32Array(lump.c.length * 3); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(lump.c.length === lump.v.length ? lump.c : expand(lump.c, c)), 3)); g.computeVertexNormals(); return g; }
  function expand(c, out) { for (let t = 0; t < c.length / 3; t++) for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) out[t * 9 + j * 3 + i] = c[t * 3 + i]; return out; }
  const mat = () => KLand._mat || (KLand._mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }));

  const WP = WorldMap.prototype, SP = SceneManager.prototype, on = () => typeof Kingdom !== 'undefined' && Kingdom.on && WorldLayout.activeMapId === 'kingdom', ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---- more gates: their roads, and where a creature stands on them or in the air ----
  WP.moreRoads = function () {
    this.more = []; if (!on()) return; const W = Kingdom.cur.W;
    for (const m of W.more) {
      const end = m.P[m.P.length - 1]; let join = 0, best = 1e9; for (let d = 0; d < this.totalLen; d += 0.5) { const p = this.curve.getPointAt(d / this.totalLen), q = Math.hypot(p.x - end[0], p.z - end[1]); if (q < best) { best = q; join = d; } }
      const r = { curve: m.c, len: m.L, join, from: join - m.L }; this.more.push(r); const n = Math.round(m.L / 2.2);
      for (let i = 0; i <= n; i++) { const p = m.c.getPointAt(i / n); this.roadDense.push(p); const s = p.clone(); if (!i) s.brk = true; this.roadSamples.push(s); } const g = m.c.getPointAt(0); for (let i = 0; i < 10; i++) this.roadDense.push(new THREE.Vector3(g.x + Math.sin(i * 0.628) * 5, 0.12, g.z + Math.cos(i * 0.628) * 5));
    }
    const c = [WorldLayout.castle.x, WorldLayout.castle.z]; this.airWays = W.gates.map(g => { const v = Kingdom.airPts(g, c).map(([x, z]) => new THREE.Vector3(x, 0, z)), cu = new THREE.CatmullRomCurve3(v), len = cu.getLength(); return { curve: cu, len, from: this.totalLen - len }; });
  };
  WP.nearMore = function (x, z, d) { if (!this.more || !this.more.length) return false; for (let i = 361; i < this.roadDense.length; i++) { const r = this.roadDense[i]; if ((x - r.x) ** 2 + (z - r.z) ** 2 < d * d) return true; } return false; };
  // road: 1, 2, 3 = an extra road; -1, -2, ... = the flight path from gate 1, 2, ...
  WP.roadFrom = function (road) { return road > 0 ? (this.more[road - 1] || { from: 0 }).from : road < 0 ? (this.airWays[-road - 1] || { from: 0 }).from : 0; };
  WP.roadAt = function (dist, lane, road) {
    const r = road > 0 ? this.more[road - 1] : this.airWays[-road - 1]; if (!r || (road > 0 && dist >= r.join)) return this.sampleCurve(dist, lane);
    const v = Math.max(0, Math.min(1, (dist - r.from) / r.len)), p = r.curve.getPointAt(v), t = r.curve.getTangentAt(v), l = Math.hypot(t.x, t.z) || 1, k = road < 0 ? 1.5 : 1, y = road < 0 ? 4.6 + (WorldLayout.plateau.y + 1) * ss(0.25, 0.85, v) * 0.75 - 3.5 * ss(0.93, 1, v) : p.y;
    return { x: p.x - t.z / l * lane * k, y, z: p.z + t.x / l * lane * k, yaw: Math.atan2(t.x, t.z), u: Math.max(0, Math.min(1, dist / this.totalLen)) };
  };

  // ---- the shape of the ground ----
  WP.shapeLand = function () {
    if (!on()) return; const t = WorldLayout.theme, S = (t && t.shape) || {}, g = this.rg, h = this.rh;
    for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
      const q = j * g.nx + i, x = g.x0 + i * g.cell, z = g.z0 + j * g.cell, k = this.keepOut(x, z); let y = h[q]; if (S.amp) y *= S.amp; if (S.up && y < 0) y *= 0.3; if (S.bias) y += S.bias * k;
      if (S.isle) { const bump = Math.max(0, y) * (S.hill || 0.5), edge = S.cliff || S.puffy ? ss(0.42, 0.62, k) : ss(0.12, 0.75, k), keep = S.cliff || S.puffy ? 0 : ss(2.2, 4.2, h[q]); y = bump * (1 - edge) - S.isle * edge * (1 - keep) + keep * (h[q] - 2.2) * 0.6; }
      h[q] = y;
    }
  };

  function starTex() { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = WorldMap.rng(77); g.fillStyle = '#0c0a24'; g.fillRect(0, 0, 512, 512); for (const [x, y, col] of [[140, 180, '90,60,190'], [380, 340, '40,90,190'], [300, 90, '170,50,140']]) { const d = g.createRadialGradient(x, y, 0, x, y, 170); d.addColorStop(0, `rgba(${col},0.55)`); d.addColorStop(1, `rgba(${col},0)`); g.fillStyle = d; g.fillRect(0, 0, 512, 512); } for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; const s = r() < 0.06 ? 3 : 1.4; g.fillRect(r() * 512, r() * 512, s, s); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.6); return t; }

  const env0 = WP.buildEnvironment;
  WP.buildEnvironment = function () {
    env0.apply(this, arguments); this.moreGates = []; this.liquid = null; if (!on()) return; const t = WorldLayout.theme, w = WorldLayout.halfW * 2 + 28, d = WorldLayout.halfD * 2 + 28;
    // the other roads: the same ribbon builder with the other curve
    const main = this.curve, sh = rgb(t.roadColor).multiplyScalar(0.72), strip = this.more.length ? TextureLibrary.makeRoadTex(t.roadColor) : null;
    this.more.forEach((r, i) => { this.curve = r.curve; try { this.group.add(this.createRoadRibbon(9.2, -0.035 - i * 0.004, '#' + sh.getHexString()), this.createRoadRibbon(7.4, 0.025 - i * 0.004, '#ffffff', strip, 9)); } finally { this.curve = main; } const p = this.roadAt(r.from, 0, i + 1), g = new THREE.Object3D(); g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw; this.moreGates.push(g); });
    const q = t.liquid; if (q) {
      const g = new THREE.PlaneGeometry(w + 60, d + 60, q.stars || q.sky ? 1 : Math.round(w / 6), q.stars || q.sky ? 1 : Math.round(d / 6)); g.rotateX(-Math.PI / 2); let m;
      if (q.stars) m = new THREE.MeshBasicMaterial({ map: starTex(), fog: false }); else if (q.sky) m = new THREE.MeshBasicMaterial({ color: t.skyColor, fog: false });
      else { const r = WorldMap.rng(5), a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, (r() - 0.5) * (q.still ? 0.05 : 0.34)); m = new THREE.MeshStandardMaterial({ color: q.c, roughness: q.rough || 0.5, flatShading: true, transparent: q.op < 1, opacity: q.op, emissive: q.glow || '#000000', emissiveIntensity: q.glow ? 0.75 : 0 }); }
      const me = new THREE.Mesh(g, m); me.position.y = q.y; me.receiveShadow = !q.stars && !q.sky; me.userData.noBatch = true; this.group.add(me); this.liquid = { me, q };
    }
  };

  const props0 = WP.buildProps;
  WP.buildProps = function () {
    props0.apply(this, arguments); if (!on()) return; const t = WorldLayout.theme, r = WorldMap.rng((t.seed ^ 0x77aa) >>> 0), hw = WorldLayout.halfW, hd = WorldLayout.halfD, wy = t.liquid ? t.liquid.y : -99, taken = [], dummy = new THREE.Object3D(), pads = WorldLayout.initialPads.map(p => [p.bx * SCALE, p.bz * SCALE]), pl = WorldLayout.plateau, deep = t.liquid && (t.liquid.stars || t.liquid.sky);
    const sets = t.lands.length > 1 ? [[t.lands[0], 0.7], [t.lands[1], 0.6]] : [[t.lands[0], 1]];
    for (const [land, share] of sets) for (const [name, rad, where, n, s0, s1] of SET[land]) {
      if (where === 'w' && !t.liquid) continue; const spots = [];
      for (let i = 0; i < n * 14 && spots.length < Math.ceil(n * share); i++) {
        let x = (r() * 2 - 1) * (hw + 2), z = (r() * 2 - 1) * (hd + 2); if (where === 'e') { if (r() < 0.5) x = Math.sign(x) * (hw - r() * 9 + 3); else z = (z < 0 ? -1 : 0.8) * (hd - r() * 7 + 3); }
        const s = s0 + r() * (s1 - s0), R = rad * s; if (this.roadDense.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (4.6 + R) ** 2) || pads.some(p => Math.hypot(p[0] - x, p[1] - z) < 4 + R) || (x > pl.minX - 4 - R && x < pl.maxX + 4 + R && z > pl.minZ - 4 - R && z < pl.maxZ + 4 + R) || Math.hypot(Math.max(0, Math.abs(x - WorldLayout.ramp.xCenter) - 4), Math.max(0, z - WorldLayout.ramp.zBottom)) < R && z > pl.maxZ) continue;
        if (taken.some(p => Math.hypot(p[0] - x, p[1] - z) < (p[2] + R) * 0.85)) continue; const y = this.reliefAt(x, z), wet = y < wy + 0.05; if (where === 'w' ? !wet : wet && !(where === 'e' && !deep)) continue; if (deep && where !== 'w' && this.reliefAt(x + R, z) < -3) continue;
        taken.push([x, z, R]); spots.push([x, where === 'w' ? wy + (deep ? r() * 3 - 1 : -0.12) : Math.max(y, where === 'e' && !deep ? wy - 0.2 : y), z, s, where === 'e' && /house|tower|barn|crypt|pyramid|mill/.test(name) ? (Math.round(r() * 3 - 1.5) * 0.25) : r() * 6.28]);
        if (R > 2.3 && where !== 'w') this.obstacles.push({ x, z, r: R * 0.75 });
      }
      if (!spots.length) continue; const lump = new Clay.Lump(); P[name](lump); const im = new THREE.InstancedMesh(geo(lump), mat(), spots.length); spots.forEach((p, i) => { dummy.position.set(p[0], p[1], p[2]); dummy.rotation.set(0, p[4], 0); dummy.scale.setScalar(p[3]); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.userData.prop = name; this.group.add(im);
    }
    if (t.rainbow) { const cols = ['#ff5a5a', '#ffa23c', '#ffe24a', '#5ad26a', '#4aa8ff', '#9a6aff']; cols.forEach((c, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(30 - i * 1.1, 0.56, 5, 40, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, depthWrite: false })); m.position.set(-4, -4, -hd - 4); m.userData.noBatch = true; this.group.add(m); }); }
  };

  const clouds0 = WP.updateClouds;
  WP.updateClouds = function (time) { clouds0.apply(this, arguments); const l = this.liquid; if (!l) return; if (l.q.stars) { l.me.material.map.offset.set(time * 0.002, time * 0.0012); return; } if (l.q.sky || l.q.still) return; l.me.position.y = l.q.y + Math.sin(time * 0.9) * 0.05; l.me.position.x = Math.sin(time * 0.23) * 1.2; if (l.q.glow) l.me.material.emissiveIntensity = 0.75 + Math.sin(time * 1.7) * 0.14; };

  // the king wades in water and lava-free ground, and never walks off an island into the sky
  const ht0 = WP.getHeightAt, cw0 = WP.clampWalkable;
  WP.getHeightAt = function (x, z) { const y = ht0.call(this, x, z), q = on() && WorldLayout.theme.liquid; return q && !q.stars && !q.sky ? Math.max(y, q.y - (q.still ? 0 : 0.35)) : y; };
  WP.clampWalkable = function (x, z) { const p = cw0.call(this, x, z), q = on() && WorldLayout.theme.liquid; if (!q || !(q.stars || q.sky || q.glow)) return p; if (this.reliefAt(p.x, p.z) > (q.glow ? q.y + 0.1 : -1.2) || !this._dry) { this._dry = p; return p; } for (const [a, b] of [[p.x, this._dry.z], [this._dry.x, p.z]]) if (this.reliefAt(a, b) > (q.glow ? q.y + 0.1 : -1.2)) return (this._dry = { x: a, z: b }); return { x: this._dry.x, z: this._dry.z }; };

  const light0 = SP.applyLightTheme;
  SP.applyLightTheme = function (theme) {
    light0.apply(this, arguments); if (!theme || !theme.lands) return; const l = theme.light;
    const fog = rgb(theme.fogColor); this.scene.background = fog.clone(); this.scene.fog.color.copy(fog); this.scene.fog.near = theme.mist ? 42 : 84; this.scene.fog.far = theme.mist ? 150 : 250; this.sky.material.uniforms.top.value.copy(rgb(theme.skyColor)); this.sky.material.uniforms.bottom.value.copy(fog);
    if (l) { this.sun.color.set(l.sun); this.sun.intensity = l.sunI; this.hemi.color.set(l.hemi); this.hemi.groundColor.set(l.ground); this.hemi.intensity = l.hemiI; }
  };
  return { theme, L, SET, P, geo, mat, expand };
})();
