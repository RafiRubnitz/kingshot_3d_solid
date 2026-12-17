class MinimapRenderer {
  constructor(canvas, worldMap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.worldMap = worldMap;
  }
  toMap(x, z) {
    const w = this.canvas.width, h = this.canvas.height;
    return {
      mx: ((x + WorldLayout.halfW) / (WorldLayout.halfW * 2)) * w,
      my: ((z + WorldLayout.halfD) / (WorldLayout.halfD * 2)) * h
    };
  }
  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const u = (clientX - rect.left) / rect.width;
    const v = (clientY - rect.top) / rect.height;
    return {
      x: (u * 2 - 1) * WorldLayout.halfW,
      z: (v * 2 - 1) * WorldLayout.halfD
    };
  }
  render(king, enemies, pads) {
    const ctx = this.ctx, w = this.canvas.width, h = this.canvas.height;
    const theme = WorldLayout.theme;
    ctx.fillStyle = (theme && !theme.isClassic && theme.valleyColor) || '#14532d';
    ctx.fillRect(0, 0, w, h);

    // Plateau
    const p = WorldLayout.plateau;
    const p1 = this.toMap(p.minX, p.minZ);
    const p2 = this.toMap(p.maxX, p.maxZ);
    ctx.fillStyle = (theme && !theme.isClassic && theme.plateauColor) || '#22c55e';
    ctx.fillRect(p1.mx, p1.my, p2.mx - p1.mx, p2.my - p1.my);

    // Road
    ctx.strokeStyle = (theme && !theme.isClassic && theme.roadColor) || '#e7d9b6';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    this.worldMap.roadSamples.forEach((pt, idx) => {
      const m = this.toMap(pt.x, pt.z);
      if (idx === 0) ctx.moveTo(m.mx, m.my); else ctx.lineTo(m.mx, m.my);
    });
    ctx.stroke();

    // Pads
    for (const pad of pads) {
      const m = this.toMap(pad.x, pad.z);
      ctx.fillStyle = pad.level > 0 ? '#3b82f6' : '#fef08a';
      ctx.fillRect(m.mx - 4, m.my - 4, 8, 8);
    }

    // Enemies
    for (const e of enemies) {
      const m = this.toMap(e.x, e.z);
      ctx.fillStyle = e.type === 'boss' ? '#fde047' : e.type === 'sapper' ? '#fb923c' : '#ef4444';
      ctx.beginPath();
      ctx.arc(m.mx, m.my, e.type === 'boss' ? 5.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Castle
    const c = this.toMap(WorldLayout.castle.x, WorldLayout.castle.z);
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(c.mx - 7, c.my - 7, 14, 14);

    // King marker
    const k = this.toMap(king.x, king.z);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(k.mx, k.my, 6.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2563eb';
    ctx.beginPath(); ctx.arc(k.mx, k.my, 4.2, 0, Math.PI * 2); ctx.fill();
  }
}
