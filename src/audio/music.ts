import type { AudioEngine } from './engine';

// Свой мотив: ля минор, 116 ударов в минуту, четыре аккорда по такту
const BPM = 116;
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]] as const;
const MELODY = [76, 0, 72, 74, 76, 0, 79, 0, 77, 0, 76, 74, 72, 0, 69, 0, 72, 0, 69, 72, 74, 0, 72, 0, 67, 0, 69, 0, 71, 0, 74, 0];
const BASS = [0, 0, 12, 0, 0, 7, 12, 7];
const ARP = [0, 1, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1];
const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Секвенсор: каждые 25 мс ставит в очередь ноты на ближайшие доли секунды. */
export class Music {
  enabled = true;
  /** Забег: добавляются ударные, бас восьмыми и мелодия */
  running = false;
  private next = 0;
  private step = 0;

  constructor(private a: AudioEngine) {}

  start() {
    this.next = this.a.now + 0.15;
    setInterval(() => this.schedule(), 25);
  }
  private schedule() {
    const { ctx, now } = this.a;
    if (!ctx || ctx.state !== 'running') return;
    const sixteenth = 60 / BPM / 4;
    if (this.next < now - 0.3) this.next = now + 0.05; // вкладка спала — не догоняем пропущенное
    while (this.next < now + 0.12) {
      if (this.enabled) this.play(this.step, this.next, sixteenth);
      this.next += sixteenth; this.step = (this.step + 1) % 128;
    }
  }
  private play(s: number, t: number, d: number) {
    const a = this.a, bus = a.music, i = s % 16, ch = CHORDS[Math.floor(s / 16) % 4]!;
    if (i === 0) for (const m of ch) a.tone(freq(m), t, d * 15, { type: 'sawtooth', vol: 0.022, bus, lp: 1100, attack: 0.12 });
    const note = freq([ch[0], ch[1], ch[2], ch[0] + 12][ARP[i]!]! + 12);
    if (!this.running) {
      // меню: мягкий бас на сильные доли и редкое арпеджио
      if (i % 8 === 0) a.tone(freq(ch[0] - 24), t, d * 7, { type: 'triangle', vol: 0.18, bus, attack: 0.02 });
      if (i % 2 === 0) a.tone(note, t, d * 3, { type: 'triangle', vol: 0.05, bus, attack: 0.01 });
      return;
    }
    if (i % 2 === 0) a.tone(freq(ch[0] - 24 + BASS[i / 2]!), t, d * 1.8, { type: 'triangle', vol: 0.2, bus });
    a.tone(note, t, d * 0.9, { vol: 0.028, bus, lp: 2600 });
    const m = i % 2 === 0 && s >= 64 ? MELODY[(s / 2) % 32]! : 0;
    if (m) a.tone(freq(m), t, d * 1.9, { vol: 0.045, bus, lp: 3200 });
    if (i % 4 === 0) a.tone(150, t, 0.22, { type: 'sine', to: 42, vol: 0.5, bus });
    if (i === 4 || i === 12) a.noise(t, 0.16, { ft: 'bandpass', f: 1800, vol: 0.32, q: 0.7, bus });
    a.noise(t, i % 2 ? 0.05 : 0.03, { f: 7500, vol: i % 4 === 2 ? 0.12 : 0.06, bus });
  }
}
