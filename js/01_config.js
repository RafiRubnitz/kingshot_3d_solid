// =========================================================================
// 1. CONFIGURATION (Single Source of Truth — easily tune map size, balance)
// =========================================================================
const GameConfig = Object.freeze({
  MAP_SCALE: 3.0,          // <--- Change this single value to resize the entire world!
  PLATEAU_Y: 3.2,
  KING_BASE_SPEED: 15.5,
  KING_SPRINT_MULT: 1.75,
  KING_BASE_RANGE: 18.0,
  INITIAL_COINS: 60,
  // Economy difficulty knobs (1 = original balance). Tune here.
  ECONOMY: Object.freeze({
    BUILD_COST_MULT: 1.2,        // first build of an empty pad (costs[0] when level 0)
    UPGRADE_COST_MULT: 1.5,      // every upgrade after the first level
    KILL_REWARD_MULT: 0.65,      // gold per enemy killed (min 1)
    WAVE_CLEAR_BONUS_MULT: 0.7,  // gold for finishing a wave
    EARLY_CALL_BONUS_MULT: 0.7   // gold for calling the next wave early
  }),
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
    { id: 'pad_cliff_bal',   bx: 2.2,  bz: 3.5,  zone: 'plateau', type: 'ballista', level: 0, costs: [25, 45, 80] },
    { id: 'pad_east_bal',    bx: 4.2,  bz: -2.2, zone: 'plateau', type: 'ballista', level: 1, costs: [25, 40, 75] },
    { id: 'pad_mortar_mid',  bx: -0.6, bz: -4.5, zone: 'plateau', type: 'mortar',   level: 0, costs: [45, 75, 115] },
    { id: 'pad_ice_ridge',   bx: 3.0,  bz: 0.6,  zone: 'plateau', type: 'frost',    level: 0, costs: [40, 65, 105] },
    { id: 'pad_barracks',    bx: -3.8, bz: 1.6,  zone: 'plateau', type: 'barracks', level: 0, costs: [40, 70, 110] },
    { id: 'pad_barricade',   bx: -10.4,bz: -0.5, zone: 'plateau', type: 'barricade',level: 0, costs: [30, 60] },
    { id: 'pad_castle_up',   bx: -4.2, bz: -6.4, zone: 'plateau', type: 'castle_upgrade', level: 0, costs: [45, 85, 130] },
    // Outer valley forward outposts (utilize the 3x map!)
    { id: 'pad_valley_bal',  bx: 9.8,  bz: 7.4,  zone: 'valley',  type: 'ballista', level: 0, costs: [30, 50, 85] },
    { id: 'pad_valley_ice',  bx: 10.6, bz: -2.8, zone: 'valley',  type: 'frost',    level: 0, costs: [45, 75, 115] },
    { id: 'pad_valley_mor',  bx: -1.8, bz: 9.4,  zone: 'valley',  type: 'mortar',   level: 0, costs: [55, 85, 125] },
    // New SOLID towers wired to compressed tower portraits!
    { id: 'pad_valley_can',  bx: 6.2,  bz: 8.6,  zone: 'valley',  type: 'cannon',   level: 1, costs: [50, 80, 120] },
    { id: 'pad_east_cat',    bx: 9.2,  bz: -8.6, zone: 'valley',  type: 'catapult', level: 1, costs: [65, 100, 145] },
    { id: 'pad_north_mag',   bx: 0.4,  bz: -0.6, zone: 'plateau', type: 'magic',    level: 1, costs: [55, 90, 135] }
  ]
};

const WAVES = [
  { label: 'גל 1 — חיל החלוץ',      groups: [{ type: 'shield', count: 14, interval: 0.36 }, { type: 'soldier', count: 14, interval: 0.28 }] },
  { label: 'גל 2 — חומת המגינים',   groups: [{ type: 'shield', count: 22, interval: 0.28 }, { type: 'soldier', count: 20, interval: 0.22 }] },
  { label: 'גל 3 — פשיטת השועלים',  groups: [{ type: 'runner', count: 16, interval: 0.2 },  { type: 'shield', count: 22, interval: 0.26 }, { type: 'soldier', count: 22, interval: 0.18 }] },
  { label: 'גל 4 — חבלני האש!',     groups: [{ type: 'sapper', count: 6, interval: 0.85 },  { type: 'shield', count: 26, interval: 0.22 }, { type: 'soldier', count: 28, interval: 0.16 }] },
  { label: 'גל 5 — לגיון הפלדה',    groups: [{ type: 'shield', count: 32, interval: 0.18 }, { type: 'soldier', count: 32, interval: 0.14 }, { type: 'boss', count: 1, interval: 1.0 }] },
  { label: 'גל 6 — הנחיל האדום',    groups: [{ type: 'runner', count: 26, interval: 0.14 }, { type: 'sapper', count: 10, interval: 0.65 }, { type: 'shield', count: 34, interval: 0.16 }] },
  { label: 'גל 7 — מלחמת המצור',    groups: [{ type: 'boss', count: 1, interval: 1.0 },   { type: 'shield', count: 40, interval: 0.15 }, { type: 'sapper', count: 12, interval: 0.5 }, { type: 'boss', count: 1, interval: 1.0 }] },
  { label: 'גל 8 — צבא המלכים',     groups: [{ type: 'runner', count: 34, interval: 0.12 }, { type: 'shield', count: 48, interval: 0.13 }, { type: 'soldier', count: 52, interval: 0.1 }, { type: 'boss', count: 2, interval: 2.0 }] },
  { label: 'גל 9 — המתקפה האחרונה!', groups: [{ type: 'sapper', count: 16, interval: 0.42 }, { type: 'runner', count: 38, interval: 0.11 }, { type: 'shield', count: 56, interval: 0.11 }, { type: 'boss', count: 3, interval: 1.8 }] }
];
