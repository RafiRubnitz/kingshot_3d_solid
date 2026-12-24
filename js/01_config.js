// =========================================================================
// 1. CONFIGURATION (Single Source of Truth — easily tune map size, balance)
// =========================================================================
// Gameplay dice (2026-12-22): enemy lanes, speeds and dodges draw from here, not Math.random, so the visual
// effects (sparks, shards, debris, three.js ids) can't shift a seeded game. Players get a random start as before;
// the balance tools call GameRng.seed(n) so the same n plays the same game (tools/simcore.mjs).
const GameRng = {
  a: (Math.random() * 4294967296) >>> 0,
  seed(n) { this.a = (n >>> 0) || 1; },
  random() { let t = (this.a = (this.a + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
};
const GameConfig = Object.freeze({
  MAP_SCALE: 3.0,          // <--- Change this single value to resize the entire world!
  PLATEAU_Y: 3.2,
  KING_BASE_SPEED: 15.5,
  KING_SPRINT_MULT: 1.75,
  KING_BASE_RANGE: 18.0,
  ENEMY_VISUAL_SCALE: 1.25, // Rafi Dec 19: enemies a bit bigger on screen; hit radius and gameplay unchanged
  GRAVITY: 115,            // real gravity in this world's scale: the king is 2.3 units tall (~1.3 units per metre) and
                            // everyone moves ~3x real speed (king 15.5 u/s), so 9.81 m/s^2 x 1.3 x 3^2 ~ 115 units/s^2
  SHELL_LEAD: false,        // true: crews lead the pack (where it will be at impact); shifts balance, maps need recalibration
  KING_DMG: 10,             // crossbow bolt damage (+4 per castle level); was 22 (+8), which held waves alone
  KING_FIRE_RATE: 0.6,      // seconds between bolts (was 0.42)
  INITIAL_COINS: 150,
  // Economy difficulty knobs (1 = original balance). Tune here.
  ECONOMY: Object.freeze({
    BUILD_COST_MULT: 1.3,        // first build of an empty pad (costs[0] when level 0)
    UPGRADE_COST_MULT: 1.1,      // every upgrade after the first level
    KILL_REWARD_MULT: 0.65,      // gold per enemy killed (min 1)
    WAVE_CLEAR_BONUS_MULT: 0.7,  // gold for finishing a wave
    EARLY_CALL_BONUS_MULT: 0.7   // gold for calling the next wave early
  }),
  // Difficulty knobs. Enemy HP = base * HP_GROWTH^wave * map difficulty.
  DIFFICULTY: Object.freeze({
    BASE_HP_MULT: 4.5,          // all enemies, every wave
    DMG_MULT: 1.6,              // damage enemies do to the castle
    HP_GROWTH: 1.10,            // compound HP growth per wave (was +16% linear)
    SPLASH_EDGE_DMG: 0.35,      // splash damage at the edge of the blast (1 = no falloff)
    SPLASH_MAX_TARGETS: 4,      // most enemies one blast can hit
    // Each map's own enemy HP multiplier is the map's `hpMult` (js/01b_maps.js), set by
    // tools/calibrate.mjs so an efficient player ends each map with a set share of castle HP.
  }),
  // Boss war stomp (Milestone 5): every `every` s the boss raises its foot for `windup` s (red ring warns), then stuns
  // towers whose pad is within `radius` for `stun` s. Freezing the boss (king's freeze) pauses the stomp: that's the answer.
  BOSS_STOMP: { firstAt: 5, every: 10, windup: 1.1, radius: 14, stun: 1.6 },
  // King abilities (buttons / keys 1 and 2). See docs/BALANCE.md.
  ABILITIES: Object.freeze({
    meteor: { cooldown: 20, delay: 0.7, radius: 6, dmgHpMult: 1.0, edgeDmg: 0.5 }, // aimed by tap/click; dmg = 1x a shield's HP this wave at the centre
    freeze: { cooldown: 30, freeze: 1.0 }                                           // every enemy stops for 1 second
  }),
  // Gold mine pad (Rafi Dec 20: a greed choice — gold now vs gold later). Built like any pad; at the start of
  // every wave it pays income[level]. Early it pays back, late it never does. See docs/DECISIONS.md.
  GOLD_MINE: Object.freeze({ costs: [40, 70, 110], income: [0, 18, 38, 60] }),
  CASTLE_BASE_HP: 250,
  BEST_KEY: 'kingshot_solid_best_wave',
  ASSETS: {
    hero: 'assets/hero_avatar.jpg',
    enemies: {
      shield: 'assets/enemy_shield.jpg',
      soldier: 'assets/enemy_soldier.jpg',
      runner: 'assets/enemy_runner.jpg',
      sapper: 'assets/enemy_sapper.jpg',
      boss: 'assets/enemy_boss.jpg'
    },
    towers: {
      ballista: 'assets/tower_ballista.jpg',
      cannon: 'assets/tower_cannon.jpg',
      catapult: 'assets/tower_catapult.jpg',
      magic: 'assets/tower_magic.jpg'
    }
  }
});

// Tower stats per level: value = base + perLevel * level (rate = seconds between shots,
// never below its floor). One table so balance is readable and tunable; see docs/BALANCE.md.
const TOWER_STATS = Object.freeze({
  ballista: { range: [22, 3.5], rate: [0.72, -0.13, 0.24], dmg: [20, 12] },
  cannon:   { range: [24, 3.5], rate: [1.6, -0.22, 0.85],  dmg: [16, 15], splash: [3.5, 0.65] },  // Rafi rule Dec 24, docs/BALANCE.md
  catapult: { range: [36, 5],   rate: [3.0, -0.35, 1.75],  dmg: [82, 40], splash: [5.6, 0.9] },
  magic:    { range: [24, 3.5], rate: [0.9, -0.14, 0.42],  dmg: [28, 15], chains: [1, 1] },
  mortar:   { range: [28, 4],   rate: [2.5, -0.3, 1.3],    dmg: [55, 30], splash: [4.6, 0.8] },
  frost:    { range: [19, 3],   rate: [1.15, -0.16, 0.55], dmg: [14, 8],  splash: [3.4, 0.6], slow: [2.2, 0.6] }
});
function towerStat(id, key, level) {
  const s = TOWER_STATS[id][key];
  const v = s[0] + s[1] * level;
  return s.length > 2 ? Math.max(s[2], v) : v;
}

// Power of one tower on one pad: damage per second x targets hit x road length in range (per 100 m).
// Used by tools/sim_balance.mjs (the efficient player buys by power per gold). See docs/BALANCE.md.
function padPower(type, level, x, z, roadSamples, roadLength) {
  if (level <= 0 || !TOWER_STATS[type]) return 0;
  const st = k => towerStat(type, k, level);
  let targets = 1;
  if (TOWER_STATS[type].splash) targets = Math.min(GameConfig.DIFFICULTY.SPLASH_MAX_TARGETS, 1 + 0.5 * st('splash'));
  if (TOWER_STATS[type].chains) targets = 1 + 0.65 * Math.round(st('chains'));
  if (type === 'frost') targets *= 1.3;
  const range = st('range');
  const inRange = roadSamples.filter(p => Math.hypot(p.x - x, p.z - z) <= range).length;
  // damage per second x targets x metres of road in range (more road in range = longer under fire)
  return st('dmg') / st('rate') * targets * (inRange / roadSamples.length) * roadLength / 100;
}

const Economy = Object.freeze({
  roundCost(v) { return Math.max(5, Math.round(v / 5) * 5); },
  padCosts(costs, startLevel) {
    const E = GameConfig.ECONOMY;
    return costs.map((c, i) => this.roundCost(c * (i === 0 && startLevel === 0 ? E.BUILD_COST_MULT : E.UPGRADE_COST_MULT)));
  },
  killReward(r) { return Math.max(1, Math.round(r * GameConfig.ECONOMY.KILL_REWARD_MULT)); },
  bonus(v, mult) { return Math.max(1, Math.round(v * mult)); }
});

const SCALE = GameConfig.MAP_SCALE;

// Normalized world layout scaled cleanly by MAP_SCALE
const WorldLayout = {
  halfW: 19 * SCALE, // 57 units -> total width 114
  halfD: 17 * SCALE, // 51 units -> total depth 102
  plateau: {
    minX: -9.5 * SCALE,
    maxX: 5.5 * SCALE,
    minZ: -8.0 * SCALE,
    maxZ: 5.5 * SCALE,
    y: GameConfig.PLATEAU_Y
  },
  ramp: {
    xCenter: -10.8 * SCALE,
    halfWidth: 3.2 * SCALE * 0.55,
    zTop: -1.5 * SCALE,
    zBottom: 4.5 * SCALE
  },
  castle: {
    x: -5.8 * SCALE,
    z: -4.2 * SCALE,
    collisionRadius: 4.8
  },
  // Winding multi-bend siege road spanning the entire 3x valley
  roadWaypointsBase: [
    [14.5, -14.0],
    [14.2, -5.0],
    [14.8, 3.0],
    [13.0, 9.8],
    [6.8, 13.0],
    [-0.8, 13.2],
    [-8.0, 11.4],
    [-12.6, 8.2],
    [-13.4, 4.4],
    [-10.8, 1.5], // ramp climb
    [-10.4, -2.5], // castle gate approach
    [-7.6, -3.8]
  ],
  // Initial build pads — add new pads right here!
  initialPads: [
    { id: 'pad_cliff_bal', bx: 9, bz: 8.5, zone: 'valley', type: 'ballista', level: 0, costs: [25, 45, 80] },
    { id: 'pad_east_bal',    bx: -3.75,  bz: -1, zone: 'plateau', type: 'ballista', level: 1, costs: [25, 40, 75] },
    { id: 'pad_mortar_mid',  bx: -2.5, bz: -3.25, zone: 'plateau', type: 'mortar',   level: 0, costs: [45, 75, 115] },
    { id: 'pad_ice_ridge', bx: 10.75, bz: 6.25, zone: 'valley', type: 'frost',    level: 0, costs: [40, 65, 105] },
    { id: 'pad_barracks', bx: 3.25, bz: 10.5, zone: 'valley', type: 'barracks', level: 0, costs: [40, 70, 110] },
    { id: 'pad_barricade',   bx: -10.4,bz: -0.5, zone: 'plateau', type: 'barricade',level: 0, costs: [30, 60] },
    { id: 'pad_castle_up',   bx: -4.2, bz: -6.4, zone: 'plateau', type: 'castle_upgrade', level: 0, costs: [45, 85, 130] },
    // Outer valley forward outposts (utilize the 3x map!)
    { id: 'pad_valley_bal', bx: -8, bz: 7.5, zone: 'valley',  type: 'ballista', level: 0, costs: [30, 50, 85] },
    { id: 'pad_valley_ice', bx: 11.25, bz: -7.5, zone: 'valley',  type: 'frost',    level: 0, costs: [45, 75, 115] },
    { id: 'pad_valley_mor', bx: 11.75, bz: -0.5, zone: 'valley',  type: 'mortar',   level: 0, costs: [55, 85, 125] },
    // New SOLID towers wired to compressed tower portraits!
    { id: 'pad_valley_can', bx: 17.25, bz: -5.25, zone: 'valley',  type: 'cannon',   level: 1, costs: [50, 80, 120] },
    { id: 'pad_east_cat', bx: -0.75, bz: 9.75, zone: 'valley',  type: 'catapult', level: 1, costs: [65, 100, 145] },
    { id: 'pad_north_mag', bx: -5.25, bz: 8.75, zone: 'valley', type: 'magic',    level: 1, costs: [55, 90, 135] }
  ]
};

const WAVES = [
  { label: 'גל 1 — חיל החלוץ',      groups: [{ type: 'shield', count: 22, interval: 0.32 }, { type: 'soldier', count: 22, interval: 0.24 }] },
  { label: 'גל 2 — חומת המגינים',   groups: [{ type: 'shield', count: 22, interval: 0.28 }, { type: 'soldier', count: 20, interval: 0.22 }] },
  { label: 'גל 3 — פשיטת השועלים',  groups: [{ type: 'runner', count: 16, interval: 0.2 },  { type: 'shield', count: 22, interval: 0.26 }, { type: 'soldier', count: 22, interval: 0.18 }] },
  { label: 'גל 4 — חבלני האש!',     groups: [{ type: 'sapper', count: 6, interval: 0.85 },  { type: 'shield', count: 26, interval: 0.22 }, { type: 'soldier', count: 28, interval: 0.16 }] },
  { label: 'גל 5 — לגיון הפלדה',    groups: [{ type: 'shield', count: 32, interval: 0.18 }, { type: 'soldier', count: 32, interval: 0.14 }, { type: 'boss', count: 1, interval: 1.0 }] },
  { label: 'גל 6 — הנחיל האדום',    groups: [{ type: 'runner', count: 26, interval: 0.14 }, { type: 'sapper', count: 10, interval: 0.65 }, { type: 'shield', count: 34, interval: 0.16 }] },
  { label: 'גל 7 — מלחמת המצור',    groups: [{ type: 'boss', count: 1, interval: 1.0 },   { type: 'shield', count: 40, interval: 0.15 }, { type: 'sapper', count: 12, interval: 0.5 }, { type: 'boss', count: 1, interval: 1.0 }] },
  { label: 'גל 8 — צבא המלכים',     groups: [{ type: 'runner', count: 34, interval: 0.12 }, { type: 'shield', count: 48, interval: 0.13 }, { type: 'soldier', count: 52, interval: 0.1 }, { type: 'boss', count: 2, interval: 2.0 }] },
  { label: 'גל 9 — המתקפה האחרונה!', groups: [{ type: 'sapper', count: 16, interval: 0.42 }, { type: 'runner', count: 38, interval: 0.11 }, { type: 'shield', count: 56, interval: 0.11 }, { type: 'boss', count: 3, interval: 1.8 }] }
];

// Designed wave plans (Rafi Dec 20: same rules every day, new content; nothing random). Each map has one fixed plan
// (MAP_WAVE_PLAN in js/01b_maps.js); applyWorldMap copies it into WAVES. Total enemy HP per wave is the same as the
// classic plan, so maps differ in what comes and when the giants come, and each map's hpMult is recalibrated.
const WAVE_PLANS = {
  classic: { name: 'הקרב הקלאסי', desc: 'קצת מכל דבר. הענק הראשון מגיע בגל 5.', waves: WAVES.map(w => ({ label: w.label, groups: w.groups.map(g => ({ ...g })) })) },
  rush: { name: 'פשיטה מהירה', desc: 'רצים מהירים לאורך כל הקרב. ענק בגל 8 וארבעה בגל האחרון.', waves: [
    { label: 'גל 1 — רוכבי הסיור', groups: [{ type: 'runner', count: 47, interval: 0.15 }, { type: 'soldier', count: 26, interval: 0.18 }] },
    { label: 'גל 2 — זאבי הדרך', groups: [{ type: 'runner', count: 53, interval: 0.14 }, { type: 'soldier', count: 19, interval: 0.17 }] },
    { label: 'גל 3 — מטח השועלים', groups: [{ type: 'runner', count: 47, interval: 0.14 }, { type: 'soldier', count: 23, interval: 0.16 }, { type: 'shield', count: 8, interval: 0.22 }] },
    { label: 'גל 4 — סערת חבלנים', groups: [{ type: 'runner', count: 52, interval: 0.13 }, { type: 'sapper', count: 19, interval: 0.52 }, { type: 'soldier', count: 17, interval: 0.16 }] },
    { label: 'גל 5 — הדהירה', groups: [{ type: 'runner', count: 79, interval: 0.12 }, { type: 'shield', count: 23, interval: 0.2 }] },
    { label: 'גל 6 — חבלני הבזק', groups: [{ type: 'sapper', count: 26, interval: 0.46 }, { type: 'runner', count: 55, interval: 0.12 }, { type: 'soldier', count: 20, interval: 0.14 }] },
    { label: 'גל 7 — נחשול', groups: [{ type: 'runner', count: 83, interval: 0.11 }, { type: 'soldier', count: 56, interval: 0.13 }] },
    { label: 'גל 8 — מפקד הפושטים', groups: [{ type: 'runner', count: 114, interval: 0.1 }, { type: 'shield', count: 29, interval: 0.16 }, { type: 'sapper', count: 28, interval: 0.41 }, { type: 'boss', count: 1, interval: 1.6 }] },
    { label: 'גל 9 — הסערה האחרונה!', groups: [{ type: 'runner', count: 105, interval: 0.1 }, { type: 'sapper', count: 21, interval: 0.38 }, { type: 'soldier', count: 29, interval: 0.12 }, { type: 'boss', count: 4, interval: 1.6 }] }
  ] },
  siege: { name: 'מצור כבד', desc: 'מגינים משוריינים וחבלנים. ענק כבר בגל 3!', waves: [
    { label: 'גל 1 — חומת מגינים', groups: [{ type: 'shield', count: 27, interval: 0.24 }, { type: 'soldier', count: 13, interval: 0.18 }] },
    { label: 'גל 2 — שריון כבד', groups: [{ type: 'shield', count: 28, interval: 0.23 }, { type: 'sapper', count: 7, interval: 0.57 }] },
    { label: 'גל 3 — הענק מגיע מוקדם!', groups: [{ type: 'shield', count: 22, interval: 0.22 }, { type: 'soldier', count: 18, interval: 0.16 }, { type: 'boss', count: 1, interval: 1.6 }] },
    { label: 'גל 4 — חבלני המצור', groups: [{ type: 'sapper', count: 22, interval: 0.52 }, { type: 'shield', count: 29, interval: 0.21 }] },
    { label: 'גל 5 — לגיון הברזל', groups: [{ type: 'shield', count: 46, interval: 0.2 }, { type: 'soldier', count: 22, interval: 0.15 }] },
    { label: 'גל 6 — שני ענקים', groups: [{ type: 'shield', count: 25, interval: 0.19 }, { type: 'sapper', count: 15, interval: 0.46 }, { type: 'boss', count: 2, interval: 1.6 }] },
    { label: 'גל 7 — איל הניגוח', groups: [{ type: 'shield', count: 39, interval: 0.18 }, { type: 'sapper', count: 37, interval: 0.44 }] },
    { label: 'גל 8 — חומה זזה', groups: [{ type: 'shield', count: 83, interval: 0.16 }, { type: 'soldier', count: 28, interval: 0.12 }, { type: 'boss', count: 1, interval: 1.6 }] },
    { label: 'גל 9 — המצור הגדול!', groups: [{ type: 'shield', count: 50, interval: 0.15 }, { type: 'sapper', count: 47, interval: 0.38 }, { type: 'boss', count: 3, interval: 1.6 }] }
  ] },
  swarm: { name: 'נחיל', desc: 'המון חיילים חלשים בבת אחת. ענק בגל 6 וארבעה בגל האחרון.', waves: [
    { label: 'גל 1 — המון', groups: [{ type: 'soldier', count: 58, interval: 0.14 }, { type: 'runner', count: 8, interval: 0.11 }] },
    { label: 'גל 2 — עוד המון', groups: [{ type: 'soldier', count: 50, interval: 0.13 }, { type: 'shield', count: 6, interval: 0.23 }] },
    { label: 'גל 3 — נחיל', groups: [{ type: 'soldier', count: 54, interval: 0.12 }, { type: 'runner', count: 28, interval: 0.1 }] },
    { label: 'גל 4 — נחיל עם חבלנים', groups: [{ type: 'soldier', count: 60, interval: 0.12 }, { type: 'sapper', count: 19, interval: 0.52 }] },
    { label: 'גל 5 — ים של חרבות', groups: [{ type: 'soldier', count: 87, interval: 0.11 }, { type: 'shield', count: 11, interval: 0.2 }] },
    { label: 'גל 6 — ענק בתוך הנחיל', groups: [{ type: 'soldier', count: 63, interval: 0.1 }, { type: 'runner', count: 26, interval: 0.09 }, { type: 'boss', count: 1, interval: 1.6 }] },
    { label: 'גל 7 — גאות', groups: [{ type: 'soldier', count: 75, interval: 0.1 }, { type: 'shield', count: 13, interval: 0.18 }, { type: 'sapper', count: 18, interval: 0.44 }] },
    { label: 'גל 8 — מבול', groups: [{ type: 'soldier', count: 142, interval: 0.09 }, { type: 'runner', count: 74, interval: 0.08 }] },
    { label: 'גל 9 — הנחיל של המלכים!', groups: [{ type: 'soldier', count: 101, interval: 0.09 }, { type: 'sapper', count: 16, interval: 0.38 }, { type: 'runner', count: 26, interval: 0.07 }, { type: 'boss', count: 4, interval: 1.6 }] }
  ] }
};
