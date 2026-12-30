// =========================================================================
// 1B. ADDITIONAL MAPS REGISTRY (Classic + 9 New Maps — SOLID Open/Closed Extension)
// Depends on: 01_config.js (SCALE, WorldLayout), 02_registry.js (Registry)
// =========================================================================
const MapRegistry = new Registry('maps');

// Free plateau spot for the gold mine (map units): as far as possible from other pads, the castle and the ramp top.
function goldMineSpot(def, clear = 2.2) {
  const p = def.plateau, c = def.castle, r = def.ramp, m = 1.7;
  const cx = (p.minX + p.maxX) / 2, cz = (p.minZ + p.maxZ) / 2;
  let best = null, bestScore = Infinity;
  for (let x = p.minX + m; x <= p.maxX - m; x += 0.25) {
    for (let z = p.minZ + m; z <= p.maxZ - m; z += 0.25) {
      let d = Math.hypot(x - c.x, z - c.z) - (c.collisionRadius / SCALE + 0.4);
      d = Math.min(d, Math.hypot(x - r.xCenter, z - r.zTop) - 2.2);
      for (const pd of def.initialPads) d = Math.min(d, Math.hypot(x - pd.bx, z - pd.bz) - 1.6);
      const score = Math.hypot(x - cx, z - cz); // clear spot nearest the plateau centre, so it's seen
      if (d >= clear && score < bestScore) { bestScore = score; best = [Math.round(x * 4) / 4, Math.round(z * 4) / 4]; }
    }
  }
  return best || (clear > 1.3 ? goldMineSpot(def, clear - 0.3) : null);
}

// Each map's fixed wave plan (WAVE_PLANS in js/01_config.js); maps not listed use 'classic'.
const MAP_WAVE_PLAN = {
  map_01_frost_peaks: 'swarm', map_02_desert_dunes: 'rush', map_03_volcano_ridge: 'siege', map_04_emerald_valley: 'rush',
  map_05_crystal_canyon: 'swarm', map_06_iron_harbor: 'siege', map_08_twin_bridges: 'rush', map_09_shadow_citadel: 'siege'
};

function applyWorldMap(mapId, planId) {
  const def = MapRegistry.get(mapId);
  const own = MAP_WAVE_PLAN[def.id] || 'classic';
  const day = !!(planId && WAVE_PLANS[planId]);      // a day (or ?plan=) names its plan; ?map= alone keeps the map's own numbers
  if (!day) planId = own;
  const plan = WAVE_PLANS[planId];
  // enemy HP multiplier of this map + plan (js/70_day_plan.js); null = the map's own number
  WorldLayout.hpMult = day && typeof DAY_HP !== 'undefined' && DAY_HP[def.id] ? DAY_HP[def.id][planId] || null : null;
  WorldLayout.wavePlanId = planId;
  WAVES.length = 0; for (const w of plan.waves) WAVES.push(w);
  WorldLayout.wavePlan = plan;
  WorldLayout.activeMapId = def.id;
  WorldLayout.activeMapName = def.name;
  WorldLayout.theme = def.theme ? { ...def.theme } : null;
  WorldLayout.halfW = def.halfW * SCALE;
  WorldLayout.halfD = def.halfD * SCALE;
  WorldLayout.plateau = {
    minX: def.plateau.minX * SCALE,
    maxX: def.plateau.maxX * SCALE,
    minZ: def.plateau.minZ * SCALE,
    maxZ: def.plateau.maxZ * SCALE,
    y: def.plateau.y
  };
  WorldLayout.ramp = {
    xCenter: def.ramp.xCenter * SCALE,
    halfWidth: def.ramp.halfWidth * SCALE * 0.55,
    zTop: def.ramp.zTop * SCALE,
    zBottom: def.ramp.zBottom * SCALE
  };
  WorldLayout.castle = {
    x: def.castle.x * SCALE,
    z: def.castle.z * SCALE,
    collisionRadius: def.castle.collisionRadius
  };
  WorldLayout.roadWaypointsBase = def.roadWaypointsBase.map(([x, z]) => [x, z]);
  WorldLayout.initialPads = def.initialPads.map(p => ({ ...p, costs: [...p.costs] }));
  if (!WorldLayout.initialPads.some(p => p.type === 'goldmine')) {
    const spot = goldMineSpot(def);
    if (spot) WorldLayout.initialPads.push({ id: 'pad_goldmine', bx: spot[0], bz: spot[1], zone: 'plateau', type: 'goldmine', level: 0, costs: [...GameConfig.GOLD_MINE.costs] });
  }
  return def;
}

