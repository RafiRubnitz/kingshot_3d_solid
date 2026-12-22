// Ground detail (Roadmap 1h follow-up, graphics): the valley ground outside the fort was one small texture tiled
// ~9 times, so from the game camera it read as a flat, repeating sheet. This patches only the valley ground
// material with world-space noise: big soft patches of lusher and drier ground, worn dirt patches in the map's
// road colour, a little colour drift and a fine break-up that hides the tile repeat. Lower ground in the
// relief gets a touch darker. Visual only (no game numbers, no geometry). `?ground=0` = old look.
(function () {
  if (typeof WorldMap === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]ground=0\b/.test(location.search)) return;

  // Tileable fractal value noise in a canvas: R = coarse, G = mid, B = fine (each channel its own seed)
  let noiseTex = null;
  function makeNoise() {
    if (noiseTex) return noiseTex;
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N);
    const chan = (seed, oct0) => {
      const out = new Float32Array(N * N);
      let rnd = seed >>> 0;
      const r = () => ((rnd = (rnd * 1664525 + 1013904223) >>> 0) / 4294967296);
      let amp = 1, tot = 0;
      for (let o = 0; o < 5; o++) {
        const cells = oct0 << o, grid = new Float32Array(cells * cells);
        for (let i = 0; i < grid.length; i++) grid[i] = r();
        const step = N / cells;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const gx = x / step, gy = y / step, x0 = Math.floor(gx), y0 = Math.floor(gy);
          let fx = gx - x0, fy = gy - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
          const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
          const a = grid[y0 * cells + x0], b = grid[y0 * cells + x1], c2 = grid[y1 * cells + x0], d = grid[y1 * cells + x1];
          out[y * N + x] += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c2 * (1 - fx) + d * fx) * fy);
        }
        tot += amp; amp *= 0.5;
      }
      for (let i = 0; i < out.length; i++) out[i] /= tot;
      return out;
    };
    const R = chan(11, 2), G = chan(29, 4), B = chan(53, 8);
    for (let i = 0; i < N * N; i++) {
      img.data[i * 4] = R[i] * 255; img.data[i * 4 + 1] = G[i] * 255; img.data[i * 4 + 2] = B[i] * 255; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    noiseTex = new THREE.CanvasTexture(c);
    noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
    return noiseTex;
  }

  // Colours per map family: lush/dry tints multiply the ground, dirt replaces it in worn patches
  function palette(world) {
    const theme = (typeof WorldLayout !== 'undefined' && WorldLayout.theme) || {};
    const kind = (world.foliage && world.foliage.kind) || 'green';
    const road = new THREE.Color(theme.roadColor || '#9b7b55');
    const P = {
      green: { lush: '#7f9a52', dry: '#d8c27a', dirt: '#8a6a44', k: 1.0 },
      dry:   { lush: '#b59a62', dry: '#f2dca8', dirt: '#9c7448', k: 0.9 },
      muted: { lush: '#8a8f86', dry: '#c9c4b2', dirt: '#6f6258', k: 0.8 },
      snow:  { lush: '#b9cbe0', dry: '#ffffff', dirt: '#8f9aa6', k: 0.55 },
      dark:  { lush: '#5a4c6e', dry: '#9a8aa8', dirt: '#4a3d3a', k: 0.85 }
    }[kind] || { lush: '#8a8f86', dry: '#c9c4b2', dirt: '#6f6258', k: 0.8 };
    const dirt = new THREE.Color(P.dirt).lerp(road, 0.45);
    return { lush: new THREE.Color(P.lush), dry: new THREE.Color(P.dry), dirt, k: P.k };
  }

  function patch(mat, world) {
    const pal = palette(world);
    const U = {
      uGdNoise: { value: makeNoise() },
      uGdLush: { value: pal.lush }, uGdDry: { value: pal.dry }, uGdDirt: { value: pal.dirt }, uGdK: { value: pal.k }
    };
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 vGdW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vGdW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = 'uniform sampler2D uGdNoise; uniform vec3 uGdLush, uGdDry, uGdDirt; uniform float uGdK; varying vec3 vGdW;\n' +
        sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 p = vGdW.xz;
          float big = texture2D(uGdNoise, p * 0.0042 + vec2(0.13, 0.71)).r;
          float mid = texture2D(uGdNoise, p * 0.019 + vec2(0.37, 0.05)).g;
          float fine = texture2D(uGdNoise, p * 0.085).b;
          float warp = texture2D(uGdNoise, p * 0.011 + vec2(0.6, 0.2)).g;
          // lush <-> dry big patches (multiply, so the base texture keeps its grain)
          float dryK = smoothstep(0.38, 0.66, big + (warp - 0.5) * 0.25);
          vec3 tint = mix(uGdLush * 1.28, uGdDry * 1.06, dryK);
          diffuseColor.rgb *= mix(vec3(1.0), tint, 0.55 * uGdK);
          // worn dirt patches, broken edges
          float dirtK = smoothstep(0.58, 0.68, mid * 0.75 + big * 0.25 + (fine - 0.5) * 0.18) * 0.78 * uGdK;
          diffuseColor.rgb = mix(diffuseColor.rgb, uGdDirt * (0.82 + fine * 0.36), dirtK);
          // tile break-up + slight low-ground shade
          diffuseColor.rgb *= 0.86 + fine * 0.22 + (mid - 0.5) * 0.12;
          diffuseColor.rgb *= clamp(0.9 + vGdW.y * 0.035, 0.82, 1.06);
        }`);
    };
    const prevKey = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => 'gd' + (prevKey ? prevKey.call(mat) : '');
    mat.userData.groundDetail = true;
    mat.needsUpdate = true;
  }

  // The valley ground: the biggest plane mesh with a vertex-coloured, textured standard material.
  // The world is built inside the GameEngine constructor (before this file loads) and again on map changes,
  // so look for it from the frame loop: once per world build (keyed on the group's first child).
  function findGround(w) {
    let best = null, bestArea = 0;
    for (const m of w.group.children) {
      if (!m.isMesh || !m.material || !m.material.isMeshStandardMaterial) continue;
      if (!m.material.vertexColors || !m.material.map) continue;
      const pr = m.geometry.parameters;
      const area = pr && pr.width && pr.height ? pr.width * pr.height : 0;
      if (area > bestArea) { bestArea = area; best = m; }
    }
    return best;
  }
  if (typeof GameEngine === 'undefined') return;
  const origUpdate = GameEngine.prototype.update;
  GameEngine.prototype.update = function (dt) {
    const w = this.worldMap;
    if (w && w.group && w.group.children[0] && w._gdKey !== w.group.children[0]) {
      w._gdKey = w.group.children[0];
      const g = findGround(w);
      if (g && !g.material.userData.groundDetail) {
        try { patch(g.material, w); } catch (e) { console.warn('ground detail off', e); }
      }
    }
    return origUpdate.apply(this, arguments);
  };
})();
