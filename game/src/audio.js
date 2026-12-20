// Canyon Ace — Ring Run: all sound is synthesised with WebAudio.
// No audio files, no network: a two-oscillator engine whose pitch follows
// throttle, wind noise that follows speed, and little chimes for rings.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  // Browsers require a user gesture; main.js calls this on first input.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
    } catch {
      return false;
    }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    // Engine: sawtooth fundamental + square sub, through a lowpass growl.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const growl = ctx.createBiquadFilter();
    growl.type = 'lowpass';
    growl.frequency.value = 420;
    growl.Q.value = 2.5;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 72;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 36;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;
    this.engineOsc.connect(growl);
    this.engineOsc2.connect(subGain).connect(growl);
    growl.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
    this.growl = growl;

    // Wind: looped filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // One-pole pinkish noise: softer than white, reads as slipstream.
      last = (last + 0.035 * white) / 1.035;
      data[i] = last * 3.4;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 700;
    this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(this.windFilter).connect(this.windGain).connect(this.master);
    noise.start();
    return true;
  }

  // Called every frame while flying; throttle and speed are 0..1-ish.
  setFlight(throttle, speed01, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 58 + throttle * 95 + speed01 * 26;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.growl.frequency.setTargetAtTime(320 + throttle * 720, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.055 + throttle * 0.05 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(flying ? speed01 * speed01 * 0.16 : 0, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(480 + speed01 * 900, t, 0.15);
  }

  tone(freq, dur = 0.16, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  ring(combo = 1) {
    const base = 660 + Math.min(8, combo) * 55;
    this.tone(base, 0.22, 'sine', 0.18);
    this.tone(base * 1.5, 0.3, 'sine', 0.13, null, 0.07);
    this.tone(base * 2, 0.38, 'triangle', 0.09, null, 0.14);
  }

  bonus() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.15, null, i * 0.08));
  }

  miss() {
    this.tone(220, 0.28, 'triangle', 0.12, 150);
  }

  scrape() {
    this.tone(90, 0.32, 'sawtooth', 0.2, 45);
    this.tone(1400, 0.1, 'square', 0.05, 700);
  }

  click() {
    this.tone(880, 0.07, 'triangle', 0.1);
  }

  radioBlip() {
    this.tone(1240, 0.06, 'sine', 0.07);
    this.tone(1240, 0.06, 'sine', 0.05, null, 0.11);
  }

  fanfare() {
    [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.16, null, i * 0.13));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }
}