MapRegistry.register('classic_kingdom', {
  id: 'classic_kingdom',
  name: 'הממלכה הקלאסית',
  description: 'מפת הבסיס הקלאסית — עמק ירוק, רמת טירה מרכזית וכביש מתפתל.',
  difficulty: 'רגיל',
  hpMult: 4.25,
  theme: {
    valleyColor: '#1f8641',
    plateauColor: '#26a84f',
    roadColor: '#dfd2b2',
    fogColor: '#9cd0f0',
    skyColor: '#8ec5e8',
    accentColor: '#22c55e',
    isClassic: true
  },
  halfW: WorldLayout.halfW / SCALE,
  halfD: WorldLayout.halfD / SCALE,
  plateau: {
    minX: WorldLayout.plateau.minX / SCALE,
    maxX: WorldLayout.plateau.maxX / SCALE,
    minZ: WorldLayout.plateau.minZ / SCALE,
    maxZ: WorldLayout.plateau.maxZ / SCALE,
    y: WorldLayout.plateau.y
  },
  ramp: {
    xCenter: WorldLayout.ramp.xCenter / SCALE,
    halfWidth: WorldLayout.ramp.halfWidth / (SCALE * 0.55),
    zTop: WorldLayout.ramp.zTop / SCALE,
    zBottom: WorldLayout.ramp.zBottom / SCALE
  },
  castle: {
    x: WorldLayout.castle.x / SCALE,
    z: WorldLayout.castle.z / SCALE,
    collisionRadius: WorldLayout.castle.collisionRadius
  },
  roadWaypointsBase: WorldLayout.roadWaypointsBase.map(([x, z]) => [x, z]),
  initialPads: WorldLayout.initialPads.map(p => ({ ...p, costs: [...p.costs] }))
});

WorldLayout.activeMapId = 'classic_kingdom';
WorldLayout.activeMapName = 'הממלכה הקלאסית';
WorldLayout.theme = MapRegistry.get('classic_kingdom').theme;

MapRegistry.register('map_01_frost_peaks', {
  "id": "map_01_frost_peaks",
  "name": "פסגות הכפור",
  "description": "מעבר הרים מושלג עם פיתול כפול רחב ועמדות ארטילריה גבוהות.",
  "difficulty": "בינוני",
  "hpMult": 1.59,
  "theme": {
    "valleyColor": "#c9dce8",
    "plateauColor": "#e6f2f8",
    "roadColor": "#7f94a3",
    "fogColor": "#d7e8f2",
    "accentColor": "#38bdf8"
  },
  "halfW": 19,
  "halfD": 17,
  "plateau": {
    "minX": -9.5,
    "maxX": 5.0,
    "minZ": -8.5,
    "maxZ": 4.5,
    "y": 3.4
  },
  "ramp": {
    "xCenter": -10.8,
    "halfWidth": 1.8,
    "zTop": -1.5,
    "zBottom": 4.5
  },
  "castle": {
    "x": -6.0,
    "z": -4.5,
    "collisionRadius": 4.8
  },
  "roadWaypointsBase": [
    [
      16.3,
      4.5
    ],
    [
      16.0,
      -5.0
    ],
    [
      14.6,
      -12.4
    ],
    [
      6.0,
      -13.6
    ],
    [
      -3.0,
      -13.5
    ],
    [
      -11.0,
      -13.5
    ],
    [
      -15.6,
      -11.5
    ],
    [
      -16.3,
      -3.0
    ],
    [
      -16.2,
      6.0
    ],
    [
      -14.8,
      10.2
    ],
    [
      -12.4,
      8.6
    ],
    [
      -10.8,
      1.5
    ],
    [
      -10.4,
      -2.5
    ],
    [
      -7.6,
      -4.0
    ]
  ],
  "initialPads": [
    {
      "id": "fp_bal_1",
      "bx": -3.25,
      "bz": -1.25,
      "zone": "plateau",
      "type": "ballista",
      "level": 1,
      "costs": [
        25,
        45,
        80
      ]
    },
    {
      "id": "fp_ice_1",
      "bx": -8.75,
      "bz": 6.5,
      "zone": "valley",
      "type": "frost",
      "level": 1,
      "costs": [
        40,
        65,
        105
      ]
    },
    {
      "id": "fp_mor_1",
      "bx": 9.25,
      "bz": -9.75,
      "zone": "valley",
      "type": "mortar",
      "level": 0,
      "costs": [
        45,
        75,
        115
      ]
    },
    {
      "id": "fp_bar_1",
      "bx": -5.5,
      "bz": 0.25,
      "zone": "plateau",
      "type": "barracks",
      "level": 0,
      "costs": [
        40,
        70,
        110
      ]
    },
    {
      "id": "fp_brc_1",
      "bx": -10.4,
      "bz": -0.5,
      "zone": "plateau",
      "type": "barricade",
      "level": 0,
      "costs": [
        30,
        60
      ]
    },
    {
      "id": "fp_cas_1",
      "bx": -4.2,
      "bz": -6.8,
      "zone": "plateau",
      "type": "castle_upgrade",
      "level": 0,
      "costs": [
        45,
        85,
        130
      ]
    },
    {
      "id": "fp_can_1",
      "bx": 13.25,
      "bz": -4.5,
      "zone": "valley",
      "type": "cannon",
      "level": 0,
      "costs": [
        50,
        80,
        120
      ]
    },
    {
      "id": "fp_cat_1",
      "bx": -13.25,
      "bz": -3.25,
      "zone": "valley",
      "type": "catapult",
      "level": 0,
      "costs": [
        65,
        100,
        145
      ]
    },
    {
      "id": "fp_mag_1",
      "bx": -9.25,
      "bz": -10,
      "zone": "valley",
      "type": "magic",
      "level": 0,
      "costs": [
        55,
        90,
        135
      ]
    }
  ]
});

