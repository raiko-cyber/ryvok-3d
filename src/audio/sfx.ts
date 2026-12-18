import { rnd } from '../util';
import type { AudioEngine } from './engine';

/** Все эффекты игры: каждый — пара нот или шумов. */
export function createSfx(a: AudioEngine) {
  const tri = 'triangle' as const;
  const sfx = {
    coin() { const t = a.now; a.tone(1318, t, 0.07, { vol: 0.05 }); a.tone(1975, t + 0.055, 0.14, { vol: 0.05 }); },
    jump() { const t = a.now; a.tone(280, t, 0.25, { type: tri, to: 880, vol: 0.16 }); a.noise(t, 0.25, { ft: 'bandpass', f: 600, to: 3000, vol: 0.12, q: 1.5 }); },
    duck() { const t = a.now; a.noise(t, 0.28, { ft: 'lowpass', f: 2200, to: 260, vol: 0.3 }); a.tone(420, t, 0.22, { type: tri, to: 140, vol: 0.1 }); },
    step() { a.noise(a.now, 0.12, { ft: 'bandpass', f: 1800, to: 900, vol: 0.14, q: 2 }); },
    hit() { const t = a.now; a.tone(170, t, 0.4, { type: 'sawtooth', to: 40, vol: 0.22, lp: 900 }); a.noise(t, 0.35, { ft: 'lowpass', f: 900, vol: 0.45 }); },
    shield() { const t = a.now; a.noise(t, 0.3, { f: 2500, vol: 0.25 }); a.tone(1200, t, 0.35, { type: tri, to: 300, vol: 0.1 }); },
    power() { const t = a.now; [523, 659, 784, 1046, 1318].forEach((f, i) => a.tone(f, t + i * 0.06, 0.14, { vol: 0.06 })); },
    reward() {
      const t = a.now;
      [523, 659, 784].forEach((f, i) => { a.tone(f, t + i * 0.1, 0.16, { type: tri, vol: 0.14 }); a.tone(f * 2, t + i * 0.1, 0.12, { vol: 0.03 }); });
      a.tone(1046, t + 0.3, 0.55, { type: tri, vol: 0.16 }); a.tone(1568, t + 0.3, 0.5, { vol: 0.035 });
    },
    click() { a.tone(880, a.now, 0.05, { vol: 0.04 }); },
    tick() { a.tone(660, a.now, 0.12, { vol: 0.07 }); },
    go() { a.tone(880, a.now, 0.3, { to: 1320, vol: 0.08 }); },
    buy() { const t = a.now; for (let i = 0; i < 8; i++) a.tone(rnd(1200, 2600), t + i * 0.045, 0.12, { type: tri, vol: 0.06 }); sfx.reward(); },
    over() { const t = a.now; [659, 523, 440, 330].forEach((f, i) => a.tone(f, t + i * 0.16, 0.3, { type: tri, vol: 0.12 })); },
  };
  return sfx;
}
export type Sfx = ReturnType<typeof createSfx>;
