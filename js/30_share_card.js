// Share image (Milestone 4): the end screen's share button sends a 1080x1080 result card
// (key art + map + stars + castle % + time + streak + date) together with the text, so a share in
// WhatsApp shows a picture, not just a line. Falls back to the old text-only share / copy.
// Local canvas only, no network. `?sharecard=0` = old text-only share.
(function () {
  if (typeof DailyResult === 'undefined') return;
  if (/[?&]sharecard=0\b/.test(location.search)) return;
  const W = 1080, H = 1080;
  const art = new Image();
  art.src = 'assets/art/keyart.jpg';
  const origShow = DailyResult.show.bind(DailyResult);
  DailyResult.show = function (engine, win) {
    origShow(engine, win);
    try {
      const pct = Math.max(0, Math.round(100 * engine.castleHp / Math.max(1, engine.castleMaxHp)));
      let mapName = '';
      try { const m = MapRegistry.all().find(x => x.id === engine.selectedMapId); mapName = (m && (m.name || m.title)) || ''; } catch (_) {}
      const s = DailyResult.load();
      this.cardData = { win, stars: DailyResult.starsFor(win, engine.castleHp, engine.castleMaxHp), pct,
        wave: engine.waveIndex + 1, mapName, streak: s.streak || 0 };
    } catch (_) { this.cardData = null; }
    this.cardBlob = null;
    this.makeCard().then(b => { this.cardBlob = b; }).catch(() => {});
  };

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function star(ctx, cx, cy, R, fill) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? R * 0.45 : R, a = -Math.PI / 2 + i * Math.PI / 5;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = fill ? '#f5b301' : 'rgba(80,55,30,0.25)'; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = fill ? '#7a4a00' : 'rgba(80,55,30,0.45)'; ctx.stroke();
  }

  DailyResult.drawCard = function (canvas) {
    const d = this.cardData; if (!d) return false;
    const ctx = canvas.getContext('2d');
    canvas.width = W; canvas.height = H;
    // Top: key art, cover-cropped, warm fade into the parchment.
    const artH = 540;
    ctx.fillStyle = '#2a1d14'; ctx.fillRect(0, 0, W, H);
    if (art.complete && art.naturalWidth) {
      const sc = Math.max(W / art.naturalWidth, artH / art.naturalHeight);
      const sw = W / sc, sh = artH / sc;
      ctx.drawImage(art, (art.naturalWidth - sw) / 2, (art.naturalHeight - sh) / 2, sw, sh, 0, 0, W, artH);
    }
    let g = ctx.createLinearGradient(0, artH - 200, 0, artH + 20);
    g.addColorStop(0, 'rgba(244,226,190,0)'); g.addColorStop(1, '#f4e2be');
    ctx.fillStyle = g; ctx.fillRect(0, artH - 200, W, 220);
    ctx.fillStyle = '#f4e2be'; ctx.fillRect(0, artH + 20, W, H - artH - 20);
    // Title plate over the art.
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(42,29,20,0.72)'; rr(ctx, W / 2 - 300, 40, 600, 120, 30); ctx.fill();
    ctx.font = '900 76px system-ui, Arial'; ctx.fillStyle = '#ffd56b';
    ctx.fillText('KINGSHOT', W / 2, 102);
    const dt = new Date();
    ctx.font = '800 44px system-ui, Arial'; ctx.fillStyle = '#5a3e22';
    ctx.fillText(`${d.mapName || 'המפה של היום'} · ${dt.getDate()}.${dt.getMonth() + 1}`, W / 2, artH + 10);
    // Result.
    if (d.win) {
      for (let i = 0; i < 3; i++) star(ctx, W / 2 + (1 - i) * 170, artH + 150, i === 1 ? 82 : 70, i < d.stars);
    } else {
      ctx.font = '900 92px system-ui, Arial'; ctx.fillStyle = '#b23a1e';
      ctx.fillText(`💥 נפלתי בגל ${d.wave}/9`, W / 2, artH + 150);
    }
    // Stat chips: castle %, time (if the run time is in the share text), streak.
    const chips = [];
    if (d.win) chips.push(`🏰 ${d.pct}%`);
    const tm = /⏱\s*([0-9]+:[0-9]{2})/.exec(this.lastText || '');
    if (tm) chips.push(`⏱ ${tm[1]}`);
    if (d.streak > 1) chips.push(`🔥 ${d.streak} ימים`);
    ctx.font = '900 54px system-ui, Arial';
    const cw = 300, gap = 30, total = chips.length * cw + (chips.length - 1) * gap;
    chips.forEach((c, i) => {
      const x = W / 2 + total / 2 - cw - i * (cw + gap), y = artH + 270;
      ctx.fillStyle = '#fff6e0'; rr(ctx, x, y, cw, 100, 24); ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = '#c9a46a'; ctx.stroke();
      ctx.fillStyle = '#3d2a17'; ctx.fillText(c, x + cw / 2, y + 52);
    });
    // Footer call to play.
    g = ctx.createLinearGradient(0, H - 120, 0, H);
    g.addColorStop(0, '#7a4a00'); g.addColorStop(1, '#4a2c00');
    ctx.fillStyle = g; ctx.fillRect(0, H - 120, W, 120);
    ctx.font = '800 46px system-ui, Arial'; ctx.fillStyle = '#ffe9b0';
    ctx.fillText('מפה חדשה כל יום · אתם עוברים את זה?', W / 2, H - 60);
    return true;
  };

  DailyResult.makeCard = function () {
    const go = () => new Promise((res, rej) => {
      const c = document.createElement('canvas');
      if (!this.drawCard(c)) return rej(new Error('no data'));
      c.toBlob(b => (b ? res(b) : rej(new Error('blob'))), 'image/png');
    });
    if (art.complete) return go();
    return new Promise(r => { art.onload = art.onerror = r; setTimeout(r, 1500); }).then(go);
  };

  const origShare = DailyResult.share.bind(DailyResult);
  DailyResult.share = function () {
    const text = this.lastText || '';
    const url = location.origin + location.pathname;
    const blob = this.cardBlob;
    if (blob && navigator.share && navigator.canShare) {
      const file = new File([blob], 'kingshot.png', { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], text: `${text}\n${url}` }).catch(() => {});
        return;
      }
    }
    if (blob && !navigator.share) { // desktop: save the picture, and copy the text as before
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'kingshot.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    origShare();
  };
})();