MapRegistry.register('map_02_desert_dunes', {
  "id": "map_02_desert_dunes",
  "name": "דיונות המדבר",
  "description": "מסלול נחש ארוך במדבר פתוח המותאם לירי טווח רחוק ותותחים.",
  "difficulty": "בינוני",
  "hpMult": 2.14,
  "theme": {
    "valleyColor": "#d9b378",
    "plateauColor": "#c99754",
    "roadColor": "#8c6538",
    "fogColor": "#e6cca1",
    "accentColor": "#f59e0b"
  },
  "halfW": 20,
  "halfD": 17,
  "plateau": {
    "minX": -10.0,
    "maxX": 4.5,
    "minZ": -8.0,
    "maxZ": 5.0,
    "y": 3.0
  },
  "ramp": {
    "xCenter": -11.2,
    "halfWidth": 1.9,
    "zTop": -1.5,
    "zBottom": 4.8
  },
  "castle": {
    "x": -6.2,
    "z": -4.0,
    "collisionRadius": 4.8
  },
  "roadWaypointsBase": [
    [
      17.0,
      -14.0
    ],
    [
      9.5,
      -13.6
    ],
    [
      8.3,
      -11.6
    ],
    [
      9.5,
      -9.4
    ],
    [
      16.4,
      -9.4
    ],
    [
      17.6,
      -7.2
    ],
    [
      16.4,
      -5.0
    ],
    [
      9.5,
      -5.0
    ],
    [
      8.0,
      -2.0
    ],
    [
      9.2,
      3.5
    ],
    [
      12.0,
      8.5
    ],
    [
      8.0,
      12.5
    ],
    [
      0.0,
      13.5
    ],
    [
      -7.0,
      13.2
    ],
    [
      -12.8,
      10.0
    ],
    [
      -14.2,
      5.0
    ],
    [
      -11.2,
      1.5
    ],
    [
      -10.6,
      -2.5
    ],
    [
      -7.8,
      -3.8
    ]
  ],
  "initialPads": [
    {
      "id": "dd_bal_1",
      "bx": 7.25,
      "bz": -7.25,
      "zone": "valley",
      "type": "ballista",
      "level": 0,
      "costs": [
        25,
        45,
        80
      ]
    },
    {
      "id": "dd_can_1",
      "bx": 11.25,
      "bz": -2,
      "zone": "valley",
      "type": "cannon",
      "level": 1,
      "costs": [
        50,
        80,
        120
      ]
    },
    {
      "id": "dd_cat_1",
      "bx": -1.0,
      "bz": -5.0,
      "zone": "plateau",
      "type": "catapult",
      "level": 0,
      "costs": [
        65,
        100,
        145
      ]
    },
    {
      "id": "dd_bar_1",
      "bx": -6,
      "bz": 0.5,
      "zone": "plateau",
      "type": "barracks",
      "level": 0,
      "costs": [
        40,
        70,
        110
      ]
    },
    {
      "id": "dd_brc_1",
      "bx": -10.8,
      "bz": -0.5,
      "zone": "plateau",
      "type": "barricade",
      "level": 0,
      "costs": [
        30,
        60
      ]
    },
    {
      "id": "dd_cas_1",
      "bx": -4.5,
      "bz": -6.6,
      "zone": "plateau",
      "type": "castle_upgrade",
      "level": 0,
      "costs": [
        45,
        85,
        130
      ]
    },
    {
      "id": "dd_mor_1",
      "bx": 1.75,
      "bz": 10,
      "zone": "valley",
      "type": "mortar",
      "level": 0,
      "costs": [
        50,
        80,
        120
      ]
    },
    {
      "id": "dd_mag_1",
      "bx": -6.5,
      "bz": 9.75,
      "zone": "valley",
      "type": "magic",
      "level": 0,
      "costs": [
        55,
        90,
        135
      ]
    },
    {
      "id": "dd_ice_1",
      "bx": 5,
      "bz": 9.75,
      "zone": "valley",
      "type": "frost",
      "level": 0,
      "costs": [
        40,
        65,
        105
      ]
    }
  ]
});

