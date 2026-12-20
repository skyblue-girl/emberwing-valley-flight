// Emberwing Valley — every sound is synthesized with WebAudio: a puttering
// piston engine, slipstream wind, ring chimes, a stall buzzer and the soft
// thump of a good landing. No audio files, no network.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.wind = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, putter from an LFO on gain.
    const engGain = ctx.createGain(); engGain.gain.value = 0;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass'; engFilter.frequency.value = 420; engFilter.Q.value = 2;
    const oscA = ctx.createOscillator(); oscA.type = 'sawtooth'; oscA.frequency.value = 62;
    const oscB = ctx.createOscillator(); oscB.type = 'square'; oscB.frequency.value = 31;
    const putter = ctx.createOscillator(); putter.type = 'sine'; putter.frequency.value = 13;
    const putterGain = ctx.createGain(); putterGain.gain.value = 0.35;
    const putterDepth = ctx.createGain(); putterDepth.gain.value = 0.0;
    putter.connect(putterGain); putterGain.connect(putterDepth.gain);
    oscA.connect(engFilter); oscB.connect(engFilter);
    engFilter.connect(putterDepth); putterDepth.connect(engGain); engGain.connect(this.master);
    oscA.start(); oscB.start(); putter.start();
    this.engine = { oscA, oscB, putter, engGain, engFilter, putterDepth };

    // Wind: looped filtered noise, louder and brighter with airspeed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; data[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass';
    windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    const windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(windFilter); windFilter.connect(windGain); windGain.connect(this.master);
    src.start();
    this.wind = { windFilter, windGain };
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.85;
  }

  // Called every frame while flying. throttle 0..1, speed m/s, running bool.
  update(throttle, speed, running) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const rpm = running ? 0.25 + throttle * 0.95 : 0;
    this.engine.oscA.frequency.setTargetAtTime(48 + rpm * 88, t, 0.08);
    this.engine.oscB.frequency.setTargetAtTime(24 + rpm * 44, t, 0.08);
    this.engine.putter.frequency.setTargetAtTime(9 + rpm * 17, t, 0.08);
    this.engine.engFilter.frequency.setTargetAtTime(320 + rpm * 720, t, 0.1);
    this.engine.putterDepth.gain.setTargetAtTime(running ? 0.62 : 0, t, 0.1);
    this.engine.engGain.gain.setTargetAtTime(running ? 0.16 + throttle * 0.13 : 0, t, 0.12);
    const windAmt = Math.min(0.34, Math.max(0, (speed - 18) / 160));
    this.wind.windGain.gain.setTargetAtTime(running ? windAmt : 0, t, 0.15);
    this.wind.windFilter.frequency.setTargetAtTime(480 + speed * 11, t, 0.15);
  }

  tone(freq, dur, type = 'sine', gain = 0.18, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  ringChime(index) {
    const base = 523.25 * Math.pow(2, (index % 8) / 12);
    this.tone(base, 0.55, 'sine', 0.2);
    this.tone(base * 1.5, 0.7, 'sine', 0.14, 0.07);
    this.tone(base * 2, 0.9, 'triangle', 0.1, 0.14);
  }

  stallBuzz() { this.tone(196, 0.16, 'square', 0.05); }
  click() { this.tone(740, 0.07, 'triangle', 0.1); }
  thump(hard) {
    this.tone(hard ? 70 : 92, 0.32, 'sine', hard ? 0.4 : 0.26, 0, 42);
    if (hard) this.tone(140, 0.2, 'sawtooth', 0.08, 0.02, 60);
  }
  fanfare() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.8, 'triangle', 0.16, i * 0.13));
    this.tone(1318.5, 1.2, 'sine', 0.12, 0.55);
  }
  sadTrombone() {
    [392, 370, 349, 311].forEach((f, i) => this.tone(f, 0.42, 'sawtooth', 0.07, i * 0.24, f * 0.94));
  }
}
