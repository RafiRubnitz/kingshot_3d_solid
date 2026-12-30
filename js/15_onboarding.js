// First-play onboarding (ROADMAP Milestone 6): three short prompts instead of reading the help bar.
// 1) a gold arrow over the nearest empty tower pad: walk the king there, he pays and builds by himself;
// 2) once enemies are out: the meteor button pulses until the player fires it;
// 3) "guard the castle" + freeze hint, then done for good (localStorage).
// Self-contained: hooks GameEngine.prototype.update, touches no game numbers. ?onboard=1 forces it (tests).
(function () {
  if (typeof GameEngine === 'undefined') return;
  const KEY = 'ks_onboarding_v1';
  const forced = /[?&]onboard=1/.test(location.search);
  let done = false;
  try { done = !forced && localStorage.getItem(KEY) === 'done'; } catch (e) {}
  if (done) return;

  const st = document.createElement('style');
  st.textContent =
    '#onb-bubble{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);z-index:40;max-width:min(86vw,420px);' +
    'background:rgba(24,16,6,.88);border:2px solid #f5c542;border-radius:16px;padding:10px 16px;color:#fff7e0;' +
    'font:700 17px/1.35 system-ui,sans-serif;text-align:center;direction:rtl;pointer-events:none;' +
    'box-shadow:0 6px 24px rgba(0,0,0,.45);transition:opacity .35s}' +
    '#onb-bubble.off{opacity:0}#onb-bubble small{display:block;font-weight:500;font-size:13px;opacity:.8;margin-top:3px}' +
    '@keyframes onbPulse{0%,100%{box-shadow:0 0 0 0 rgba(245,197,66,.9)}50%{box-shadow:0 0 0 12px rgba(245,197,66,0)}}' +
    '@media (max-width:640px){#onb-bubble{left:8px;right:8px;bottom:112px;transform:none;margin:0 auto;width:fit-content;padding:7px 14px;font-size:15px}#onb-bubble small{font-size:12px;margin-top:1px}}' +
    '#onb-edge{position:absolute;left:0;top:0;z-index:39;width:0;height:0;border:15px solid transparent;border-left:22px solid #f5c542;filter:drop-shadow(0 2px 3px rgba(0,0,0,.6));pointer-events:none;display:none}' +
    '.ability-btn.onb-glow{animation:onbPulse 1s infinite;outline:3px solid #f5c542}';
  document.head.appendChild(st);
  const bubble = document.createElement('div');
  bubble.id = 'onb-bubble'; bubble.className = 'off';
  (document.getElementById('game-wrap') || document.body).appendChild(bubble);

  // the pad to walk to can be outside a narrow screen: then a gold arrow at the screen edge points there
  const edge = document.createElement('div'); edge.id = 'onb-edge'; bubble.parentNode.appendChild(edge);
  function pointAt(eng, p) {
    const W = eng.wrap.clientWidth, H = eng.wrap.clientHeight, s = p && eng.projectToScreen(p.x, p.y + 1, p.z);
    if (!s || (s.inFront && s.x > 34 && s.x < W - 34 && s.y > 190 && s.y < H - 190)) { edge.style.display = 'none'; return; }
    const k = s.inFront ? 1 : -1, a = Math.atan2((s.y - H / 2) * k, (s.x - W / 2) * k), c = Math.cos(a), d = Math.sin(a);
    const f = Math.min((W / 2 - 22) / Math.max(0.001, Math.abs(c)), (H / 2 - 205) / Math.max(0.001, Math.abs(d))) + Math.sin(t * 6) * 4;
    edge.style.display = 'block'; edge.style.transform = `translate(${Math.round(W / 2 + c * f - 15)}px,${Math.round(H / 2 + d * f - 15)}px) rotate(${Math.round(a * 180 / Math.PI)}deg)`;
  }
  let step = 0, t = 0, arrow = null, startPaid = null, lastHtml = '';
  const say = (html) => { if (html !== lastHtml) { bubble.innerHTML = html; lastHtml = html; } bubble.classList.remove('off'); };
  const hide = () => bubble.classList.add('off');
  const glow = (on) => { const b = document.querySelector('.ability-btn[data-ability="meteor"]'); if (b) b.classList.toggle('onb-glow', on); };
  const helpBar = (show) => { const h = document.getElementById('hint-pill'); if (h) h.style.visibility = show ? '' : 'hidden'; };
  const paidSum = (e) => e.pads.reduce((s, p) => s + p.paid + p.level * 1000, 0);

  function makeArrow(scene) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: '#f5c542' });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.0, 4), mat);
    cone.rotation.x = Math.PI; cone.position.y = 1.0; g.add(cone);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.6), mat);
    shaft.position.y = 2.9; g.add(shaft);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.3, 32),
      new THREE.MeshBasicMaterial({ color: '#f5c542', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; g.add(ring); g.userData.ring = ring;
    scene.add(g);
    return g;
  }
  function dropArrow() { edge.style.display = 'none'; if (arrow) { arrow.parent && arrow.parent.remove(arrow); arrow = null; } }

  function finish() {
    step = 4; hide(); glow(false); dropArrow(); helpBar(true);
    try { if (!forced) localStorage.setItem(KEY, 'done'); } catch (e) {}
  }

  const orig = GameEngine.prototype.update;
  GameEngine.prototype.update = function (dt) {
    orig.call(this, dt);
    if (step === 4) return;
    if (this.state !== 'playing' || !this.pads || !this.pads.length) { hide(); edge.style.display = 'none'; if (arrow) arrow.visible = false; return; }
    t += dt;
    if (startPaid === null || paidSum(this) < startPaid) startPaid = paidSum(this);   // new game resets pads
    helpBar(false);

    if (step === 0) {                                   // 1. build a tower
      if (paidSum(this) > startPaid) { step = 1; dropArrow(); return; }
      let best = null, bd = 1e9;
      for (const p of this.pads) {
        if (!TOWER_STATS[p.type] || p.level > 0 || p.level >= p.maxLevel) continue;
        const d = Math.hypot(this.king.x - p.x, this.king.z - p.z);
        if (d < bd) { bd = d; best = p; }
      }
      if (!best) { step = 1; return; }
      if (!arrow) arrow = makeArrow(this.sceneMgr.scene);
      arrow.visible = true;
      const bob = Math.sin(t * 4) * 0.5;
      arrow.position.set(best.x, best.y + 3.0 + bob, best.z);
      arrow.rotation.y = t * 1.5;
      const r = arrow.userData.ring; r.position.y = -2.65 - bob; r.scale.setScalar(1 + (t % 1) * 0.25);
      r.material.opacity = 0.8 * (1 - (t % 1));
      pointAt(this, best);
      say('👑 הובל את המלך אל המשבצת עם החץ<small>עמוד עליה והמלך משלם לבד ובונה מגדל</small>');
    } else if (step === 1) {                            // 2. fire the meteor at enemies
      const ab = this.abilities;
      if (ab && ab.cd && ab.cd.meteor > 0) { glow(false); step = 2; t = 0; return; }
      if (!this.enemies.some(en => en && !en.dead)) { say('👍 מעולה! המגדל יורה לבד<small>אפשר לבנות עוד ולשדרג באותה דרך</small>'); return; }
      glow(true);
      say('☄️ לחץ על המטאור (1) וכוון אל האויבים<small>הוא נטען מחדש, אז תשתמש בו כל פעם שהוא מוכן</small>');
    } else if (step === 2) {                            // 3. the goal + freeze
      say('🏰 שמור על הטירה עד הגל האחרון<small>❄️ ההקפאה (2) עוצרת את כולם לרגע, בעיקר את הבוס</small>');
      if (t > 7) finish();
    }
  };
})();
