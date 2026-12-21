// =========================================================================
// 35. Yard detail (graphics, visual only): the big open floor of the fort gets life —
//     worn earth and darker grass patches, swaying tall-grass clumps, and per-theme
//     small things: wildflowers (green/dry maps), snow drifts (snow), glowing mushrooms
//     (dark), pebble clusters (all). Placed only where buildCourtyard says the yard is free
//     (paths, pads, castle, ramp top stay clear). No raycast, no shadows cast, no gameplay.
//     ?yard=0 turns it off.
// =========================================================================
(function () {
  if (typeof WorldMap === 'undefined') return;
  if (new URLSearchParams(location.search).get('yard') === '0') return;
  const YD = { uTime: { value: 0 } };
  window.YARD_DETAIL = YD;

  let patchTex = null;
  const makePatchTex = () => {
    if (patchTex) return patchTex;
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), r = WorldMap.rng(911);
    for (let i = 0; i < 22; i++) {      // lumpy blob from soft dots, ragged edge
      const a = r() * 6.28, d = r() * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, rad = 18 + r() * 22;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
    }
    const id = g.getImageData(0, 0, S, S), px = id.data;   // speckle: grain inside the patch
    for (let i = 0; i < px.length; i += 4) px[i + 3] = Math.min(255, px[i + 3] * (0.75 + r() * 0.5));
    g.putImageData(id, 0, 0);
    patchTex = new THREE.CanvasTexture(c);
    return patchTex;
  };

  // Crossed-blade clump that sways (vertex shader, phase from world position)
  const swayMat = color => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide, flatShading: true });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = YD.uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 wp = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
          vec3 wp = vec3(0.0);
        #endif
        float bend = transformed.y * transformed.y;
        float ph = uTime * 1.7 + wp.x * 0.31 + wp.z * 0.23;
        transformed.x += sin(ph) * 0.22 * bend;
        transformed.z += cos(ph * 0.8 + 1.3) * 0.12 * bend;`);
    };
    return m;
  };
  const clumpGeo = () => {
    const pos = [];
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2 + (k % 2) * 0.5, ca = Math.cos(a), sa = Math.sin(a);
      const ox = ca * 0.18, oz = sa * 0.18, h = 0.7 + (k % 3) * 0.22, w = 0.09, lean = 0.22;
      pos.push(ox - sa * w, 0, oz + ca * w, ox + sa * w, 0, oz - ca * w, ox + ca * lean, h, oz + sa * lean);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return g;
  };

  // The world is built before this file loads (12_engine boots on load), so build lazily from the
  // per-frame courtyard update, once per courtyard (a map rebuild makes a new one).
  const origUpd = WorldMap.prototype.updateCourtyard;
  WorldMap.prototype.updateCourtyard = function (time) {
    YD.uTime.value = time;
    if (this.courtyard && this._yardDetailFor !== this.courtyard) {
      this._yardDetailFor = this.courtyard;
      try { buildDetail.call(this); } catch (e) { console.warn('yard detail', e); }
    }
    return origUpd.call(this, time);
  };

  function buildDetail() {
    const free = this.yardFree, yard = this.courtyard;
    if (!free || !yard) return;
    const p = WorldLayout.plateau, Y = this.yardY;
    const rnd = WorldMap.rng((this.seed || 1) ^ 0x2f6a91c3);
    const kind = WorldMap.themeKind(WorldLayout.theme);
    const fol = this.foliage;
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const spot = (d, tries = 60) => {
      for (let t = 0; t < tries; t++) {
        const x = p.minX + 1.5 + rnd() * (p.maxX - p.minX - 3), z = p.minZ + 1.5 + rnd() * (p.maxZ - p.minZ - 3);
        if (free(x, z, d)) return { x, z };
      }
      return null;
    };
    const inst = (geo, mat, list, set) => {
      if (!list.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, i) => { set(it, dummy, col); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); im.setColorAt(i, col); });
      im.castShadow = false; im.receiveShadow = true; im.raycast = () => {};
      yard.add(im); return im;
    };

    // 1. Ground patches: worn earth (warm) and lush/dark grass (cool), flat, under everything else
    const earth = kind === 'snow' ? new THREE.Color('#f4f8fb') : kind === 'dark' ? new THREE.Color('#2a2430') : new THREE.Color('#6b5a47');
    const lush = kind === 'snow' ? new THREE.Color('#9fb7c2') : fol.deep.clone();
    const patchMat = new THREE.MeshStandardMaterial({ map: makePatchTex(), transparent: true, depthWrite: false, roughness: 1,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const patches = [];
    for (let i = 0; i < 18; i++) { const s = spot(0.6); if (s) patches.push({ ...s, r: 1.6 + rnd() * 2.6, worn: i % 4 === 0 }); }
    inst(new THREE.PlaneGeometry(2, 2), patchMat, patches, (it, d, c) => {
      d.position.set(it.x, Y + 0.012, it.z); d.rotation.set(-Math.PI / 2, 0, rnd() * 6.3);
      d.scale.set(it.r * (0.8 + rnd() * 0.5), it.r, 1);
      c.copy(it.worn ? earth : lush).multiplyScalar(0.9 + rnd() * 0.2);
    });

    // 2. Tall-grass clumps that sway, in small groups (not on snow, sparse on dark)
    if (kind !== 'snow') {
      const clumps = [], groups = kind === 'dark' ? 6 : 16;
      for (let gi = 0; gi < groups; gi++) {
        const s = spot(0.8); if (!s) continue;
        const n = 3 + Math.floor(rnd() * 5);
        for (let k = 0; k < n; k++) {
          const x = s.x + (rnd() - 0.5) * 2.4, z = s.z + (rnd() - 0.5) * 2.4;
          if (free(x, z, 0.2)) clumps.push({ x, z, s: 0.8 + rnd() * 0.7 });
        }
      }
      const base = fol.top.clone().lerp(fol.mid, 0.4);
      inst(clumpGeo(), swayMat('#ffffff'), clumps, (it, d, c) => {
        d.position.set(it.x, Y, it.z); d.rotation.set(0, rnd() * 6.3, 0); d.scale.set(it.s, it.s * (0.85 + rnd() * 0.5), it.s);
        c.copy(base).multiplyScalar(0.85 + rnd() * 0.3);
      });
    }

    // 3. Per theme: flowers / snow drifts / glowing mushrooms
    if (kind === 'green' || kind === 'dry' || kind === 'muted') {
      const pal = kind === 'dry' ? ['#f2c14e', '#e8772e', '#f6efe0'] : ['#f6f3ea', '#f5cf3a', '#d9534f', '#9b7fd4', '#f08fb0'];
      const fl = [];
      for (let gi = 0; gi < 22; gi++) {
        const s = spot(0.5); if (!s) continue;
        const colr = pal[Math.floor(rnd() * pal.length)], n = 4 + Math.floor(rnd() * 6);
        for (let k = 0; k < n; k++) {
          const x = s.x + (rnd() - 0.5) * 1.8, z = s.z + (rnd() - 0.5) * 1.8;
          if (free(x, z, 0.1)) fl.push({ x, z, c: colr });
        }
      }
      // stem + head as one geometry: thin stem from 0 to 0.42, head a small flat octahedron on top
      const stem = new THREE.CylinderGeometry(0.018, 0.022, 0.42, 3); stem.translate(0, 0.21, 0);
      const head = new THREE.OctahedronGeometry(0.11, 0); head.scale(1, 0.55, 1); head.translate(0, 0.46, 0);
      const nc = (g, hex) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), cc = new THREE.Color(hex); for (let i = 0; i < n; i++) cc.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
      const flower = mergeGeos([nc(stem.index ? stem.toNonIndexed() : stem, '#3f5a22'), nc(head.index ? head.toNonIndexed() : head, '#ffffff')]);
      const m = swayMat('#ffffff'); m.vertexColors = true;
      inst(flower, m, fl, (it, d, c) => {
        const s = 0.85 + rnd() * 0.5;
        d.position.set(it.x, Y, it.z); d.rotation.set(0, rnd() * 6.3, 0); d.scale.set(s, s, s);
        c.set(it.c);     // instance colour tints the head; stem colour is dark so it stays green-brown
      });
    } else if (kind === 'snow') {
      const dr = [];
      for (let i = 0; i < 26; i++) { const s = spot(0.7); if (s) dr.push(s); }
      inst(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 }), dr, (it, d, c) => {
        const s = 0.5 + rnd() * 1.1;
        d.position.set(it.x, Y - 0.02, it.z); d.rotation.set(0, rnd() * 6.3, 0); d.scale.set(s * (1.2 + rnd()), s * 0.28, s);
        c.set('#f3f8fc');
      });
    } else if (kind === 'dark') {
      const mu = [];
      for (let gi = 0; gi < 12; gi++) {
        const s = spot(0.6); if (!s) continue;
        const n = 3 + Math.floor(rnd() * 4);
        for (let k = 0; k < n; k++) { const x = s.x + (rnd() - 0.5) * 1.4, z = s.z + (rnd() - 0.5) * 1.4; if (free(x, z, 0.1)) mu.push({ x, z }); }
      }
      const cap = new THREE.SphereGeometry(0.16, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.7, 1); cap.translate(0, 0.2, 0);
      const st = new THREE.CylinderGeometry(0.04, 0.05, 0.2, 5); st.translate(0, 0.1, 0);
      const glowMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });     // bloom makes these glow
      inst(cap, glowMat, mu, (it, d, c) => { const s = 0.8 + rnd() * 0.9; d.position.set(it.x, Y, it.z); d.rotation.set(0, rnd() * 6.3, 0); d.scale.setScalar(s); c.set(rnd() > 0.5 ? '#8ff0ff' : '#c79bff'); });
      inst(st, new THREE.MeshStandardMaterial({ color: '#d8d2e6', roughness: 0.8 }), mu, (it, d, c) => { const s = 0.8 + rnd() * 0.9; d.position.set(it.x, Y, it.z); d.rotation.set(0, 0, 0); d.scale.setScalar(s); c.set('#ffffff'); });
    }

    // 4. Pebble clusters (every theme), tinted from the cliff stone
    const peb = [];
    for (let gi = 0; gi < 14; gi++) {
      const s = spot(0.4); if (!s) continue;
      const n = 3 + Math.floor(rnd() * 5);
      for (let k = 0; k < n; k++) { const x = s.x + (rnd() - 0.5) * 1.5, z = s.z + (rnd() - 0.5) * 1.5; if (free(x, z, 0)) peb.push({ x, z }); }
    }
    const stone = kind === 'snow' ? new THREE.Color('#8d99a3') : kind === 'dark' ? new THREE.Color('#4a4552') : new THREE.Color('#9d8f7c');
    inst(new THREE.DodecahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }), peb, (it, d, c) => {
      const s = 0.6 + rnd() * 1.3;
      d.position.set(it.x, Y + 0.03, it.z); d.rotation.set(rnd() * 3, rnd() * 6.3, rnd() * 3); d.scale.set(s * (1 + rnd() * 0.5), s * 0.6, s);
      c.copy(stone).multiplyScalar(0.8 + rnd() * 0.4);
    });
  }

  // tiny merge for non-indexed geometries with position (+normal, colour)
  function mergeGeos(list) {
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'color']) {
      const arrs = list.map(g => g.attributes[name].array), n = arrs.reduce((s, a) => s + a.length, 0);
      const a = new Float32Array(n); let o = 0; arrs.forEach(x => { a.set(x, o); o += x.length; });
      out.setAttribute(name, new THREE.BufferAttribute(a, 3));
    }
    out.computeVertexNormals();
    return out;
  }
})();
