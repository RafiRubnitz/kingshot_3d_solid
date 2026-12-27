class InputController {
  constructor(joyCanvas, wrap) {
    this.joyCanvas = joyCanvas;
    this.ctx = joyCanvas.getContext('2d');
    this.wrap = wrap;
    this.keys = {};
    this.ptr = { active: false, sx: 0, sy: 0, cx: 0, cy: 0, id: null };
    this.moveTarget = null; // optional tap-on-minimap walk target
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', e => {
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; // typing in a form
      this.keys[e.code] = true;
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });

    this.wrap.addEventListener('pointerdown', e => {
      if (e.target.closest('button, .overlay, #minimap-wrap, #wave-preview')) return;
      this.ptr = { active: true, sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, id: e.pointerId };
      this.moveTarget = null;
    });
    window.addEventListener('pointermove', e => {
      if (this.ptr.active && e.pointerId === this.ptr.id) {
        this.ptr.cx = e.clientX;
        this.ptr.cy = e.clientY;
      }
    });
    const end = e => {
      if (this.ptr.active && e.pointerId === this.ptr.id) this.ptr.active = false;
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  getMoveVector(king) {
    let dx = 0, dz = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) dz -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) dz += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) dx -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) dx += 1;

    if (dx !== 0 || dz !== 0) {
      this.moveTarget = null;
      const len = Math.hypot(dx, dz);
      return { x: dx / len, z: dz / len };
    }
    if (this.ptr.active) {
      const jx = this.ptr.cx - this.ptr.sx;
      const jy = this.ptr.cy - this.ptr.sy;
      const dist = Math.hypot(jx, jy);
      if (dist > 8) {
        const mag = Math.min(1, dist / 55);
        return { x: (jx / dist) * mag, z: (jy / dist) * mag };
      }
    }
    if (this.moveTarget) {
      const tx = this.moveTarget.x - king.x;
      const tz = this.moveTarget.z - king.z;
      const dist = Math.hypot(tx, tz);
      if (dist > 1.2) return { x: tx / dist, z: tz / dist };
      this.moveTarget = null;
    }
    return { x: 0, z: 0 };
  }

  // While no finger is down and the canvas is already empty there is nothing to draw: skip the
  // clientWidth read (it forced a layout every frame after the label style writes) and the
  // full-screen clearRect (it re-uploaded an empty layer every frame). ?joycache=0 = old.
  drawJoystick() {
    if (InputController.JOY_CACHE && !this.ptr.active && this._joyClear) return;
    const w = this.wrap.clientWidth, h = this.wrap.clientHeight;
    if (this.joyCanvas.width !== w || this.joyCanvas.height !== h) {
      this.joyCanvas.width = w; this.joyCanvas.height = h;
    }
    this.ctx.clearRect(0, 0, w, h);
    this._joyClear = !this.ptr.active;
    if (!this.ptr.active) return;
    const jx = this.ptr.cx - this.ptr.sx, jy = this.ptr.cy - this.ptr.sy;
    const d = Math.hypot(jx, jy);
    const clamp = Math.min(d, 52);
    const ox = d > 0 ? (jx / d) * clamp : 0;
    const oy = d > 0 ? (jy / d) * clamp : 0;

    this.ctx.save();
    this.ctx.beginPath(); this.ctx.arc(this.ptr.sx, this.ptr.sy, 48, 0, Math.PI * 2);
    this.ctx.fillStyle = 'rgba(255,255,255,0.12)';
    this.ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    this.ctx.lineWidth = 3; this.ctx.fill(); this.ctx.stroke();

    this.ctx.beginPath(); this.ctx.arc(this.ptr.sx + ox, this.ptr.sy + oy, 22, 0, Math.PI * 2);
    this.ctx.fillStyle = 'rgba(250,204,21,0.85)'; this.ctx.fill();
    this.ctx.restore();
  }
}
InputController.JOY_CACHE = !/[?&]joycache=0/.test(location.search);
