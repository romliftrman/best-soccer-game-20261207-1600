// Senja Cup — sound, synthesized live with WebAudio. No audio files.
// One job: kick thumps, whistles, crowd cheers and UI clicks, all generated.

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.cheerGain = null;
  }

  /** Create the context on a user gesture (browsers demand it). */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch { /* silent game is still a game */ }
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch { /* ignore */ }
  }

  noise(dur, vol, filterFreq) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter).connect(gain).connect(this.ctx.destination);
      src.start(t);
    } catch { /* ignore */ }
  }

  kick(power = 0.6) {
    this.tone(150 + power * 60, 0.09, 'sine', 0.5, 55);
    this.noise(0.05, 0.2, 900);
  }

  click() {
    this.tone(660, 0.06, 'triangle', 0.18);
  }

  whistle(kind = 'short') {
    // A pea-whistle: two quick blasts, or one long blast for full time.
    this.tone(2350, kind === 'long' ? 0.9 : 0.16, 'square', 0.12);
    if (kind === 'long') return;
    setTimeout(() => this.tone(2350, 0.16, 'square', 0.12), 200);
  }

  cheer(intensity = 0.7) {
    this.noise(1.4, 0.35 * intensity, 1100);
    this.tone(520, 0.5, 'sine', 0.05, 780);
  }

  save() {
    this.noise(0.5, 0.3, 700);
    this.tone(300, 0.2, 'sine', 0.25, 140);
  }
}