MapRegistry.register('map_03_volcano_ridge', {
  "id": "map_03_volcano_ridge",
  "name": "רכס הלבה",
  "description": "ערוץ בזלת מסוכן עם סיבובים חדים ודרישה לשילוב קסם וארטילריה.",
  "difficulty": "קשה",
  "hpMult": 3.71,
  "theme": {
    "valleyColor": "#3b2c2a",
    "plateauColor": "#543b37",
    "roadColor": "#261c1a",
    "fogColor": "#4f2f28",
    "accentColor": "#ef4444"
  },
  "halfW": 19,
  "halfD": 17,
  "plateau": {
    "minX": -9.5,
    "maxX": 5.2,
    "minZ": -8.2,
    "maxZ": 5.0,
    "y": 3.6
  },
  "ramp": {
    "xCenter": -10.8,
    "halfWidth": 1.8,
    "zTop": -1.5,
    "zBottom": 4.5
  },
  "castle": {
    "x": -5.8,
    "z": -4.2,
    "collisionRadius": 4.8
  },
  "roadWaypointsBase": [
    [
      16.3,
      3.0
    ],
    [
      15.6,
      9.0
    ],
    [
      13.5,
      14.2
    ],
    [
      11.4,
      12.6
    ],
    [
      11.4,
      9.4
    ],
    [
      9.3,
      7.9
    ],
    [
      7.2,
      9.4
    ],
    [
      7.2,
      12.6
    ],
    [
      5.1,
      14.2
    ],
    [
      3.0,
      12.6
    ],
    [
      3.0,
      9.4
    ],
    [
      0.9,
      7.9
    ],
    [
      -1.2,
      9.4
    ],
    [
      -1.2,
      12.6
    ],
    [
      -3.3,
      14.2
    ],
    [
      -5.4,
      12.6
    ],
    [
      -5.4,
      9.4
    ],
    [
      -7.5,
      7.9
    ],
    [
      -9.6,
      9.4
    ],
    [
      -9.6,
      12.6
    ],
    [
      -11.8,
      14.2
    ],
    [
      -14.0,
      11.5
    ],
    [
      -13.8,
      6.0
    ],
    [
      -10.8,
      1.5
    ],
    [
      -10.4,
      -2.5
    ],
    [
      -7.6,
      -3.8
    ]
  ],
  "initialPads": [
    {
      "id": "vr_mag_1",
      "bx": -10.5,
      "bz": 6.25,
      "zone": "valley",
      "type": "magic",
      "level": 1,
      "costs": [
        55,
        90,
        135
      ]
    },
    {
      "id": "vr_cat_1",
      "bx": -2.5,
      "bz": 6.5,
      "zone": "valley",
      "type": "catapult",
      "level": 1,
      "costs": [
        65,
        100,
        145
      ]
    },
    {
      "id": "vr_ice_1",
      "bx": -4.5,
      "bz": -1,
      "zone": "plateau",
      "type": "frost",
      "level": 0,
      "costs": [
        40,
        65,
        105
      ]
    },
    {
      "id": "vr_bar_1",
      "bx": -3.75,
      "bz": 3.75,
      "zone": "plateau",
      "type": "barracks",
      "level": 0,
      "costs": [
        40,
        70,
        110
      ]
    },
    {
      "id": "vr_brc_1",
      "bx": -10.4,
      "bz": -0.5,
      "zone": "plateau",
      "type": "barricade",
      "level": 0,
      "costs": [
        30,
        60
      ]
    },
    {
      "id": "vr_cas_1",
      "bx": -4.2,
      "bz": -6.4,
      "zone": "plateau",
      "type": "castle_upgrade",
      "level": 0,
      "costs": [
        45,
        85,
        130
      ]
    },
    {
      "id": "vr_can_1",
      "bx": 11.25,
      "bz": 5.5,
      "zone": "valley",
      "type": "cannon",
      "level": 0,
      "costs": [
        50,
        80,
        120
      ]
    },
    {
      "id": "vr_mor_1",
      "bx": 7.75,
      "bz": 5.5,
      "zone": "valley",
      "type": "mortar",
      "level": 0,
      "costs": [
        55,
        85,
        125
      ]
    },
    {
      "id": "vr_bal_1",
      "bx": -7.5,
      "bz": 15,
      "zone": "valley",
      "type": "ballista",
      "level": 0,
      "costs": [
        25,
        45,
        80
      ]
    }
  ]
});

MapRegistry.register('map_04_emerald_valley', {
  "id": "map_04_emerald_valley",
  "name": "עמק הברקת",
  "description": "יער עתיק וירוק עם דרך ארוכה ומפותלת המאפשרת שליטה היקפית.",
  "difficulty": "קל",
  "hpMult": 1.76,
  "theme": {
    "valleyColor": "#3e7045",
    "plateauColor": "#538c5a",
    "roadColor": "#9c8260",
    "fogColor": "#b8dbc0",
    "accentColor": "#22c55e"
  },
  "halfW": 19,
  "halfD": 17,
  "plateau": {
    "minX": -9.5,
    "maxX": 5.5,
    "minZ": -8.0,
    "maxZ": 5.5,
    "y": 3.0
  },
  "ramp": {
    "xCenter": -10.8,
    "halfWidth": 1.9,
    "zTop": -1.5,
    "zBottom": 4.5
  },
  "castle": {
    "x": -5.8,
    "z": -4.2,
    "collisionRadius": 4.8
  },
  "roadWaypointsBase": [
    [
      -15.0,
      13.9
    ],
    [
      -6.0,
      14.2
    ],
    [
      4.0,
      14.3
    ],
    [
      12.0,
      13.9
    ],
    [
      15.8,
      10.5
    ],
    [
      16.3,
      2.0
    ],
    [
      15.6,
      -6.0
    ],
    [
      12.5,
      -8.8
    ],
    [
      10.4,
      -6.0
    ],
    [
      10.4,
      -1.0
    ],
    [
      10.4,
      4.0
    ],
    [
      8.2,
      8.9
    ],
    [
      2.0,
      9.4
    ],
    [
      -5.0,
      9.4
    ],
    [
      -10.5,
      9.6
    ],
    [
      -13.0,
      7.5
    ],
    [
      -10.8,
      1.5
    ],
    [
      -10.4,
      -2.5
    ],
    [
      -7.6,
      -3.8
    ]
  ],
  "initialPads": [
    {
      "id": "ev_bal_1",
      "bx": -15.5,
      "bz": 9.25,
      "zone": "valley",
      "type": "ballista",
      "level": 1,
      "costs": [
        25,
        45,
        80
      ]
    },
    {
      "id": "ev_bal_2",
      "bx": 10,
      "bz": 11.25,
      "zone": "valley",
      "type": "ballista",
      "level": 0,
      "costs": [
        25,
        40,
        75
      ]
    },
    {
      "id": "ev_mor_1",
      "bx": 0.25,
      "bz": -4.5,
      "zone": "plateau",
      "type": "mortar",
      "level": 0,
      "costs": [
        45,
        75,
        115
      ]
    },
    {
      "id": "ev_ice_1",
      "bx": 13.25,
      "bz": -2.75,
      "zone": "valley",
      "type": "frost",
      "level": 0,
      "costs": [
        40,
        65,
        105
      ]
    },
    {
      "id": "ev_bar_1",
      "bx": -5.75,
      "bz": 0.5,
      "zone": "plateau",
      "type": "barracks",
      "level": 1,
      "costs": [
        40,
        70,
        110
      ]
    },
    {
      "id": "ev_brc_1",
      "bx": -10.4,
      "bz": -0.5,
      "zone": "plateau",
      "type": "barricade",
      "level": 0,
      "costs": [
        30,
        60
      ]
    },
    {
      "id": "ev_cas_1",
      "bx": -4.2,
      "bz": -6.4,
      "zone": "plateau",
      "type": "castle_upgrade",
      "level": 0,
      "costs": [
        45,
        85,
        130
      ]
    },
    {
      "id": "ev_can_1",
      "bx": 12.5,
      "bz": 7.5,
      "zone": "valley",
      "type": "cannon",
      "level": 0,
      "costs": [
        50,
        80,
        120
      ]
    },
    {
      "id": "ev_mag_1",
      "bx": 13.5,
      "bz": 0.25,
      "zone": "valley",
      "type": "magic",
      "level": 0,
      "costs": [
        55,
        90,
        135
      ]
    }
  ]
});

