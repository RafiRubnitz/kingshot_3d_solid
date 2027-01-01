// perf (Dec 27): render() ran toMap() ~150 times per frame (121 road samples + pads + enemies), each making a new
// {mx, my} object; now it writes into one reused object with the same arithmetic. `?mmobj=0` = old.
const MINIMAP_REUSE = !/[?&]mmobj=0\b/.test(location.search);
class MinimapRenderer {
  constructor(canvas, worldMap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.worldMap = worldMap;
  }
  toMap(x, z) {
    const w = this.canvas.width, h = this.canvas.height;
    if (MINIMAP_REUSE && this._mapOut) {
      const o = this._mapOut;
      o.mx = ((x + WorldLayout.halfW) / (WorldLayout.halfW * 2)) * w;
      o.my = ((z + WorldLayout.halfD) / (WorldLayout.halfD * 2)) * h;
      return o;
    }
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
    if (MINIMAP_REUSE && !this._mapOut) this._mapOut = { mx: 0, my: 0 };
    const ctx = this.ctx, w = this.canvas.width, h = this.canvas.height;
    const theme = WorldLayout.theme;
    ctx.fillStyle = (theme && !theme.isClassic && theme.valleyColor) || '#14532d';
    ctx.fillRect(0, 0, w, h);

    // Plateau
    const p = WorldLayout.plateau;
    const p1 = this.toMap(p.minX, p.minZ);
    const p1x = p1.mx, p1y = p1.my;
    const p2 = this.toMap(p.maxX, p.maxZ);
    ctx.fillStyle = (theme && !theme.isClassic && theme.plateauColor) || '#22c55e';
    ctx.fillRect(p1x, p1y, p2.mx - p1x, p2.my - p1y);

    // Road
    ctx.strokeStyle = (theme && !theme.isClassic && theme.roadColor) || '#e7d9b6';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const rs = this.worldMap.roadSamples;
    for (let idx = 0; idx < rs.length; idx++) {
      const m = this.toMap(rs[idx].x, rs[idx].z);
      if (idx === 0 || rs[idx].brk) ctx.moveTo(m.mx, m.my); else ctx.lineTo(m.mx, m.my);
    }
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
      ctx.fillStyle = e.def.isBoss ? '#fde047' : e.type === 'sapper' ? '#fb923c' : '#ef4444';
      ctx.beginPath();
      ctx.arc(m.mx, m.my, e.def.isBoss ? 5.5 : 3.2, 0, Math.PI * 2);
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
