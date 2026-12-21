// Milestone 7 — automatic quality ladder for weak phones.
// 09_scene.js drops bloom, then the post pass, but it measures with the capped game dt, so a
// really slow phone (where dt hits the cap) looks fast to it and never steps down. This measures
// wall-clock fps and walks the whole ladder: bloom off (<45 fps), post pass off (<38), then while
// still under 40: lower pixel ratio, pixel ratio 1 + smaller shadow map, then no shadows.
// The step a device reached is remembered, so the next visit starts smooth instead of
// stuttering for 8 s. Only in auto quality (no ?q=low|high). Never touches game numbers.
//   ?q=auto      forget the remembered step and measure again
//   ?perf=N      force step N (0–5) for testing, not saved
//   ?fps=1       small fps meter in the corner
(function () {
  if (typeof SceneManager === 'undefined') return;
  const params = new URLSearchParams(location.search);
  const KEY = 'ks_perf_step';
  if (params.get('q') === 'auto') { localStorage.removeItem(KEY); localStorage.removeItem('ks_quality'); }
  const forced = params.has('perf') ? Math.max(0, Math.min(5, parseInt(params.get('perf'), 10) || 0)) : null;
  const showFps = params.get('fps') === '1';
  const MAX = 5;

  function applyStep(sm, step) {
    const dpr = window.devicePixelRatio || 1;
    if (step >= 1 && sm.bloom) sm.bloom.enabled = false;
    if (step >= 2) sm.composer = null;
    let pr = Math.min(dpr, 2);
    if (step >= 3) pr = Math.min(dpr, 1.5);
    if (step >= 4) pr = 1;
    if (Math.abs(sm.renderer.getPixelRatio() - pr) > 0.01) { sm.renderer.setPixelRatio(pr); sm.resize(); }
    const sun = sm.sun;
    if (sun) {
      if (step >= 4 && sun.shadow.mapSize.x > 1024) {
        sun.shadow.mapSize.set(1024, 1024);
        if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      }
      if (step >= 5) sun.castShadow = false;
    }
    sm.perfStep = step;
  }

  const baseRender = SceneManager.prototype.render;
  SceneManager.prototype.render = function (dt) {
    if (this.perfStep === undefined) {
      this.perfStep = 0;
      this.perfT = 0; this.perfN = 0; this.perfChecks = 0;
      const saved = this.quality === 'auto' ? parseInt(localStorage.getItem(KEY) || '0', 10) || 0 : 0;
      const start = forced !== null ? forced : saved;
      if (start > 0) applyStep(this, Math.min(MAX, start));
      if (showFps) {
        const el = document.createElement('div');
        el.id = 'fps-meter';
        el.style.cssText = 'position:fixed;left:6px;top:6px;z-index:60;font:600 11px monospace;color:#fff;' +
          'background:rgba(0,0,0,.55);padding:2px 6px;border-radius:6px;pointer-events:none;direction:ltr';
        document.body.appendChild(el);
        this.fpsEl = el;
      }
    }
    baseRender.call(this, dt);
    // 09_scene's own check handles steps 0→1→2; mirror where it ended up.
    if (this.perfStep < 1 && this.bloom && !this.bloom.enabled) this.perfStep = 1;
    if (this.perfStep < 2 && !this.composer) this.perfStep = 2;

    // Wall-clock time, not game dt: dt is capped, which would hide a slow device.
    const now = performance.now();
    if (!this.perfT) this.perfT = now;
    this.perfN++;
    if (now - this.perfT < 4000) return;
    // A paused tab or a long hitch (rAF stopped) isn't a slow device: skip that window.
    if (document.hidden || now - this.perfT > 6000) { this.perfT = now; this.perfN = 0; return; }
    const fps = this.perfN * 1000 / (now - this.perfT);
    this.perfT = now; this.perfN = 0;
    if (this.fpsEl) this.fpsEl.textContent = Math.round(fps) + ' fps · שלב ' + this.perfStep;
    if (forced !== null || this.quality !== 'auto' || navigator.webdriver) return;
    if (++this.perfChecks < 3) return;                    // skip loading and the first wave spawn
    const limit = this.perfStep === 0 ? 45 : this.perfStep === 1 ? 38 : 40;
    this.perfLow = fps < limit ? (this.perfLow || 0) + 1 : 0;   // two slow windows in a row
    if (this.perfStep < MAX && this.perfLow >= 2) {
      this.perfLow = 0;
      applyStep(this, this.perfStep + 1);
      this.perfChecks = 1;                                // give the new step one window before judging
    }
    const prev = parseInt(localStorage.getItem(KEY) || '0', 10) || 0;
    if (this.perfStep > prev) localStorage.setItem(KEY, String(this.perfStep));
  };
})();