MapRegistry.register('map_05_crystal_canyon', {
  "id": "map_05_crystal_canyon",
  "name": "קניון הגבישים",
  "description": "מעבר צר זרוע גבישים זוהרים — אידיאלי למגדלי קסם וכפור.",
  "difficulty": "בינוני",
  "hpMult": 2.03,
  "theme": {
    "valleyColor": "#36456b",
    "plateauColor": "#4f6294",
    "roadColor": "#7f92bd",
    "fogColor": "#6273a8",
    "accentColor": "#a855f7"
  },
  "halfW": 19,
  "halfD": 17,
  "plateau": {
    "minX": -9.5,
    "maxX": 5.5,
    "minZ": -8.0,
    "maxZ": 5.5,
    "y": 3.2
  },
  "ramp": {
    "xCenter": -10.8,
    "halfWidth": 1.8,
    "zTop": -1.5,
    "zBottom": 4.5
  },
  "castle": {
    "x": -5.8,
    "z": -4.2,
    "collisionRadius": 4.8
  },
  "roadWaypointsBase": [
    [
      -13.0,
      -14.2
    ],
    [
      -16.2,
      -9.0
    ],
    [
      -16.4,
      2.0
    ],
    [
      -16.0,
      10.0
    ],
    [
      -13.5,
      13.8
    ],
    [
      -6.0,
      14.0
    ],
    [
      2.0,
      13.8
    ],
    [
      6.2,
      12.6
    ],
    [
      6.0,
      9.6
    ],
    [
      1.0,
      8.9
    ],
    [
      -5.0,
      9.0
    ],
    [
      -12.2,
      8.6
    ],
    [
      -10.8,
      1.5
    ],
    [
      -10.4,
      -2.5
    ],
    [
      -7.6,
      -3.8
    ]
  ],
  "initialPads": [
    {
      "id": "cc_mag_1",
      "bx": -13.5,
      "bz": -5,
      "zone": "valley",
      "type": "magic",
      "level": 1,
      "costs": [
        55,
        90,
        135
      ]
    },
    {
      "id": "cc_ice_1",
      "bx": -13.5,
      "bz": -2,
      "zone": "valley",
      "type": "frost",
      "level": 1,
      "costs": [
        40,
        65,
        105
      ]
    },
    {
      "id": "cc_bal_1",
      "bx": -3.5,
      "bz": -1.75,
      "zone": "plateau",
      "type": "ballista",
      "level": 0,
      "costs": [
        25,
        45,
        80
      ]
    },
    {
      "id": "cc_mor_1",
      "bx": 6.5,
      "bz": 6.75,
      "zone": "valley",
      "type": "mortar",
      "level": 0,
      "costs": [
        45,
        75,
        115
      ]
    },
    {
      "id": "cc_bar_1",
      "bx": -5.5,
      "bz": 2.75,
      "zone": "plateau",
      "type": "barracks",
      "level": 0,
      "costs": [
        40,
        70,
        110
      ]
    },
    {
      "id": "cc_brc_1",
      "bx": -10.4,
      "bz": -0.5,
      "zone": "plateau",
      "type": "barricade",
      "level": 0,
      "costs": [
        30,
        60
      ]
    },
    {
      "id": "cc_cas_1",
      "bx": -4.2,
      "bz": -6.4,
      "zone": "plateau",
      "type": "castle_upgrade",
      "level": 0,
      "costs": [
        45,
        85,
        130
      ]
    },
    {
      "id": "cc_can_1",
      "bx": -16.5,
      "bz": 15.25,
      "zone": "valley",
      "type": "cannon",
      "level": 0,
      "costs": [
        50,
        80,
        120
      ]
    },
    {
      "id": "cc_cat_1",
      "bx": -13.5,
      "bz": 1,
      "zone": "valley",
      "type": "catapult",
      "level": 0,
      "costs": [
        65,
        100,
        145
      ]
    }
  ]
});

