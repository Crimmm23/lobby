// music.js — 午夜电台：一点合成氛围音乐（Web Audio，程序生成，无音频文件）
// 点击房间里的唱片机开/关。零素材，所以永远播得出来。

export class AmbientEngine {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.timers = [];
    this.nodes = null;
    this.step = 0;
    this.master = null;
  }

  build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no-webaudio');
    const ctx = new AC();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    this.master = master;

    // 一点混响感：反馈延迟
    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = 0.46;
    const fb = ctx.createGain();
    fb.gain.value = 0.34;
    const wet = ctx.createGain();
    wet.gain.value = 0.3;
    delay.connect(fb); fb.connect(delay);
    delay.connect(wet); wet.connect(master);

    // 总线（低通暖化）
    const bus = ctx.createGain();
    bus.gain.value = 0.9;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 1500; tone.Q.value = 0.4;
    bus.connect(tone); tone.connect(master);

    // 和弦进行（A 小调氛围）
    const chords = [
      [110.0, 164.81, 246.94, 261.63],   // A2 E3 B3 C4
      [87.31, 130.81, 196.0, 220.0],     // F2 C3 G3 A3
      [130.81, 196.0, 246.94, 329.63],   // C3 G3 B3 E4
      [98.0, 146.83, 220.0, 246.94]      // G2 D3 A3 B3
    ];
    const voices = [];
    for (let i = 0; i < 4; i++) {
      const osc1 = ctx.createOscillator(); osc1.type = 'sawtooth';
      const osc2 = ctx.createOscillator(); osc2.type = 'triangle';
      const g = ctx.createGain(); g.gain.value = 0.055 - i * 0.006;
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      osc1.frequency.value = chords[0][i]; osc2.frequency.value = chords[0][i] * 1.003;
      osc1.detune.value = -4 + i * 2; osc2.detune.value = 4 - i;
      osc1.connect(g); osc2.connect(g);
      if (p) { g.connect(p); p.connect(bus); p.pan.value = -0.5 + i * 0.33; }
      else g.connect(bus);
      osc1.start(); osc2.start();
      voices.push({ o1: osc1, o2: osc2, g });
    }

    // 低音
    const bass = ctx.createOscillator(); bass.type = 'sine'; bass.frequency.value = 55;
    const bassG = ctx.createGain(); bassG.gain.value = 0.12;
    bass.connect(bassG); bassG.connect(bus); bass.start();

    // 滤波器 LFO
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.045;
    const lfoG = ctx.createGain(); lfoG.gain.value = 300;
    lfo.connect(lfoG); lfoG.connect(tone.frequency); lfo.start();
    tone.frequency.value = 850;

    // 黑胶底噪
    const len = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = (Math.random() * 2 - 1) * 0.35;
    const noise = ctx.createBufferSource(); noise.buffer = noiseBuf; noise.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'highpass'; nf.frequency.value = 1600;
    const ng = ctx.createGain(); ng.gain.value = 0.035;
    noise.connect(nf); nf.connect(ng); ng.connect(master); noise.start();

    this.nodes = { chords, voices, bass, bassG, delay, wet, bus, tone };

    // 每 9 秒换一个和弦
    const chordTimer = setInterval(() => {
      if (!this.playing) return;
      this.step = (this.step + 1) % this.nodes.chords.length;
      const ch = this.nodes.chords[this.step];
      const t = ctx.currentTime;
      this.nodes.voices.forEach((v, i) => {
        v.o1.frequency.cancelScheduledValues(t);
        v.o2.frequency.cancelScheduledValues(t);
        v.o1.frequency.linearRampToValueAtTime(ch[i], t + 4.5);
        v.o2.frequency.linearRampToValueAtTime(ch[i] * 1.003, t + 4.5);
      });
      this.nodes.bass.frequency.linearRampToValueAtTime(ch[0] / 2, t + 4);
    }, 9000);

    // 零星的钟琴音符
    const scale = [329.63, 392.0, 440.0, 493.88, 587.33, 659.26, 783.99];
    const noteTimer = setInterval(() => {
      if (!this.playing) return;
      if (Math.random() < 0.38) return;
      const f = scale[Math.floor(Math.random() * scale.length)] * (Math.random() < 0.2 ? 0.5 : 1);
      const t = ctx.currentTime + 0.02;
      const o = ctx.createOscillator(); o.type = Math.random() < 0.5 ? 'sine' : 'triangle';
      o.frequency.value = f;
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(0.09 + Math.random() * 0.05, t + 0.02);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + 2.6 + Math.random() * 1.4);
      o.connect(gn);
      gn.connect(bus);
      gn.connect(this.nodes.delay);
      o.start(t); o.stop(t + 4.6);
    }, 1700);

    this.timers = [chordTimer, noteTimer];
  }

  async start() {
    if (this.playing) return true;
    try {
      if (!this.ctx) this.build();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), t);
      this.master.gain.exponentialRampToValueAtTime(0.62, t + 1.4);
      this.playing = true;
      return true;
    } catch (e) {
      console.warn('ambient start failed', e);
      return false;
    }
  }

  stop() {
    if (!this.ctx) { this.playing = false; return; }
    this.playing = false;
    const t = this.ctx.currentTime;
    try {
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), t);
      this.master.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    } catch (e) { /* ignore */ }
  }

  async toggle() {
    if (this.playing) { this.stop(); return false; }
    return this.start();
  }
}
