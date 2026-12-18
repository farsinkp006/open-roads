'use strict';
// ---------- synthesized audio (no files): engine, tyres, wind, rain, one-shots ----------
const Sound = {
  ctx: null, master: null, muted: false, noise: null, eng: null, loops: {}, hornOsc: null, vol: 0.55,

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    let ctx;
    try { ctx = new AC(); } catch (e) { return; }
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.vol; this.master.connect(comp);
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 2.5;
    const eg = ctx.createGain(); eg.gain.value = 0;
    f.connect(eg); eg.connect(this.master);
    const mk = (type, vol) => { const o = ctx.createOscillator(); o.type = type; const g = ctx.createGain(); g.gain.value = vol; o.connect(g); g.connect(f); o.start(); return o; };
    this.eng = { o1: mk('sawtooth', 0.5), o2: mk('square', 0.28), o3: mk('sawtooth', 0.22), f, eg };
    this.loops.screech = this.loop('bandpass', 1900, 5);
    this.loops.road = this.loop('lowpass', 400, 0.7);
    this.loops.rain = this.loop('highpass', 1100, 0.4);
    this.loops.boost = this.loop('bandpass', 650, 1.4);
    this.loops.water = this.loop('lowpass', 700, 1.2);
  },
  loop(type, freq, q) {
    const ctx = this.ctx, src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
    return { f, g };
  },
  set(p, v, tc = 0.06) { p.setTargetAtTime(v, this.ctx.currentTime, tc); },
  setKind(kind) {
    if (!this.ctx) return;
    const ev = kind === 'ev';
    this.eng.o1.type = ev ? 'triangle' : 'sawtooth';
    this.eng.o2.type = ev ? 'sine' : 'square';
    this.eng.o3.type = ev ? 'sine' : 'sawtooth';
    this.kind = kind;
  },
  update(st) {
    if (!this.ctx) return;
    const k = this.kind || 'sport';
    const base = { sport: 48, muscle: 36, buggy: 56, truck: 30, ev: 180 }[k] || 46;
    const span = { sport: 150, muscle: 120, buggy: 160, truck: 80, ev: 520 }[k] || 140;
    const f0 = base + st.rpm * span;
    const e = this.eng;
    this.set(e.o1.frequency, f0); this.set(e.o2.frequency, f0 * 0.5); this.set(e.o3.frequency, f0 * 2.01);
    this.set(e.f.frequency, (k === 'ev' ? 900 : 260) + st.throttle * 1500 + st.rpm * 1300);
    this.set(e.eg.gain, st.running ? (k === 'ev' ? 0.05 + st.rpm * 0.06 : 0.1 + st.throttle * 0.13 + st.rpm * 0.05) : 0, 0.1);
    const L = this.loops;
    this.set(L.screech.g.gain, st.running ? clamp((st.slip - 90) / 260, 0, 1) * 0.2 : 0);
    this.set(L.screech.f.frequency, 1600 + clamp(st.slip, 0, 500));
    this.set(L.road.g.gain, st.running ? st.speedN * (st.offroad ? 0.26 : 0.1) : 0);
    this.set(L.road.f.frequency, (st.offroad ? 700 : 260) + st.speedN * 900);
    this.set(L.rain.g.gain, st.rain * 0.16, 0.4);
    this.set(L.boost.g.gain, st.nitro ? 0.22 : 0, 0.08);
    this.set(L.water.g.gain, st.water ? 0.3 : 0, 0.1);
  },
  tone(freq, dur, type = 'square', vol = 0.15, slide = 0, delay = 0) {
    if (!this.ctx || !(vol > 0) || !isFinite(freq + dur + delay)) return;
    const ctx = this.ctx, t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  hit(dur, freq, vol, type = 'lowpass') {
    if (!this.ctx || !(vol > 0) || !isFinite(dur + freq)) return;
    const ctx = this.ctx, t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; s.playbackRate.value = 0.6 + Math.random() * 0.8;
    f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  coin() { this.tone(988, 0.08, 'square', 0.08); this.tone(1319, 0.16, 'square', 0.08, 0, 0.07); },
  crash(s) { s = clamp(s, 0, 1); this.hit(0.25 + s * 0.4, 500 + s * 1500, 0.2 + s * 0.45); this.tone(80, 0.25, 'sine', 0.35 * s, 0.5); },
  land(s) { this.hit(0.22, 320, 0.25 + s * 0.3); this.tone(64, 0.22, 'sine', 0.3 * s + 0.1, 0.6); },
  whoosh() { this.hit(0.5, 1400, 0.25, 'bandpass'); this.tone(220, 0.4, 'sawtooth', 0.05, 3); },
  splash() { this.hit(0.6, 900, 0.35); },
  boom() { this.hit(1.2, 400, 0.7); this.tone(50, 0.9, 'sine', 0.6, 0.4); },
  success() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'square', 0.09, 0, i * 0.09)); },
  fail() { [392, 311, 233].forEach((f, i) => this.tone(f, 0.3, 'sawtooth', 0.08, 0, i * 0.16)); },
  beep(go) { this.tone(go ? 1046 : 523, go ? 0.45 : 0.2, 'square', 0.12); },
  near() { this.tone(660, 0.12, 'triangle', 0.1, 1.6); },
  thunder() { this.hit(2.4, 180, 0.6); },
  honk(v) { if (!this.ctx || !(v > 0.02)) return; this.tone(392, 0.32, 'square', 0.06 * v); this.tone(494, 0.32, 'square', 0.05 * v); },
  horn(on) {
    if (!this.ctx) return;
    if (on && !this.hornOsc) {
      const ctx = this.ctx, g = ctx.createGain(); g.gain.value = 0.07;
      const a = ctx.createOscillator(), b = ctx.createOscillator();
      a.type = b.type = 'square'; a.frequency.value = 415; b.frequency.value = 523;
      a.connect(g); b.connect(g); g.connect(this.master); a.start(); b.start();
      this.hornOsc = [a, b, g];
    } else if (!on && this.hornOsc) {
      const [a, b, g] = this.hornOsc; g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      a.stop(this.ctx.currentTime + 0.1); b.stop(this.ctx.currentTime + 0.1); this.hornOsc = null;
    }
  },
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.vol;
    return this.muted;
  },
};
