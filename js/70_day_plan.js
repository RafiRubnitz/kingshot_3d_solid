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

// Enemy HP multiplier per map (row) and plan; measured with tower paths on (Dec 30). `?map=` alone still uses the map's own hpMult.
const DAY_HP = {
  classic_kingdom: { classic: 4.22, rush: 2.47, siege: 4.2, swarm: 1.57, converge: 2.25, tides: 2.12, sabotage: 2.02, giants: 2.34 },
  map_01_frost_peaks: { classic: 4.06, rush: 2.34, siege: 4.68, swarm: 2.18, converge: 2.87, tides: 2.93, sabotage: 1.84, giants: 2.67 },
  map_02_desert_dunes: { classic: 3.86, rush: 2.14, siege: 4.07, swarm: 2.34, converge: 2.63, tides: 2.42, sabotage: 1.92, giants: 2.43 },
  map_03_volcano_ridge: { classic: 4.63, rush: 3.53, siege: 4.91, swarm: 3.2, converge: 3.55, tides: 3.49, sabotage: 3.59, giants: 2.95 },
  map_04_emerald_valley: { classic: 5.58, rush: 1.73, siege: 6.9, swarm: 3.58, converge: 2.68, tides: 4, sabotage: 2.6, giants: 3.56 },
  map_05_crystal_canyon: { classic: 5.07, rush: 2.88, siege: 5.56, swarm: 3.34, converge: 4.09, tides: 3.64, sabotage: 3.65, giants: 3.52 },
  map_06_iron_harbor: { classic: 3.36, rush: 2.44, siege: 4.16, swarm: 2.03, converge: 2.2, tides: 2.3, sabotage: 2.14, giants: 2.37 },
  map_07_autumn_highlands: { classic: 3.28, rush: 2.3, siege: 3.87, swarm: 2.91, converge: 2.86, tides: 2.99, sabotage: 2.26, giants: 2.48 },
  map_08_twin_bridges: { classic: 4.49, rush: 2.46, siege: 5.16, swarm: 2.19, converge: 2.97, tides: 2.96, sabotage: 2.76, giants: 2.75 },
  map_09_shadow_citadel: { classic: 5.71, rush: 3.87, siege: 5.17, swarm: 2.86, converge: 3.2, tides: 3.52, sabotage: 3.93, giants: 3.76 }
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
