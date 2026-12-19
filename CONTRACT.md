# CONTRACT.md — חוזה ממשקים לעבודה מקבילית של Agents

המטרה: **כל Agent עובד רק בקובץ אחד שלו** בלי להתנגש באחרים, ואז מריצים `python3 build.py` כדי לקבל קובץ תצוגה יחיד (`dist/kingshot_3d.html`) שאפשר לפתוח מיד ב־Canvas או בדפדפן.

## חוקי ברזל

1. **אל תערוך את `dist/kingshot_3d.html` ישירות.** הוא נוצר אוטומטית על־ידי `python3 build.py`.  
2. **כל Agent נוגע רק בקובץ שהוקצה לו.** אין לשנות חתימות של פונקציות קיימות בלי לעדכן את הקובץ הזה.  
3. **אין תלויות חיצוניות חדשות** מלבד Three.js r128 שכבר טעון ב־`index.html`, ו־`js/vendor/GLTFLoader.js` (הטוען של three.js r128 עצמו) לטעינת מודלי GLB.  
4. תמונות חדשות נשמרות ב־`assets/<name>.jpg` ומופנות בשם הקובץ בלבד (לדוגמה `enemy_dragon.jpg`). ה־`build.py` מטמיע אותן אוטומטית כ־base64.

---

## חלוקת בעלות לפי קבצים

| קובץ | תחומי אחריות (Agent Owner) | תלוי ב־ |
| :---- | :---- | :---- |
| `src/index.html` | שלד ה־HUD, המיני־מפה והחלונות (התחלה, מגדיר, סיום) | — |
| `src/style.css` | עיצוב, צבעים, רספונסיביות ואנימציות CSS | `index.html` |
| `src/js/01_config.js` | `GameConfig` (`MAP_SCALE`, איזון, נתיבי תמונות), `WorldLayout`, `WAVES` | — |
| `src/js/02_registry.js` | מחלקת `Registry` גנרית (`register`, `get`, `has`, `all`) | — |
| `src/js/03_materials.js` | `TextureLibrary` ו־`MaterialLibrary` (חומרים וגיאומטריות משותפים) | Three.js |
| `src/js/03b_models.js` | `ModelLibrary` (טעינת מודלי GLB מ־`assets/models/`, לפי `ASSETS.md`) | Three.js, GLTFLoader |
| `src/js/04_audio.js` | `AudioSystem` (אפקטים קוליים Web Audio \+ השתקה) | — |
| `src/js/05_enemies.js` | `EnemyRegistry` \+ בוני מודלים תלת־ממדיים לאויבים | `01`, `02`, `03` |
| `src/js/06_towers.js` | `TowerRegistry` \+ מודלים והתנהגות ירי של כל מגדל | `02`, `03` |
| `src/js/07_world.js` | `WorldMap` (שטח ×3, רמפה, כביש, טירה, מכשולים) | `01`, `03` |
| `src/js/08_king.js` | `KingActor` (מודל המלך, מצב ושליטה) | `01`, `03` |
| `src/js/09_scene.js` | `SceneManager` (Renderer, מצלמות, זום, תאורה, רעידה) | Three.js |
| `src/js/10_input.js` | `InputController` (מקלדת, גרירה/ג'ויסטיק, יעד הליכה) | — |
| `src/js/11_minimap.js` | `MinimapRenderer` (ציור המיני־מפה והמרת קואורדינטות) | `01`, `07` |
| `src/js/12_engine.js` | `GameEngine` (לולאת המשחק, גלים, לחימה, UI) | הכל |

---

## חוזי ממשק (Contracts)

### 1\. הוספת אויב חדש (`src/js/05_enemies.js`)

```js
EnemyRegistry.register('unique_id', {
  name: 'שם בעברית',
  role: 'תיאור קצר למגדיר',
  portrait: GameConfig.ASSETS.enemies.unique_id, // או שם קובץ מ־assets/
  hp: 80,
  speed: 3.5,
  dmg: 10,
  reward: 5,
  radius: 0.6,
  scale: 1.0,
  isBoss: false,              // אופציונלי
  explodeOnHitCastle: false,  // אופציונלי
  buildModel(lib) {
    // חייב להחזיר:
    return {
      group: THREE.Group,
      parts: { legL, legR, armL, armR, head, torso } // אופציונלי לאנימציה
    };
  }
});
```

### 2\. הוספת מגדל חדש (`src/js/06_towers.js`)

```js
TowerRegistry.register('unique_id', {
  label: 'שם המגדל',
  maxLevel: 3,
  buildModel(level, lib) {
    return new THREE.Group();
  },
  updateBehavior(pad, dt, ctx) {
    // ctx מספק: { lib, audio, globalTime, allies, findNearestEnemy, spawnProjectile, spawnAlly }
  }
});
```

כדי שהמגדל יופיע על המפה, מוסיפים רשומה ב־`WorldLayout.initialPads` בתוך `src/js/01_config.js`.

### 3\. שינוי גודל המפה (`src/js/01_config.js` \+ `src/js/07_world.js`)

- `WorldMap` חייב לחשוף:  
  - `sampleCurve(dist, laneOffset)` → `{ x, y, z, yaw, u }`  
  - `getHeightAt(x, z)` → `number`  
  - `clampWalkable(x, z)` → `{ x, z }`  
  - `roadSamples` (מערך נקודות למיני־מפה)

---

## בנייה ובדיקה

לפני כל דחיפה: `sh tools/bump_version.sh` (מוסיף `?v=` לקבצי js/css כדי שטלפונים לא יטענו גרסה ישנה מהמטמון).

הערה: אין כרגע `build.py` ולא תיקיית `src/`; הקבצים נמצאים ישירות ב־`index.html` וב־`js/`, והמשחק רץ כמו שהוא ב־GitHub Pages. לבדיקה: `node tools/shot_game.mjs . out` (ראו `ASSETS.md`).

```sh
python3 build.py
```

הפלט נכתב אל `dist/kingshot_3d.html`.