MapRegistry.register('map_06_iron_harbor', {
  "id": "map_06_iron_harbor",
  "name": "נמל הברזל",
  "description": "מזח אבן תעשייתי עם קו ירי ישר ומהיר במיוחד בחזית הדרומית.",
  "difficulty": "קשה",
  "hpMult": 3.34,
  "theme": {
    "valleyColor": "#455a64",
    "plateauColor": "#607d8b",
    "roadColor": "#90a4ae",
    "fogColor": "#b0bec5",
    "accentColor": "#0ea5e9"
  },
  "halfW": 19,
  "halfD": 17,
  "plateau": {
    "minX": -9.5,
    "maxX": 5.5,
    "minZ": -8.0,
    "maxZ": 5.5,
    "y": 3.2
  },
  "ramp": {
    "xCenter": -10.8,
    "halfWidth": 1.8,
    "zTop": -1.5,
    "zBottom": 4.5
  },
  "castle": {
    "x": -5.8,
    "z": -4.2,
    "collisionRadius": 4.8
  },
  "roadWaypointsBase": [
    [
      -6.0,
      -14.2
    ],
    [
      2.0,
      -14.0
    ],
    [
      8.0,
      -13.2
    ],
    [
      9.6,
      -9.0
    ],
    [
      9.4,
      -2.0
    ],
    [
      9.6,
      4.0
    ],
    [
      10.5,
      8.8
    ],
    [
      6.0,
      10.8
    ],
    [
      0.0,
      10.5
    ],
    [
      -6.0,
      10.8
    ],
    [
      -11.5,
      10.4
    ],
    [
      -13.8,
      6.0
    ],
    [
      -10.8,
      1.5
    ],
    [
      -10.4,
      -2.5
    ],
    [
      -7.6,
      -3.8
    ]
  ],
  "initialPads": [
    {
      "id": "ih_can_1",
      "bx": -4.75,
      "bz": 7.25,
      "zone": "valley",
      "type": "cannon",
      "level": 1,
      "costs": [
        50,
        80,
        120
      ]
    },
    {
      "id": "ih_cat_1",
      "bx": -0.5,
      "bz": 7,
      "zone": "valley",
      "type": "catapult",
      "level": 1,
      "costs": [
        65,
        100,
        145
      ]
    },
    {
      "id": "ih_bal_1",
      "bx": -1,
      "bz": -6.25,
      "zone": "plateau",
      "type": "ballista",
      "level": 0,
      "costs": [
        25,
        45,
        80
      ]
    },
    {
      "id": "ih_ice_1",
      "bx": 6.5,
      "bz": -9.25,
      "zone": "valley",
      "type": "frost",
      "level": 0,
      "costs": [
        40,
        65,
        105
      ]
    },
    {
      "id": "ih_bar_1",
      "bx": -6,
      "bz": 0.75,
      "zone": "plateau",
      "type": "barracks",
      "level": 0,
      "costs": [
        40,
        70,
        110
      ]
    },
    {
      "id": "ih_brc_1",
      "bx": -10.4,
      "bz": -0.5,
      "zone": "plateau",
      "type": "barricade",
      "level": 0,
      "costs": [
        30,
        60
      ]
    },
    {
      "id": "ih_cas_1",
      "bx": -4.2,
      "bz": -6.4,
      "zone": "plateau",
      "type": "castle_upgrade",
      "level": 0,
      "costs": [
        45,
        85,
        130
      ]
    },
    {
      "id": "ih_mor_1",
      "bx": 3.75,
      "bz": -10.25,
      "zone": "valley",
      "type": "mortar",
      "level": 0,
      "costs": [
        55,
        85,
        125
      ]
    },
    {
      "id": "ih_mag_1",
      "bx": 7,
      "bz": 5.25,
      "zone": "valley",
      "type": "magic",
      "level": 0,
      "costs": [
        55,
        90,
        135
      ]
    }
  ]
});

