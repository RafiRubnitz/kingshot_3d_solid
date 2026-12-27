// 28. PRICE SIGN — empty pads show their price on a small wooden sign at the front edge
// (Milestone 1b) instead of a big number painted on the floor. The floor keeps a clean hex plate:
// slate, gold rim when affordable, and a gold progress ring while the king pays.
// Visual only. Wraps TextureLibrary.drawPadTexture and GameEngine.rebuildPadMesh after load.
// ?sign=0 brings back the old painted number.
(function () {
  if (typeof GameEngine === 'undefined' || typeof THREE === 'undefined' || typeof TextureLibrary === 'undefined') return;
  if (/[?&]sign=0\b/.test(location.search)) return;
  const P = GameEngine.prototype;
  let woodMat = null, postGeo = null, boardGeo = null, capGeo = null, frameGeo = null, faceGeo = null;
  const MERGE = !/[?&]signmerge=0\b/.test(location.search);   // perf: posts + board as one mesh (same material, same shadow flags)
  // Bake the two posts and the board (all woodMat, all castShadow) into one geometry: 3 draw calls → 1 per sign, main + shadow pass.
  function mergeFrame() {
    const parts = [[postGeo, -0.8, 0.75], [postGeo, 0.8, 0.75], [boardGeo, 0, 1.25]].map(([g, x, y]) => { const c = g.toNonIndexed(); c.translate(x, y, 0); return c; });
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const n = parts[0].attributes[name].itemSize, arr = new Float32Array(parts.reduce((a, c) => a + c.attributes[name].array.length, 0));
      let o = 0; for (const c of parts) { arr.set(c.attributes[name].array, o); o += c.attributes[name].array.length; }
      out.setAttribute(name, new THREE.BufferAttribute(arr, n));
    }
    parts.forEach(c => c.dispose());
    out.computeBoundingSphere();
    return out;
  }
  function shared() {
    if (woodMat) return;
    woodMat = new THREE.MeshStandardMaterial({ color: '#7a4a26', roughness: 0.9, flatShading: true });
    postGeo = new THREE.BoxGeometry(0.16, 1.5, 0.16);
    boardGeo = new THREE.BoxGeometry(2.25, 1.05, 0.12);
    capGeo = new THREE.BoxGeometry(2.4, 0.12, 0.2);
    frameGeo = mergeFrame();
  }
  function addFrame(g) {
    if (MERGE) {
      const fr = new THREE.Mesh(frameGeo, woodMat);
      fr.castShadow = true; fr.name = 'signFrame';
      g.add(fr);
      return;
    }
    for (const sx of [-0.8, 0.8]) {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(sx, 0.75, 0); post.castShadow = true; post.userData.signPart = true;
      g.add(post);
    }
    const board = new THREE.Mesh(boardGeo, woodMat);
    board.position.y = 1.25; board.castShadow = true; board.userData.signPart = true;
    g.add(board);
  }

  function makeSign(pad) {
    shared();
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 128;
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    const g = new THREE.Group();
    addFrame(g);
    const cap = new THREE.Mesh(capGeo, woodMat);
    cap.position.y = 1.83;
    g.add(cap);
    if (PAD_GEO_SHARE && !faceGeo) faceGeo = new THREE.PlaneGeometry(2.1, 1.05);   // perf: one face shape for every sign (`?padgeo=0` = old)
    const face = new THREE.Mesh(PAD_GEO_SHARE ? faceGeo : new THREE.PlaneGeometry(2.1, 1.05),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    face.position.set(0, 1.25, 0.065);
    g.add(face);
    g.traverse(o => { if (o.isMesh) o.raycast = () => {}; });
    g.position.set(0, 0.2, 1.85);
    g.scale.setScalar(1.25);
    g.rotation.x = -0.32;            // lean back toward the high game camera so the number reads
    pad.group.add(g);
    pad.sign = { group: g, canvas, ctx: canvas.getContext('2d'), tex, face };
    return pad.sign;
  }

  function drawSign(pad, remain, affordable) {
    const s = pad.sign || makeSign(pad);
    const c = s.ctx;
    c.clearRect(0, 0, 256, 128);
    // planks
    c.fillStyle = affordable ? '#b07a3e' : '#8e5f33'; c.fillRect(0, 0, 256, 128);
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, 62, 256, 4);
    c.strokeStyle = 'rgba(60,30,10,0.35)'; c.lineWidth = 2;
    for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, 14 + i * 20 + (i % 2) * 3); c.lineTo(256, 18 + i * 20); c.stroke(); }
    c.lineWidth = 8; c.strokeStyle = affordable ? '#facc15' : '#4a2a12'; c.strokeRect(4, 4, 248, 120);
    // coin + number (number on the left for Hebrew right-to-left read: coin first on the right)
    const cx = 196, cy = 64;
    const grd = c.createRadialGradient(cx - 8, cy - 9, 3, cx, cy, 30);
    grd.addColorStop(0, '#fef08a'); grd.addColorStop(0.6, '#f59e0b'); grd.addColorStop(1, '#b45309');
    c.beginPath(); c.arc(cx, cy, 29, 0, Math.PI * 2); c.fillStyle = grd; c.fill();
    c.lineWidth = 4; c.strokeStyle = '#fff7c2'; c.stroke();
    c.font = '900 76px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillText(String(remain), 98, 70);
    c.fillStyle = affordable ? '#fef9c3' : '#ffffff'; c.fillText(String(remain), 98, 66);
    s.tex.needsUpdate = true;
  }

  const origDraw = TextureLibrary.drawPadTexture;
  TextureLibrary.drawPadTexture = function (pad, remain, affordable, progRatio) {
    if (!pad || !pad.group || !pad.padTex || pad.type === 'castle_upgrade') return origDraw.apply(this, arguments);
    const { ctx, tex } = pad.padTex;
    ctx.clearRect(0, 0, 256, 256);
    const hex = r => { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; ctx.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } ctx.closePath(); };
    hex(118); ctx.fillStyle = affordable ? 'rgba(30, 41, 59, 0.8)' : 'rgba(30, 41, 59, 0.55)'; ctx.fill();
    ctx.lineWidth = 9; ctx.strokeStyle = affordable ? '#facc15' : 'rgba(226, 232, 240, 0.6)'; ctx.stroke();
    hex(100); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)'; ctx.stroke();
    // tower name, small, near the sign edge
    ctx.font = '800 24px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(226,232,240,0.85)'; ctx.fillText(pad.label, 128, 52);
    if (progRatio > 0) {
      ctx.beginPath(); ctx.arc(128, 128, 84, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progRatio);
      ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.strokeStyle = '#fde047'; ctx.stroke(); ctx.lineCap = 'butt';
    }
    tex.needsUpdate = true;
    drawSign(pad, remain, affordable);
  };

  // Check hook (tools/merge_check.mjs): swap old 3-part frames of existing signs for the merged one.
  P.__signMerge = function () {
    shared();
    for (const pad of this.pads || []) {
      const g = pad.sign && pad.sign.group; if (!g) continue;
      const old = g.children.filter(o => o.userData.signPart); if (!old.length) continue;
      old.forEach(o => g.remove(o));
      const fr = new THREE.Mesh(frameGeo, woodMat); fr.castShadow = true; fr.name = 'signFrame'; fr.raycast = () => {};
      g.add(fr);
    }
  };

  const origRebuild = P.rebuildPadMesh;
  P.rebuildPadMesh = function (pad) {
    origRebuild.call(this, pad);
    if (pad.sign) pad.sign.group.visible = pad.level === 0;
  };
})();
