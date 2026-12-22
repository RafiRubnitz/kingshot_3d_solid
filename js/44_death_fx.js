// =========================================================================
// 44. DEATH DISSOLVE (Milestone 1 / feedback) — a fallen enemy no longer just sinks into
// the ground. After the fall and the dust puff, its body burns away from the feet up with
// a glowing ember edge (theme colour: orange, icy blue on snow maps, violet on dark maps,
// red for the boss), sheds rising embers, and a pale soul wisp floats up and fades.
// Replaces GameEngine.updateCorpses at load (called every frame by the engine, so it works
// for the daily map and every map change). Visual only. ?deathfx=0 = old sink.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]deathfx=0\b/.test(location.search)) return;
  const P = GameEngine.prototype;
  const D = { DUST_T: 0.72, START: 1.45, LEN: 1.35, END: 2.95, EMBERS: 7, MAX_SPARKS: 140 };
  const LOW = /[?&]q=low\b/.test(location.search);
  if (LOW) D.MAX_SPARKS = 60;

  const EDGE = { green: 0xff8a2a, dry: 0xff9a3c, muted: 0xffa04a, snow: 0x7dd3fc, dark: 0xc084fc };
  function edgeHex(boss) {
    if (boss) return 0xff3b3b;
    let k = 'green';
    try { k = WorldMap.themeKind(WorldLayout.theme) || 'green'; } catch (e) { /* keep */ }
    return EDGE[k] || EDGE.green;
  }

  // ---- dissolve material: clone per corpse, noise discard + glowing rim ----
  const NOISE = `
    float dfxH(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
    float dfxN(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
      return mix(mix(mix(dfxH(i),dfxH(i+vec3(1,0,0)),f.x),mix(dfxH(i+vec3(0,1,0)),dfxH(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(dfxH(i+vec3(0,0,1)),dfxH(i+vec3(1,0,1)),f.x),mix(dfxH(i+vec3(0,1,1)),dfxH(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
  function dissolveMat(src, u) {
    const m = src.clone();
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uDis = u.dis; sh.uniforms.uBase = u.base; sh.uniforms.uH = u.h; sh.uniforms.uEdge = u.edge;
      sh.vertexShader = 'varying vec3 vDfxW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n vDfxW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      const body = `
        float dfxK = (vDfxW.y - uBase) / uH;                 // 0 at feet .. 1 at head
        float dfxV = dfxN(vDfxW * 3.1) * 0.55 + dfxK * 0.45; // burn rises from the feet
        float dfxT = uDis * 1.25 - 0.1;
        if (dfxV < dfxT) discard;
        float dfxE = 1.0 - smoothstep(0.0, 0.09, dfxV - dfxT);`;
      let fs = 'uniform float uDis; uniform float uBase; uniform float uH; uniform vec3 uEdge; varying vec3 vDfxW;\n' + NOISE + '\n' + sh.fragmentShader;
      fs = fs.replace('void main() {', 'void main() {' + body);
      if (fs.indexOf('#include <emissivemap_fragment>') >= 0) {
        fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uEdge * dfxE * 3.0 * step(0.001, uDis);');
      } else {
        fs = fs.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb += uEdge * dfxE * 2.0 * step(0.001, uDis);');
      }
      sh.fragmentShader = fs;
    };
    m.customProgramCacheKey = () => 'kingshot-dissolve-' + (src.type || '');
    return m;
  }

  function startDissolve(eng, c) {
    const mesh = c.e.mesh;
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    const h = Math.max(0.6, box.max.y - box.min.y);
    const u = { dis: { value: 0 }, base: { value: box.min.y }, h: { value: h }, edge: { value: new THREE.Color(edgeHex(c.boss)) } };
    const made = new Map(); c.dfx = { u, mats: [], h, top: box.max.y };
    mesh.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const one = (mt) => {
        if (!made.has(mt)) { const d = dissolveMat(mt, u); made.set(mt, d); c.dfx.mats.push(d); }
        return made.get(mt);
      };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      o.castShadow = false;
    });
  }

  // ---- rising embers + soul wisp: pooled additive sprites ----
  let tex = null;
  function glowTex() {
    if (tex) return tex;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    tex = new THREE.CanvasTexture(cv); return tex;
  }
  function spark(eng, x, y, z, hex, size, life, vy, spread, wisp) {
    eng.dfxSparks = eng.dfxSparks || [];
    if (eng.dfxSparks.length >= D.MAX_SPARKS) return;
    const m = new THREE.SpriteMaterial({ map: glowTex(), color: hex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const s = new THREE.Sprite(m); s.position.set(x, y, z); s.scale.setScalar(size);
    eng.entityLayer.add(s);
    eng.dfxSparks.push({ s, life, max: life, vy, vx: (Math.random() - 0.5) * spread, vz: (Math.random() - 0.5) * spread, size, wisp, ph: Math.random() * 6 });
  }
  function updateSparks(eng, dt) {
    const a = eng.dfxSparks; if (!a || !a.length) return;
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i]; p.life -= dt; const t = 1 - Math.max(0, p.life) / p.max;
      p.ph += dt * 3;
      p.s.position.x += (p.vx + (p.wisp ? Math.sin(p.ph) * 0.5 : 0)) * dt;
      p.s.position.z += p.vz * dt;
      p.s.position.y += p.vy * dt * (p.wisp ? 1 : (1 - t * 0.5));
      p.s.material.opacity = p.wisp ? Math.sin(Math.min(1, t * 1.3) * Math.PI) * 0.7 : (1 - t);
      p.s.scale.setScalar(p.size * (p.wisp ? 0.7 + t * 0.9 : 1 - t * 0.6));
      if (p.life <= 0) { eng.entityLayer.remove(p.s); p.s.material.dispose(); a.splice(i, 1); }
    }
  }

  function finish(eng, c) {
    c.done = true; eng.entityLayer.remove(c.e.mesh);
    if (c.dfx) c.dfx.mats.forEach(m => m.dispose());
  }

  P.updateCorpses = function (dt) {
    updateSparks(this, dt);
    if (!this.corpses.length) return;
    for (const c of this.corpses) {
      if (c.done) continue;
      c.t += dt;
      c.e.anim.mixer.update(dt);
      if (c.boss === undefined) c.boss = !!(c.e.def && c.e.def.isBoss);
      const scale = c.boss ? 1.6 : 1;
      if (!c.dust && c.t > D.DUST_T) {
        c.dust = true;
        this.spawnParticles(c.e.x, c.e.y + 0.25, c.e.z, '#d6c7a1', 9, 3.2);
        this.spawnParticles(c.e.x, c.e.y + 0.2, c.e.z, '#a8a29e', 5, 2.4);
      }
      if (c.t > D.START) {
        if (!c.dfx) {
          try { startDissolve(this, c); } catch (err) { c.dfx = { fail: true, mats: [] }; }
          if (!c.dfx.fail) spark(this, c.e.x, c.e.y + 0.8 * scale, c.e.z, 0xe0f2fe, 1.1 * scale, 1.9, 1.5, 0.2, true);
        }
        const k = Math.min(1, (c.t - D.START) / D.LEN);
        if (c.dfx.fail) {
          c.e.mesh.position.y = c.y0 - k * 1.2;                 // old sink if the shader could not be built
        } else {
          c.dfx.u.dis.value = k;
          c.emb = (c.emb || 0) + dt * D.EMBERS * scale / D.LEN * 1.6;
          while (c.emb >= 1) {
            c.emb -= 1;
            const r = 0.55 * scale, a = Math.random() * 6.283;
            spark(this, c.e.x + Math.cos(a) * r * Math.random(), c.dfx.u.base.value + c.dfx.h * (0.05 + k * 0.6),
              c.e.z + Math.sin(a) * r * Math.random(), c.dfx.u.edge.value.getHex(), 0.28 + Math.random() * 0.18, 0.7 + Math.random() * 0.5, 1.6 + Math.random() * 1.6, 0.6, false);
          }
        }
      }
      if (c.t > D.END) finish(this, c);
    }
    this.corpses = this.corpses.filter(c => !c.done);
  };
  GameConfig.DEATH_FX = D;
})();