MapRegistry.register('map_07_autumn_highlands', {
  "id": "map_07_autumn_highlands",
  "name": "רמות השלכת",
  "description": "גבעות זהב וארגמן עם מסלול ארוך המקיף את המבצר משלושה כיוונים.",
  "difficulty": "קל",
  "hpMult": 2.86,
  "theme": {
    "valleyColor": "#a66335",
    "plateauColor": "#bf7a41",
    "roadColor": "#6e4c36",
    "fogColor": "#e3ba91",
    "accentColor": "#f97316"
  },
  "halfW": 19,
  "halfD": 17,
  "plateau": {
    "minX": -9.5,
    "maxX": 5.5,
    "minZ": -8.0,
    "maxZ": 5.5,
    "y": 3.2
  },
  "ramp": {
    "xCenter": -10.8,
    "halfWidth": 1.8,
    "zTop": -1.5,
    "zBottom": 4.5
  },
  "castle": {
    "x": -5.8,
    "z": -4.2,
    "collisionRadius": 4.8
  },
  "roadWaypointsBase": [
    [
      -4.0,
      -10.6
    ],
    [
      -8.5,
      -10.6
    ],
    [
      -12.2,
      -10.9
    ],
    [
      -15.0,
      -12.7
    ],
    [
      -12.2,
      -14.4
    ],
    [
      -3.0,
      -14.4
    ],
    [
      6.0,
      -14.4
    ],
    [
      12.5,
      -14.0
    ],
    [
      15.8,
      -9.0
    ],
    [
      16.2,
      -1.0
    ],
    [
      15.6,
      7.0
    ],
    [
      12.5,
      12.4
    ],
    [
      5.0,
      13.4
    ],
    [
      -3.0,
      13.4
    ],
    [
      -9.5,
      12.4
    ],
    [
      -13.6,
      9.0
    ],
    [
      -13.8,
      5.0
    ],
    [
      -10.8,
      1.5
    ],
    [
      -10.4,
      -2.5
    ],
    [
      -7.6,
      -3.8
    ]
  ],
  "initialPads": [
    {
      "id": "ah_bal_1",
      "bx": -10.75,
      "bz": -7.75,
      "zone": "valley",
      "type": "ballista",
      "level": 1,
      "costs": [
        25,
        45,
        80
      ]
    },
    {
      "id": "ah_mor_1",
      "bx": -4.5,
      "bz": 9.75,
      "zone": "valley",
      "type": "mortar",
      "level": 0,
      "costs": [
        45,
        75,
        115
      ]
    },
    {
      "id": "ah_cat_1",
      "bx": -0.6,
      "bz": -4.5,
      "zone": "plateau",
      "type": "catapult",
      "level": 0,
      "costs": [
        65,
        100,
        145
      ]
    },
    {
      "id": "ah_ice_1",
      "bx": -4.25,
      "bz": -1,
      "zone": "plateau",
      "type": "frost",
      "level": 0,
      "costs": [
        40,
        65,
        105
      ]
    },
    {
      "id": "ah_bar_1",
      "bx": -10,
      "bz": 8.5,
      "zone": "valley",
      "type": "barracks",
      "level": 0,
      "costs": [
        40,
        70,
        110
      ]
    },
    {
      "id": "ah_brc_1",
      "bx": -10.4,
      "bz": -0.5,
      "zone": "plateau",
      "type": "barricade",
      "level": 0,
      "costs": [
        30,
        60
      ]
    },
    {
      "id": "ah_cas_1",
      "bx": -4.2,
      "bz": -6.4,
      "zone": "plateau",
      "type": "castle_upgrade",
      "level": 0,
      "costs": [
        45,
        85,
        130
      ]
    },
    {
      "id": "ah_can_1",
      "bx": 12,
      "bz": 6.75,
      "zone": "valley",
      "type": "cannon",
      "level": 1,
      "costs": [
        50,
        80,
        120
      ]
    },
    {
      "id": "ah_mag_1",
      "bx": 12.5,
      "bz": -8.5,
      "zone": "valley",
      "type": "magic",
      "level": 0,
      "costs": [
        55,
        90,
        135
      ]
    }
  ]
});

MapRegistry.register('map_08_twin_bridges', {
  "id": "map_08_twin_bridges",
  "name": "הגשרים התאומים",
  "description": "מעבר מעל נהר כפול עם פיצול דרמטי במרכז העמק.",
  "difficulty": "קשה",
  "hpMult": 2.49,
  "theme": {
    "valleyColor": "#3e6b73",
    "plateauColor": "#598991",
    "roadColor": "#b8b2a6",
    "fogColor": "#9cc0c7",
    "accentColor": "#14b8a6"
  },
  "halfW": 19,
  "halfD": 17,
  "plateau": {
    "minX": -9.5,
    "maxX": 5.5,
    "minZ": -8.0,
    "maxZ": 5.5,
    "y": 3.2
  },
  "ramp": {
    "xCenter": -10.8,
    "halfWidth": 1.8,
    "zTop": -1.5,
    "zBottom": 4.5
  },
  "castle": {
    "x": -5.8,
    "z": -4.2,
    "collisionRadius": 4.8
  },
  "roadWaypointsBase": [
    [
      13.5,
      -14.3
    ],
    [
      9.2,
      -10.0
    ],
    [
      11.0,
      -5.5
    ],
    [
      16.2,
      -3.5
    ],
    [
      16.0,
      2.5
    ],
    [
      10.5,
      5.5
    ],
    [
      9.3,
      9.8
    ],
    [
      13.5,
      13.6
    ],
    [
      7.0,
      14.2
    ],
    [
      2.5,
      10.5
    ],
    [
      -3.0,
      9.0
    ],
    [
      -8.0,
      10.5
    ],
    [
      -11.5,
      13.5
    ],
    [
      -14.4,
      10.5
    ],
    [
      -13.6,
      5.0
    ],
    [
      -10.8,
      1.5
    ],
    [
      -10.4,
      -2.5
    ],
    [
      -7.6,
      -3.8
    ]
  ],
  "initialPads": [
    {
      "id": "tb_bal_1",
      "bx": 6.25,
      "bz": 9.5,
      "zone": "valley",
      "type": "ballista",
      "level": 0,
      "costs": [
        25,
        45,
        80
      ]
    },
    {
      "id": "tb_can_1",
      "bx": -6.75,
      "bz": 7,
      "zone": "valley",
      "type": "cannon",
      "level": 1,
      "costs": [
        50,
        80,
        120
      ]
    },
    {
      "id": "tb_mor_1",
      "bx": 0,
      "bz": -5,
      "zone": "plateau",
      "type": "mortar",
      "level": 1,
      "costs": [
        45,
        75,
        115
      ]
    },
    {
      "id": "tb_ice_1",
      "bx": -10.5,
      "bz": 6.5,
      "zone": "valley",
      "type": "frost",
      "level": 0,
      "costs": [
        40,
        65,
        105
      ]
    },
    {
      "id": "tb_bar_1",
      "bx": -6,
      "bz": 0.75,
      "zone": "plateau",
      "type": "barracks",
      "level": 0,
      "costs": [
        40,
        70,
        110
      ]
    },
    {
      "id": "tb_brc_1",
      "bx": -10.4,
      "bz": -0.5,
      "zone": "plateau",
      "type": "barricade",
      "level": 0,
      "costs": [
        30,
        60
      ]
    },
    {
      "id": "tb_cas_1",
      "bx": -4.2,
      "bz": -6.4,
      "zone": "plateau",
      "type": "castle_upgrade",
      "level": 0,
      "costs": [
        45,
        85,
        130
      ]
    },
    {
      "id": "tb_cat_1",
      "bx": 6.75,
      "bz": 6.25,
      "zone": "valley",
      "type": "catapult",
      "level": 0,
      "costs": [
        65,
        100,
        145
      ]
    },
    {
      "id": "tb_mag_1",
      "bx": 17,
      "bz": -6.5,
      "zone": "valley",
      "type": "magic",
      "level": 1,
      "costs": [
        55,
        90,
        135
      ]
    }
  ]
});

