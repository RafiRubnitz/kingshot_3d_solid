// =========================================================================
// 70. THE DAY (2026-12-29): which battle belongs to a date.
// A day = one map + one hand-designed wave plan + one spawn seed, all fixed by the calendar date, the same for
// every player. 10 maps x 8 plans = 80 different days before one comes back (before: the same battle every 10 days).
// Rules never change from day to day, only the content (Rafi, Dec 20). Each map+plan pair has its own enemy HP
// multiplier (DAY_HP), calibrated like the maps themselves: node tools/nodesim/calibrate_days.mjs (docs/BALANCE.md).
// Loads before the engine. `?map=<id>` (tools) keeps the map's own plan; `?map=<id>&plan=<id>` picks one;
// `?day=<n>` plays that day unranked; `?days=0` = the old 10-day rotation.
// =========================================================================
Object.assign(WAVE_PLANS, {
  converge: { name: 'הכול מגיע יחד', desc: 'הכבדים יוצאים ראשונים, הרצים אחרונים, וכולם מגיעים לשער ביחד.', waves: [
    { label: 'גל 1: הכבדים קודם', groups: [{ type: 'shield', count: 20, interval: 0.24 }, { type: 'runner', count: 31, interval: 0.15 }] },
    { label: 'גל 2: רודפים מאחור', groups: [{ type: 'shield', count: 16, interval: 0.23 }, { type: 'soldier', count: 12, interval: 0.16 }, { type: 'runner', count: 23, interval: 0.14 }] },
    { label: 'גל 3: מלחציים', groups: [{ type: 'shield', count: 22, interval: 0.22 }, { type: 'runner', count: 42, interval: 0.14 }] },
    { label: 'גל 4: פצצות בסוף', groups: [{ type: 'shield', count: 22, interval: 0.21 }, { type: 'sapper', count: 22, interval: 0.49 }, { type: 'runner', count: 16, interval: 0.13 }] },
    { label: 'גל 5: ענק ורצים', groups: [{ type: 'boss', count: 1, interval: 1.6 }, { type: 'shield', count: 23, interval: 0.2 }, { type: 'runner', count: 60, interval: 0.12 }] },
    { label: 'גל 6: מחנק', groups: [{ type: 'shield', count: 24, interval: 0.18 }, { type: 'soldier', count: 20, interval: 0.13 }, { type: 'runner', count: 42, interval: 0.11 }] },
    { label: 'גל 7: ענק עם זנב', groups: [{ type: 'boss', count: 1, interval: 1.6 }, { type: 'shield', count: 29, interval: 0.17 }, { type: 'sapper', count: 18, interval: 0.42 }, { type: 'runner', count: 33, interval: 0.1 }] },
    { label: 'גל 8: הכול בשער', groups: [{ type: 'boss', count: 2, interval: 1.6 }, { type: 'shield', count: 43, interval: 0.16 }, { type: 'soldier', count: 31, interval: 0.11 }, { type: 'runner', count: 74, interval: 0.1 }] },
    { label: 'גל 9: ההתנגשות!', groups: [{ type: 'boss', count: 3, interval: 1.6 }, { type: 'shield', count: 38, interval: 0.15 }, { type: 'sapper', count: 21, interval: 0.38 }, { type: 'runner', count: 71, interval: 0.09 }] }
  ] },
  tides: { name: 'גאות ושפל', desc: 'גל קל ואחריו גל קשה, שוב ושוב. מי שחוסך בזמן השקט שורד את הסערה.', waves: [
    { label: 'גל 1: שקט לפני', groups: [{ type: 'soldier', count: 38, interval: 0.17 }, { type: 'runner', count: 20, interval: 0.15 }] },
    { label: 'גל 2: הגאות הראשונה', groups: [{ type: 'shield', count: 23, interval: 0.23 }, { type: 'soldier', count: 30, interval: 0.16 }] },
    { label: 'גל 3: שפל', groups: [{ type: 'soldier', count: 32, interval: 0.15 }, { type: 'runner', count: 26, interval: 0.14 }] },
    { label: 'גל 4: גאות גבוהה', groups: [{ type: 'shield', count: 29, interval: 0.21 }, { type: 'sapper', count: 25, interval: 0.49 }, { type: 'runner', count: 27, interval: 0.13 }] },
    { label: 'גל 5: נשימה', groups: [{ type: 'soldier', count: 76, interval: 0.14 }] },
    { label: 'גל 6: נחשול עם ענק', groups: [{ type: 'boss', count: 1, interval: 1.6 }, { type: 'shield', count: 35, interval: 0.18 }, { type: 'runner', count: 62, interval: 0.11 }] },
    { label: 'גל 7: שפל אחרון', groups: [{ type: 'runner', count: 63, interval: 0.1 }, { type: 'sapper', count: 26, interval: 0.42 }] },
    { label: 'גל 8: מים גבוהים', groups: [{ type: 'boss', count: 2, interval: 1.6 }, { type: 'shield', count: 64, interval: 0.16 }, { type: 'soldier', count: 88, interval: 0.11 }] },
    { label: 'גל 9: הצונאמי!', groups: [{ type: 'boss', count: 3, interval: 1.6 }, { type: 'shield', count: 42, interval: 0.15 }, { type: 'runner', count: 69, interval: 0.09 }, { type: 'sapper', count: 32, interval: 0.38 }] }
  ] },
  sabotage: { name: 'ליל החבלנים', desc: 'פצצות מהלכות. כל חבלן שמגיע לשער עולה ביוקר, אז עוצרים אותם רחוק.', waves: [
    { label: 'גל 1: סיור חשוד', groups: [{ type: 'soldier', count: 45, interval: 0.17 }, { type: 'sapper', count: 14, interval: 0.55 }] },
    { label: 'גל 2: ריח של אבק שריפה', groups: [{ type: 'sapper', count: 21, interval: 0.53 }, { type: 'soldier', count: 34, interval: 0.16 }] },
    { label: 'גל 3: מוקש אחרי מוקש', groups: [{ type: 'sapper', count: 29, interval: 0.51 }, { type: 'runner', count: 47, interval: 0.14 }] },
    { label: 'גל 4: מגן ופצצה', groups: [{ type: 'shield', count: 22, interval: 0.21 }, { type: 'sapper', count: 32, interval: 0.49 }] },
    { label: 'גל 5: שרשרת פיצוצים', groups: [{ type: 'sapper', count: 48, interval: 0.47 }, { type: 'soldier', count: 44, interval: 0.14 }] },
    { label: 'גל 6: ענק הנפץ', groups: [{ type: 'boss', count: 1, interval: 1.6 }, { type: 'sapper', count: 37, interval: 0.44 }, { type: 'runner', count: 41, interval: 0.11 }] },
    { label: 'גל 7: מנהרה', groups: [{ type: 'shield', count: 29, interval: 0.17 }, { type: 'sapper', count: 51, interval: 0.42 }] },
    { label: 'גל 8: מחסן התחמושת', groups: [{ type: 'boss', count: 1, interval: 1.6 }, { type: 'sapper', count: 68, interval: 0.4 }, { type: 'soldier', count: 51, interval: 0.11 }, { type: 'shield', count: 23, interval: 0.16 }] },
    { label: 'גל 9: הפיצוץ הגדול!', groups: [{ type: 'boss', count: 3, interval: 1.6 }, { type: 'sapper', count: 77, interval: 0.38 }, { type: 'shield', count: 29, interval: 0.15 }] }
  ] },
  giants: { name: 'שיירת הענקים', desc: 'מעט אויבים, אבל ענקיים. ענק כבר בגל 2 ומשם הם לא מפסיקים.', waves: [
    { label: 'גל 1: משמר השיירה', groups: [{ type: 'shield', count: 23, interval: 0.24 }, { type: 'soldier', count: 19, interval: 0.17 }] },
    { label: 'גל 2: ענק ראשון', groups: [{ type: 'boss', count: 1, interval: 1.6 }, { type: 'soldier', count: 46, interval: 0.16 }] },
    { label: 'גל 3: מלווים', groups: [{ type: 'shield', count: 24, interval: 0.22 }, { type: 'soldier', count: 31, interval: 0.15 }] },
    { label: 'גל 4: שני ענקים', groups: [{ type: 'boss', count: 2, interval: 1.6 }, { type: 'soldier', count: 54, interval: 0.14 }] },
    { label: 'גל 5: משמר הברזל', groups: [{ type: 'shield', count: 43, interval: 0.2 }, { type: 'sapper', count: 20, interval: 0.47 }] },
    { label: 'גל 6: שלושה ענקים', groups: [{ type: 'boss', count: 3, interval: 1.6 }, { type: 'runner', count: 63, interval: 0.11 }] },
    { label: 'גל 7: ארבעה ענקים', groups: [{ type: 'boss', count: 4, interval: 1.6 }, { type: 'shield', count: 32, interval: 0.17 }] },
    { label: 'גל 8: המשמר האחרון', groups: [{ type: 'boss', count: 3, interval: 1.6 }, { type: 'shield', count: 43, interval: 0.16 }, { type: 'sapper', count: 56, interval: 0.4 }] },
    { label: 'גל 9: מצעד הענקים!', groups: [{ type: 'boss', count: 7, interval: 1.6 }, { type: 'shield', count: 33, interval: 0.15 }, { type: 'soldier', count: 33, interval: 0.1 }] }
  ] }
});

