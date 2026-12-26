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
  const LISTCNT = !/[?&]corpsecnt=0\b/.test(location.search); // perf: drop done corpses only when some are done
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
  // Real physics for the embers and the soul wisp (Dec 23 hourly; ?deathphys=0 = old drift).
  // Ember: a light glowing flake riding the hot plume over the burning body. The plume's updraft
  // fades as w0*e^(-t/TB) as the hot gas mixes; the flake is held by drag at its own terminal
  // fall speed VT (relaxation time VT/g is ~0.01 s, so it follows the air at once). Its rise
  // speed is w0*e^(-t/TB) - VT, integrated exactly: it climbs, tops out at t = TB*ln(w0/VT) and
  // sinks. Sideways it spreads with the plume cone (entrainment, radius grows ~0.12 per unit of
  // rise, Morton-Taylor-Turner), so it moves outward from the body's axis at c*w(t).
  // Wisp: a big buoyant puff that starts at rest and accelerates to its terminal rise speed
  // (buoyancy = drag) as Wt*(1 - e^(-t/TA)); it sways from vortex shedding at the Strouhal
  // frequency f = St*w/D (St 0.21, D = its size), so a bigger wisp (the boss) sways slower.
  const PHYS = !/[?&]deathphys=0\b/.test(location.search);
  const EPOOL = !/[?&]emberpool=0\b/.test(location.search);
  const DP = { VT: 1.0, TB: 1.1, CONE: 0.12, TA: 0.35, ST: 0.21, SWAY: 0.3 };
  function spark(eng, x, y, z, hex, size, life, vy, spread, wisp, cx, cz) {
    eng.dfxSparks = eng.dfxSparks || [];
    if (eng.dfxSparks.length >= D.MAX_SPARKS) return;
    // perf (Dec 26 hourly): reuse a finished ember sprite and its material, reset to what a new
    // one has (colour, opacity 1), instead of a new Sprite + SpriteMaterial per ember. ?emberpool=0 = old.
    let s = EPOOL && eng.dfxPool && eng.dfxPool.pop();
    if (s) { s.material.color.setHex(hex); s.material.opacity = 1; s.rotation.set(0, 0, 0); }
    else {
      const m = new THREE.SpriteMaterial({ map: glowTex(), color: hex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      s = new THREE.Sprite(m);
    }
    s.position.set(x, y, z); s.scale.setScalar(size);
    eng.entityLayer.add(s);
    const p = { s, life, max: life, vy, vx: (Math.random() - 0.5) * spread, vz: (Math.random() - 0.5) * spread, size, wisp, ph: Math.random() * 6, age: 0 };
    if (PHYS) {
      if (wisp) { p.wt = vy; p.side = Math.random() < 0.5 ? 1 : -1; }
      else {
        p.w0 = vy * 1.3 + DP.VT;                       // same early climb as before, then the plume fades
        let dx = x - (cx === undefined ? x : cx), dz = z - (cz === undefined ? z : cz);
        let L = Math.hypot(dx, dz);
        if (L < 1e-3) { const a = Math.random() * 6.283; dx = Math.cos(a); dz = Math.sin(a); L = 1; }
        const c = DP.CONE * (1 + Math.random());          // cone + a little turbulent scatter
        p.rx = dx / L * c; p.rz = dz / L * c;
      }
    }
    eng.dfxSparks.push(p);
  }
  function stepPhys(p, dt) {
    const t0 = p.age, t1 = p.age + dt; p.age = t1;
    if (p.wisp) {
      // w(t) = Wt(1 - e^(-t/TA)); exact rise over the step
      const E0 = Math.exp(-t0 / DP.TA), E1 = Math.exp(-t1 / DP.TA);
      const dy = p.wt * (dt - DP.TA * (E0 - E1));
      const w = p.wt * (1 - E1);
      const f = DP.ST * Math.max(w, 0.05) / Math.max(0.3, p.size);   // Strouhal shedding
      p.ph += 6.283 * f * dt;
      p.s.position.y += dy;
      p.s.position.x += p.side * DP.SWAY * w * Math.sin(p.ph) * dt;
      p.s.position.z += DP.SWAY * 0.5 * w * Math.cos(p.ph) * dt;
      return;
    }
    // plume part of the rise, exact: integral of w0 e^(-t/TB)
    const plume = p.w0 * DP.TB * (Math.exp(-t0 / DP.TB) - Math.exp(-t1 / DP.TB));
    p.s.position.y += plume - DP.VT * dt;
    p.s.position.x += p.rx * plume;
    p.s.position.z += p.rz * plume;
  }
  function updateSparks(eng, dt) {
    const a = eng.dfxSparks; if (!a || !a.length) return;
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i]; p.life -= dt; const t = 1 - Math.max(0, p.life) / p.max;
      if (PHYS) stepPhys(p, dt);
      else {
        p.ph += dt * 3;
        p.s.position.x += (p.vx + (p.wisp ? Math.sin(p.ph) * 0.5 : 0)) * dt;
        p.s.position.z += p.vz * dt;
        p.s.position.y += p.vy * dt * (p.wisp ? 1 : (1 - t * 0.5));
      }
      p.s.material.opacity = p.wisp ? Math.sin(Math.min(1, t * 1.3) * Math.PI) * 0.7 : (1 - t);
      p.s.scale.setScalar(p.size * (p.wisp ? 0.7 + t * 0.9 : 1 - t * 0.6));
      if (p.life <= 0) {
        eng.entityLayer.remove(p.s);
        if (EPOOL) { const pl = eng.dfxPool || (eng.dfxPool = []); if (pl.length < D.MAX_SPARKS) pl.push(p.s); else p.s.material.dispose(); }
        else p.s.material.dispose();
        a.splice(i, 1);
      }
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
              c.e.z + Math.sin(a) * r * Math.random(), c.dfx.u.edge.value.getHex(), 0.28 + Math.random() * 0.18, 0.7 + Math.random() * 0.5, 1.6 + Math.random() * 1.6, 0.6, false, c.e.x, c.e.z);
          }
        }
      }
      if (c.t > D.END) finish(this, c);
    }
    let anyDone = !LISTCNT;
    for (const c of this.corpses) if (c.done) { anyDone = true; break; }
    if (anyDone) this.corpses = this.corpses.filter(c => !c.done);
  };
  GameConfig.DEATH_FX = D; GameConfig.DEATH_PHYS = DP;
})();
