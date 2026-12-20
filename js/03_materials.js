// =========================================================================
// 3. PROCEDURAL TEXTURES & SHARED MATERIAL LIBRARY (Single Responsibility)
// =========================================================================
class TextureLibrary {
  static makeNoiseTex(baseHex, speckLight, speckDark, repeatX = 8, repeatY = 8) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 950; i++) {
      const x = Math.random() * 128, y = Math.random() * 128, r = 1 + Math.random() * 3.2;
      ctx.fillStyle = Math.random() > 0.48 ? speckLight : speckDark;
      ctx.globalAlpha = 0.08 + Math.random() * 0.12;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    return t;
  }

  // Dirt road strip (art direction step 3b): canvas x = along the road (tiles), y = across (0..1,
  // no tiling). Soft patches, two darker wheel ruts with a lighter packed crown between them,
  // edges that darken and fray, pebbles with a lit top and a shadow, and faint hoof prints.
  static makeRoadTex(baseHex) {
    const W = 256, H = 128;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const base = new THREE.Color(baseHex);
    const shade = k => { const col = base.clone(); col.offsetHSL(0, k < 0 ? 0.03 : -0.02, k); return '#' + col.getHexString(); };
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, W, H);
    const wrapX = (x, r, fn) => { for (const ox of [-W, 0, W]) if (x + ox + r >= 0 && x + ox - r <= W) fn(x + ox); };
    for (let i = 0; i < 34; i++) {   // soft light/dark patches
      const x = Math.random() * W, y = Math.random() * H, r = 14 + Math.random() * 34;
      const col = shade(Math.random() > 0.5 ? 0.07 : -0.08);
      wrapX(x, r, px => {
        const g = ctx.createRadialGradient(px, y, 0, px, y, r);
        g.addColorStop(0, col); g.addColorStop(1, col + '00');
        ctx.globalAlpha = 0.65; ctx.fillStyle = g; ctx.fillRect(px - r, y - r, r * 2, r * 2);
      });
    }
    // across-road profile: ruts at 30% / 70%, lighter crown in the middle, dark frayed edges
    const prof = ctx.createLinearGradient(0, 0, 0, H);
    const dk = shade(-0.13), rut = shade(-0.1), lt = shade(0.06);
    [[0, dk, 0.75], [0.1, dk, 0], [0.24, rut, 0], [0.3, rut, 0.55], [0.36, rut, 0], [0.5, lt, 0.4],
     [0.64, rut, 0], [0.7, rut, 0.55], [0.76, rut, 0], [0.9, dk, 0], [1, dk, 0.75]].forEach(([o, col, a]) => {
      const hx = Math.round(a * 255).toString(16).padStart(2, '0');
      prof.addColorStop(o, col + hx);
    });
    ctx.globalAlpha = 1; ctx.fillStyle = prof; ctx.fillRect(0, 0, W, H);
    // rut streaks: thin wavy darker lines along the ruts
    ctx.lineWidth = 1.2;
    for (const cy of [0.3, 0.7]) for (let k = 0; k < 7; k++) {
      const y0 = H * cy + (Math.random() - 0.5) * 9, amp = 0.6 + Math.random() * 1.4, ph = Math.random() * 6.3;
      ctx.strokeStyle = Math.random() > 0.35 ? shade(-0.17) : shade(0.08);
      ctx.globalAlpha = 0.18 + Math.random() * 0.2;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 4) {
        const y = y0 + Math.sin(x / W * Math.PI * 2 * 2 + ph) * amp;   // 2 full waves per tile -> seamless
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    // frayed grass-brown edges: little bites in from both sides
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * W, top = Math.random() > 0.5, d = 3 + Math.random() * 9, r = 2 + Math.random() * 5;
      ctx.globalAlpha = 0.35 + Math.random() * 0.3; ctx.fillStyle = shade(-0.18);
      wrapX(x, r, px => { ctx.beginPath(); ctx.ellipse(px, top ? d * 0.5 : H - d * 0.5, r * 1.6, d * 0.5, 0, 0, Math.PI * 2); ctx.fill(); });
    }
    // hoof prints / small dents along the crown
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * W, y = H * (0.42 + Math.random() * 0.16);
      ctx.globalAlpha = 0.2; ctx.fillStyle = shade(-0.12);
      wrapX(x, 3, px => { ctx.beginPath(); ctx.ellipse(px, y, 2.6, 1.8, 0, 0, Math.PI * 2); ctx.fill(); });
    }
    // pebbles: shadow, body, lit top-left
    for (let i = 0; i < 150; i++) {
      const x = Math.random() * W, y = 6 + Math.random() * (H - 12), r = 0.7 + Math.random() * 1.9;
      wrapX(x, r + 2, px => {
        ctx.globalAlpha = 0.35; ctx.fillStyle = shade(-0.22);
        ctx.beginPath(); ctx.arc(px + r * 0.45, y + r * 0.45, r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.85; ctx.fillStyle = Math.random() > 0.5 ? shade(0.1) : shade(-0.02);
        ctx.beginPath(); ctx.arc(px, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.5; ctx.fillStyle = shade(0.22);
        ctx.beginPath(); ctx.arc(px - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2); ctx.fill();
      });
    }
    ctx.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    return t;
  }

  // Richer tileable ground: soft light/dark patches plus short grass blades
  // (blades only for green-ish bases). Same colors API as makeNoiseTex.
  static makeGroundTex(baseHex, repeat = 6, grass) {
    const S = 256;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const ctx = c.getContext('2d');
    const base = new THREE.Color(baseHex);
    const shade = k => {
      const col = base.clone();
      col.offsetHSL(0, 0, k);
      return '#' + col.getHexString();
    };
    const hsl = {}; base.getHSL(hsl);
    const isGreen = grass !== undefined ? !!grass : (hsl.h > 0.17 && hsl.h < 0.45 && hsl.s > 0.25);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, S, S);
    // draw with wrap-around so the texture tiles seamlessly
    const wrapped = (x, y, r, fn) => {
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        if (x + ox + r < 0 || x + ox - r > S || y + oy + r < 0 || y + oy - r > S) continue;
        fn(x + ox, y + oy);
      }
    };
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * S, y = Math.random() * S, r = 24 + Math.random() * 56;
      const col = shade(Math.random() > 0.5 ? 0.09 : -0.11);
      wrapped(x, y, r, (px, py) => {
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, col); g.addColorStop(1, col + '00');
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = g;
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
      });
    }
    ctx.globalAlpha = 1;
    const light = shade(0.2), dark = shade(-0.16);
    const count = isGreen ? 2600 : 900;
    for (let i = 0; i < count; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      ctx.globalAlpha = 0.4 + Math.random() * 0.4;
      ctx.strokeStyle = Math.random() > 0.5 ? light : dark;
      ctx.fillStyle = ctx.strokeStyle;
      if (isGreen) {
        const h = 2.5 + Math.random() * 4.5, lean = (Math.random() - 0.5) * 2.5;
        wrapped(x, y, 8, (px, py) => {
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + lean, py - h); ctx.stroke();
        });
      } else {
        const r = 0.6 + Math.random() * 1.6;
        wrapped(x, y, r, (px, py) => { ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); });
      }
    }
    ctx.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = 4;
    return t;
  }

  static makeStoneTex() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#64748b'; ctx.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 6; r++) {
      const y = r * 22, off = (r % 2) * 18;
      for (let col = -1; col < 5; col++) {
        const x = col * 36 + off;
        ctx.fillStyle = ['#7c8a9b', '#6b7a8c', '#8896a6', '#5e6d7f'][(r + col + 8) % 4];
        ctx.fillRect(x + 2, y + 2, 32, 18);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    return t;
  }

  static makeWoodRoofTex() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#8b5732'; ctx.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 8; r++) {
      const y = r * 16;
      ctx.fillStyle = r % 2 === 0 ? '#9c663e' : '#7d4d2b';
      ctx.fillRect(0, y, 128, 15);
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = 'rgba(40,20,8,0.35)';
        ctx.strokeRect(i * 22 + (r % 2) * 10, y, 22, 15);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  static makeBarkTex() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4a3b2c';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 64; i++) {
      const x = Math.random() * 128;
      const w = 2 + Math.random() * 5;
      ctx.fillStyle = Math.random() > 0.45 ? '#362a1f' : '#5e4c3a';
      ctx.globalAlpha = 0.35 + Math.random() * 0.35;
      ctx.fillRect(x, 0, w, 128);
    }
    ctx.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    return t;
  }

  static makeFoliageTex() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4c9a2a';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 128;
      const y = Math.random() * 128;
      const r = 1.5 + Math.random() * 4.2;
      const rnd = Math.random();
      ctx.fillStyle = rnd > 0.65 ? '#74c425' : (rnd > 0.3 ? '#3e8422' : '#265817');
      ctx.globalAlpha = 0.35 + Math.random() * 0.4;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.5, 1.5);
    return t;
  }

  static createPadCanvas() {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    return { canvas, ctx, tex };
  }

  static drawPadTexture(pad, remain, affordable, progRatio) {
    const { ctx, tex } = pad.padTex;
    ctx.clearRect(0, 0, 256, 256);

    // hex plate on the stone foundation: slate when you can't pay yet, gold rim when you can
    const hex = (r) => { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; ctx.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } ctx.closePath(); };
    hex(118); ctx.fillStyle = affordable ? 'rgba(30, 41, 59, 0.86)' : 'rgba(30, 41, 59, 0.62)'; ctx.fill();
    ctx.lineWidth = 9; ctx.strokeStyle = affordable ? '#facc15' : 'rgba(226, 232, 240, 0.7)'; ctx.stroke();
    hex(100); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)'; ctx.stroke();

    ctx.font = '900 84px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(String(remain), 128, 108);
    ctx.fillStyle = affordable ? '#fef9c3' : '#ffffff';
    ctx.fillText(String(remain), 128, 102);

    ctx.font = '800 26px Arial, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(pad.label, 128, 162);

    ctx.beginPath(); ctx.arc(128, 200, 19, 0, Math.PI * 2);
    ctx.fillStyle = '#f59e0b'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#fef3c7'; ctx.stroke();

    if (progRatio > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(36, 226, 184, 14);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(36, 226, 184 * progRatio, 14);
    }
    tex.needsUpdate = true;
  }
}