// Enemy HP multiplier per map (row) and plan; a pair without a number uses the map's own hpMult.
const DAY_HP = {
  classic_kingdom: { rush: 2.37, siege: 4.05, swarm: 1.8, converge: 2.29, tides: 2.12, sabotage: 2.32, giants: 2.34 },
  map_01_frost_peaks: { classic: 3.4, rush: 1.93, siege: 3.47, converge: 2.17, tides: 2.21, sabotage: 1.86, giants: 2.19 },
  map_02_desert_dunes: { classic: 3.45, siege: 4.02, swarm: 1.89, converge: 2.34, tides: 2.12, sabotage: 1.95, giants: 2.22 },
  map_03_volcano_ridge: { classic: 3.5, rush: 2.65, swarm: 2.06, converge: 2.36, tides: 2.38, sabotage: 2.47, giants: 2.43 },
  map_04_emerald_valley: { classic: 3.58, siege: 3.82, swarm: 1.74, converge: 2.28, tides: 2.17, sabotage: 2.23, giants: 2.36 },
  map_05_crystal_canyon: { classic: 4.53, rush: 2.57, siege: 3.89, converge: 2.99, tides: 2.7, sabotage: 2.95, giants: 2.8 },
  map_06_iron_harbor: { classic: 3, rush: 2.06, swarm: 1.6, converge: 1.74, tides: 1.61, sabotage: 1.89, giants: 1.94 },
  map_07_autumn_highlands: { rush: 2.05, siege: 3.34, swarm: 2.02, converge: 2.38, tides: 2.19, sabotage: 2.21, giants: 2.09 },
  map_08_twin_bridges: { classic: 3.58, siege: 3.9, swarm: 1.66, converge: 2.46, tides: 2.2, sabotage: 2.22, giants: 2.28 },
  map_09_shadow_citadel: { classic: 3.25, rush: 2.23, swarm: 1.55, converge: 1.74, tides: 1.8, sabotage: 2.28, giants: 2.31 }
};