MapRegistry.register('map_09_shadow_citadel', {
  "id": "map_09_shadow_citadel",
  "name": "מצודת הצללים",
  "description": "שדה קרב אפי ולילי עם רצף גלים מהיר — אתגר הקצה של Kingshot 3D.",
  "difficulty": "אפי",
  "hpMult": 3,
  "theme": {
    "valleyColor": "#1e1b2e",
    "plateauColor": "#2d2847",
    "roadColor": "#453e66",
    "fogColor": "#161324",
    "accentColor": "#8b5cf6"
  },
  "halfW": 20,
  "halfD": 18,
  "plateau": {
    "minX": -9.8,
    "maxX": 5.6,
    "minZ": -8.4,
    "maxZ": 5.6,
    "y": 3.8
  },
  "ramp": {
    "xCenter": -11.0,
    "halfWidth": 1.8,
    "zTop": -1.5,
    "zBottom": 4.5
  },
  "castle": {
    "x": -6.0,
    "z": -4.4,
    "collisionRadius": 4.8
  },
  "roadWaypointsBase": [
    [
      1.0,
      -15.2
    ],
    [
      -5.0,
      -15.2
    ],
    [
      -10.5,
      -15.0
    ],
    [
      -15.0,
      -13.6
    ],
    [
      -16.6,
      -8.0
    ],
    [
      -15.2,
      -3.0
    ],
    [
      -17.0,
      2.5
    ],
    [
      -16.4,
      8.5
    ],
    [
      -14.6,
      11.2
    ],
    [
      -12.6,
      8.6
    ],
    [
      -11.0,
      1.5
    ],
    [
      -10.6,
      -2.5
    ],
    [
      -7.8,
      -4.0
    ]
  ],
  "initialPads": [
    {
      "id": "sc_mag_1",
      "bx": -10.25,
      "bz": -11.25,
      "zone": "valley",
      "type": "magic",
      "level": 1,
      "costs": [
        55,
        90,
        135
      ]
    },
    {
      "id": "sc_cat_1",
      "bx": -12.25,
      "bz": -4.75,
      "zone": "valley",
      "type": "catapult",
      "level": 1,
      "costs": [
        65,
        100,
        145
      ]
    },
    {
      "id": "sc_can_1",
      "bx": -1.25,
      "bz": -6.75,
      "zone": "plateau",
      "type": "cannon",
      "level": 1,
      "costs": [
        50,
        80,
        120
      ]
    },
    {
      "id": "sc_ice_1",
      "bx": -4.75,
      "bz": -0.75,
      "zone": "plateau",
      "type": "frost",
      "level": 1,
      "costs": [
        40,
        65,
        105
      ]
    },
    {
      "id": "sc_bar_1",
      "bx": -13,
      "bz": -10.5,
      "zone": "valley",
      "type": "barracks",
      "level": 0,
      "costs": [
        40,
        70,
        110
      ]
    },
    {
      "id": "sc_brc_1",
      "bx": -10.6,
      "bz": -0.5,
      "zone": "plateau",
      "type": "barricade",
      "level": 1,
      "costs": [
        30,
        60
      ]
    },
    {
      "id": "sc_cas_1",
      "bx": -4.2,
      "bz": -6.6,
      "zone": "plateau",
      "type": "castle_upgrade",
      "level": 0,
      "costs": [
        45,
        85,
        130
      ]
    },
    {
      "id": "sc_mor_1",
      "bx": -14,
      "bz": 2.5,
      "zone": "valley",
      "type": "mortar",
      "level": 1,
      "costs": [
        55,
        85,
        125
      ]
    },
    {
      "id": "sc_bal_1",
      "bx": -9,
      "bz": 7.25,
      "zone": "valley",
      "type": "ballista",
      "level": 1,
      "costs": [
        25,
        45,
        80
      ]
    }
  ]
});
