export interface ToneOptions { type?: OscillatorType; to?: number; vol?: number; attack?: number; lp?: number; bus?: AudioNode }
export interface NoiseOptions { ft?: BiquadFilterType; f?: number; to?: number; q?: number; vol?: number; bus?: AudioNode }

/** Web Audio: две шины (музыка и эффекты), общий компрессор и два «инструмента» — тон и шум. */
export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode; music!: GainNode; sfx!: GainNode;
  private noiseBuf!: AudioBuffer;
  onStart: () => void = () => {};

  /** Браузер разрешает звук только после жеста пользователя */
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume(); return; }
    try {
      const C = (this.ctx = new AudioContext());
      const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      const gain = (to: AudioNode) => { const g = C.createGain(); g.connect(to); return g; };
      this.master = gain(C.destination); comp.connect(this.master);
      this.music = gain(comp); this.sfx = gain(comp);
      this.noiseBuf = C.createBuffer(1, C.sampleRate, C.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.onStart();
    } catch { this.ctx = null; }
  }
  suspend(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }
  get now() { return this.ctx?.currentTime ?? 0; }

  tone(f: number, t: number, dur: number, o: ToneOptions = {}) {
    const C = this.ctx; if (!C) return;
    const osc = C.createOscillator(), g = C.createGain();
    osc.type = o.type ?? 'square'; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol ?? 0.1, t + (o.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc;
    if (o.lp) { const fl = C.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; osc.connect(fl); node = fl; }
    node.connect(g).connect(o.bus ?? this.sfx);
    osc.start(t); osc.stop(t + dur + 0.03);
  }
  noise(t: number, dur: number, o: NoiseOptions = {}) {
    const C = this.ctx; if (!C) return;
    const src = C.createBufferSource(), fl = C.createBiquadFilter(), g = C.createGain();
    src.buffer = this.noiseBuf; fl.type = o.ft ?? 'highpass'; fl.Q.value = o.q ?? 0.8;
    fl.frequency.setValueAtTime(o.f ?? 6000, t);
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(o.vol ?? 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl).connect(g).connect(o.bus ?? this.sfx);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }
}