const DayPlan = {
  ON: !/[?&]days=0\b/.test(location.search),
  FIRST: 20806,                 // Dec 19 2026 = day 1
  BLOCK0: 2080,                 // the ten-day block whose maps keep their own plan
  ORDER: ['classic', 'rush', 'siege', 'swarm', 'converge', 'tides', 'sabotage', 'giants'],

  today(d = new Date()) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); },

  forDay(day) {
    const maps = MapRegistry.all(), n = maps.length, i = ((day % n) + n) % n, map = maps[i], O = this.ORDER;
    const own = MAP_WAVE_PLAN[map.id] || 'classic', block = Math.floor(day / n) - this.BLOCK0;
    const planId = this.ON ? O[(((O.indexOf(own) + block) % O.length) + O.length) % O.length] : own;
    return { day, no: day - this.FIRST + 1, mapId: map.id, mapName: map.name, difficulty: map.difficulty, planId, planName: WAVE_PLANS[planId].name, planDesc: WAVE_PLANS[planId].desc };
  },

  date(day) { return new Date(day * 86400000); },      // UTC midnight of that calendar day
  label(day) { const d = this.date(day); return `${d.getUTCDate()}.${d.getUTCMonth() + 1}`; },

  // Shabbat and Yom Tov (one day, as kept in Israel): not playing on them never breaks a streak.
  isRest(day) {
    const d = this.date(day);
    if (d.getUTCDay() === 6) return true;
    try {
      const p = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', timeZone: 'UTC' }).formatToParts(d);
      const get = t => p.find(x => x.type === t).value, k = get('month') + ' ' + get('day');
      return ['Tishri 1', 'Tishri 2', 'Tishri 10', 'Tishri 15', 'Tishri 22', 'Nisan 15', 'Nisan 21', 'Sivan 6'].includes(k);
    } catch (_) { return false; }
  }
};

// The spawn dice of a day: every wave of day N has the same lanes and walking speeds on every phone. They run on
// their own stream, so what the player does (kills, dodges, coins) can't move them.
const DaySpawn = {
  day: null, s: 1,
  start(day) { this.day = day; },
  wave(w) { if (this.day !== null) this.s = (Math.imul(this.day, 2654435761) ^ Math.imul(w + 1, 40503)) >>> 0 || 1; },
  run(fn) { if (this.day === null) return fn(); const keep = GameRng.a; GameRng.a = this.s; try { return fn(); } finally { this.s = GameRng.a; GameRng.a = keep; } }
};
