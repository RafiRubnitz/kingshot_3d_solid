// =========================================================================
// 50. Torch posts (graphics, visual only): under the new fire (47) the courtyard torches
//     were still plain dark-brown cylinders with a dark cup, which from the game camera read
//     as black stakes. Now each torch is a proper standing brazier: a cut-stone plinth,
//     a warm wooden post with grain and two iron bands, a flared iron brazier bowl with a
//     rim, four curled prongs and glowing coals inside, and the wood near the bowl warmed
//     by the fire. One merged vertex-coloured geometry per material (wood/stone in one,
//     iron in one, coals in one), drawn as three InstancedMeshes for all torches.
//     Same spots, same heights (the flame of 47 sits on the bowl as before). No gameplay,
//     no raycast, no Math.random (fixed per-torch tilt from the torch index). ?torchpost=0 = old.
// =========================================================================
(function () {
  if (typeof WorldMap === 'undefined' || typeof THREE === 'undefined') return;
  if (new URLSearchParams(location.search).get('torchpost') === '0') return;

  const origUpd = WorldMap.prototype.updateCourtyard;
  WorldMap.prototype.updateCourtyard = function (time) {
    const tf = this.torchFlames;
    if (tf && tf.post && this._torchPostFor !== tf) {
      this._torchPostFor = tf;
      try { build.call(this, tf); } catch (e) { console.warn('torch post', e); }
    }
    return origUpd.call(this, time);
  };

  // merge geometries (each with a colour function of the local vertex) into one non-indexed geometry
  function merge(parts) {
    const pos = [], nor = [], col = [];
    const v = new THREE.Vector3(), c = new THREE.Color();
    parts.forEach(({ geo, m, color }) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      g.applyMatrix4(m);
      g.computeVertexNormals();
      const P = g.attributes.position, N = g.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i);
        pos.push(v.x, v.y, v.z); nor.push(N.getX(i), N.getY(i), N.getZ(i));
        color(v, c, N.getY(i)); col.push(c.r, c.g, c.b);
      }
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return out;
  }
  const M = (x, y, z, rx, ry, rz, s) => {
    const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0);
    if (s) o.scale.set(s[0], s[1], s[2]); o.updateMatrix(); return o.matrix.clone();
  };
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

  function makeGeos(kind) {
    const snow = kind === 'snow', dark = kind === 'dark';
    const stoneA = new THREE.Color(dark ? '#6b6470' : '#a8977c'), stoneB = new THREE.Color(dark ? '#4a4450' : '#86745b');
    const woodA = new THREE.Color('#8f5f37'), woodB = new THREE.Color('#5e3b22'), warm = new THREE.Color('#d8873e');
    const snowC = new THREE.Color('#eef3f8');

    // wood + stone (local units: 0 = ground, bowl base at ~1.86, matches the old post 0..1.9)
    const wood = merge([
      { geo: new THREE.CylinderGeometry(0.2, 0.25, 0.16, 8), m: M(0, 0.08, 0, 0, Math.PI / 8),
        color: (p, c, ny) => { c.copy(stoneB).lerp(stoneA, ny > 0.5 ? 1 : 0.35 + 0.3 * hash(p.x * 9, p.z * 9)); if (snow && ny > 0.5) c.lerp(snowC, 0.7); } },
      { geo: new THREE.CylinderGeometry(0.15, 0.19, 0.12, 8), m: M(0, 0.22, 0, 0, 0),
        color: (p, c, ny) => { c.copy(stoneB).lerp(stoneA, ny > 0.5 ? 0.9 : 0.5); if (snow && ny > 0.5) c.lerp(snowC, 0.6); } },
      { geo: new THREE.CylinderGeometry(0.072, 0.095, 1.62, 7, 6), m: M(0, 1.07, 0),
        color: (p, c) => {   // grain streaks around, darker toward the foot, warmed by the fire near the top
          const a = Math.atan2(p.z, p.x), streak = 0.5 + 0.5 * Math.sin(a * 7 + p.y * 2.3);
          c.copy(woodB).lerp(woodA, 0.35 + 0.5 * streak);
          c.multiplyScalar(0.72 + 0.28 * Math.min(1, p.y / 1.2));
          c.lerp(warm, Math.max(0, (p.y - 1.45) / 0.45) * 0.55);
        } },
    ]);
    // iron: two bands, bowl, rim, four prongs curling out
    const ironC = new THREE.Color(dark ? '#3e3a46' : '#45403c'), ironHi = new THREE.Color('#7b7068'), glowC = new THREE.Color('#e0782e');
    const iron = (lit) => (p, c, ny) => { c.copy(ironC).lerp(ironHi, Math.max(0, ny) * 0.45); if (lit) c.lerp(glowC, Math.max(0, (p.y - 1.9) / 0.25) * 0.45); };
    const ironParts = [
      { geo: new THREE.CylinderGeometry(0.1, 0.1, 0.06, 8), m: M(0, 0.62, 0), color: iron(false) },
      { geo: new THREE.CylinderGeometry(0.093, 0.093, 0.06, 8), m: M(0, 1.6, 0), color: iron(true) },
      { geo: new THREE.CylinderGeometry(0.29, 0.1, 0.27, 9, 1, true), m: M(0, 1.99, 0), color: iron(true) },
      { geo: new THREE.CylinderGeometry(0.1, 0.1, 0.02, 9), m: M(0, 1.86, 0), color: iron(false) },
      { geo: new THREE.TorusGeometry(0.29, 0.03, 4, 12), m: M(0, 2.125, 0, Math.PI / 2, 0, 0), color: iron(true) },
    ];
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 0.3, z = Math.sin(a) * 0.3;
      // a short prong leaning outward, topped with a curl
      ironParts.push({ geo: new THREE.BoxGeometry(0.035, 0.24, 0.035), m: M(x * 1.02, 2.22, z * 1.02, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35), color: iron(true) });
      ironParts.push({ geo: new THREE.SphereGeometry(0.035, 5, 4), m: M(x * 1.18, 2.33, z * 1.18), color: iron(true) });
    }
    const ironGeo = merge(ironParts);
    // glowing coals heaped in the bowl
    const coalParts = [];
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2, r = k ? 0.14 : 0;
      coalParts.push({ geo: new THREE.DodecahedronGeometry(0.075 + 0.02 * hash(k, 3), 0), m: M(Math.cos(a) * r, 2.09 + (k ? 0 : 0.03), Math.sin(a) * r, k, k * 2, 0),
        color: (p, c) => { c.set(k % 3 ? '#ff7a1c' : '#ffc04a'); } });
    }
    const coals = merge(coalParts);
    return { wood, ironGeo, coals };
  }

  function build(tf) {
    const yard = this.courtyard; if (!yard) return;
    const kind = WorldMap.themeKind ? WorldMap.themeKind(WorldLayout.theme) : 'green';
    const G = makeGeos(kind);
    const n = tf.ts.length, S = tf.TS, Y = tf.Y;
    const mk = (geo, mat, cast) => {
      const im = new THREE.InstancedMesh(geo, mat, n), d = new THREE.Object3D();
      tf.ts.forEach((t, i) => {
        d.position.set(t.x, Y, t.z);
        d.rotation.set((hash(i, 1) - 0.5) * 0.05, i * 1.3, (hash(i, 2) - 0.5) * 0.05);   // a hand-placed lean
        d.scale.set(S, S, S); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
      });
      im.castShadow = cast; im.receiveShadow = true; im.raycast = () => {};
      yard.add(im); return im;
    };
    mk(G.wood, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), true);
    mk(G.ironGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.55, side: THREE.DoubleSide }), true);
    const coals = mk(G.coals, new THREE.MeshBasicMaterial({ vertexColors: true }), false);
    coals.material.toneMapped = false;
    tf.post.visible = false; tf.bowl.visible = false;
  }
})();