class MaterialLibrary {
  constructor() {
    this.grassTex = TextureLibrary.makeGroundTex('#2f9a45', 6);
    this.valleyTex = TextureLibrary.makeGroundTex('#267f3b', 9);
    this.dirtTex = TextureLibrary.makeNoiseTex('#dfd2b2', '#f5ecd4', '#baa87c', 22, 3);
    this.stoneTex = TextureLibrary.makeStoneTex();
    this.roofTex = TextureLibrary.makeWoodRoofTex();
    this.barkTex = TextureLibrary.makeBarkTex();
    this.foliageTex = TextureLibrary.makeFoliageTex();

    this.mat = {
      enemyCrimson: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.48, metalness: 0.12 }),
      enemyDark: new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.55, metalness: 0.18 }),
      enemyLeather: new THREE.MeshStandardMaterial({ color: '#5c2020', roughness: 0.72 }),
      enemyIron: new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.65, roughness: 0.34 }),
      enemyDarkIron: new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.72, roughness: 0.32 }),
      enemySkin: new THREE.MeshStandardMaterial({ color: '#f1c29b', roughness: 0.65 }),
      shieldOrange: new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.4, metalness: 0.22 }),
      shieldRim: new THREE.MeshStandardMaterial({ color: '#fed7aa', roughness: 0.35, metalness: 0.4 }),
      gold: new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.78, roughness: 0.2, emissive: '#78350f', emissiveIntensity: 0.2 }),
      glowAmber: new THREE.MeshBasicMaterial({ color: '#fbbf24' }),
      glowFuse: new THREE.MeshBasicMaterial({ color: '#fb923c' }),
      iceBlue: new THREE.MeshStandardMaterial({ color: '#38bdf8', metalness: 0.25, roughness: 0.2, emissive: '#0284c7', emissiveIntensity: 0.25 }),
      iceGlow: new THREE.MeshBasicMaterial({ color: '#bae6fd' }),
      wood: new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 }),
      bombBlack: new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.6, roughness: 0.38 }),
      sapperHood: new THREE.MeshStandardMaterial({ color: '#6b2135', roughness: 0.72 }),
      goggleGlass: new THREE.MeshStandardMaterial({ color: '#4ade80', metalness: 0.4, roughness: 0.15, emissive: '#16a34a', emissiveIntensity: 0.35 }),
      allyBlue: new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.45 }),
      allyShield: new THREE.MeshStandardMaterial({ color: '#60a5fa', metalness: 0.35, roughness: 0.35 }),
      flashWhite: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      boltYellow: new THREE.MeshBasicMaterial({ color: '#fef08a' }),
      boltFire: new THREE.MeshBasicMaterial({ color: '#fb923c' }),
      arrowWhite: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      boulder: new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.9, flatShading: true }),
      treeBark: new THREE.MeshStandardMaterial({ map: this.barkTex, color: '#6b5b49', roughness: 0.94 }),
      treeLeafDeep: new THREE.MeshStandardMaterial({ map: this.foliageTex, color: '#2d6a1e', roughness: 0.88 }),
      treeLeafMid: new THREE.MeshStandardMaterial({ map: this.foliageTex, color: '#4c9a2a', roughness: 0.84 }),
      treeLeafTop: new THREE.MeshStandardMaterial({ map: this.foliageTex, color: '#74c425', roughness: 0.8 })
    };

    this.geo = {
      torso: new THREE.CylinderGeometry(0.32, 0.38, 0.66, 8),
      head: new THREE.SphereGeometry(0.26, 9, 8),
      limb: new THREE.BoxGeometry(0.16, 0.42, 0.16),
      arm: new THREE.BoxGeometry(0.15, 0.42, 0.15),
      helmet: new THREE.SphereGeometry(0.29, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.62),
      pauldron: new THREE.SphereGeometry(0.18, 7, 6),
      blade: new THREE.BoxGeometry(0.08, 0.68, 0.16),
      crossguard: new THREE.BoxGeometry(0.24, 0.08, 0.1),
      shieldBody: new THREE.BoxGeometry(0.76, 0.96, 0.12),
      shieldRim: new THREE.BoxGeometry(0.86, 1.06, 0.08),
      shieldCrest: new THREE.OctahedronGeometry(0.16, 0),
      eye: new THREE.BoxGeometry(0.08, 0.05, 0.06),
      coin: new THREE.CylinderGeometry(0.4, 0.4, 0.13, 12),
      arrow: new THREE.CylinderGeometry(0.06, 0.06, 1.15, 5),
      boulder: new THREE.DodecahedronGeometry(0.5, 0),
      particle: new THREE.BoxGeometry(0.28, 0.28, 0.28),
      iceShard: new THREE.OctahedronGeometry(0.36, 0),
      bomb: new THREE.SphereGeometry(0.32, 10, 8),
      treeFlare: new THREE.CylinderGeometry(0.28, 0.56, 0.75, 8),
      treeTrunk: new THREE.CylinderGeometry(0.18, 0.29, 1.55, 8),
      treeBranch: new THREE.CylinderGeometry(0.07, 0.13, 1.15, 6),
      treeCanopy: new THREE.IcosahedronGeometry(0.85, 1)
    };
    this.geo.arrow.rotateX(Math.PI / 2);
    this.geo.coin.rotateX(Math.PI / 2);
  }
}
