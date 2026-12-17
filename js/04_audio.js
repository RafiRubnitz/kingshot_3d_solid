// =========================================================================
// 4. AUDIO SYSTEM (Single Responsibility)
// =========================================================================
class AudioSystem {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }
  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
  playTone(freq, endFreq, dur, type = 'triangle', vol = 0.07, delay = 0) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
  shoot(heavy = false) {
    if (heavy) this.playTone(230, 85, 0.14, 'sawtooth', 0.07);
    else this.playTone(620 + Math.random() * 90, 260, 0.07, 'triangle', 0.04);
  }
  frost() { this.playTone(880, 1280, 0.12, 'sine', 0.045); }
  coin() {
    this.playTone(900, 1360, 0.08, 'sine', 0.055);
    this.playTone(1240, 1680, 0.1, 'sine', 0.04, 0.04);
  }
  payTick() { this.playTone(520, 690, 0.04, 'square', 0.02); }
  build() {
    this.playTone(330, 440, 0.1, 'triangle', 0.08);
    this.playTone(440, 660, 0.12, 'triangle', 0.08, 0.07);
    this.playTone(660, 880, 0.18, 'triangle', 0.09, 0.15);
  }
  boom() {
    this.playTone(145, 36, 0.28, 'sawtooth', 0.1);
    this.playTone(90, 28, 0.34, 'triangle', 0.09, 0.02);
  }
  hitEnemy() { this.playTone(190 + Math.random() * 55, 90, 0.045, 'square', 0.018); }
  castleHit() { this.playTone(105, 42, 0.24, 'sawtooth', 0.13); }
  waveHorn() {
    this.playTone(196, 196, 0.26, 'sawtooth', 0.065);
    this.playTone(261, 261, 0.38, 'sawtooth', 0.075, 0.18);
  }
}
