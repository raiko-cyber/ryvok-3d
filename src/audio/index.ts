import type { SaveData } from '../save/store';
import { AudioEngine } from './engine';
import { Music } from './music';
import { createSfx, type Sfx } from './sfx';

/** Звук игры целиком: эффекты, музыка и громкость по настройкам. */
export class GameAudio {
  private engine = new AudioEngine();
  private music = new Music(this.engine);
  private quietMusic = false;
  readonly sfx: Sfx = createSfx(this.engine);

  constructor(private s: SaveData) {
    this.engine.onStart = () => { this.apply(); this.music.start(); };
    document.addEventListener('visibilitychange', () => this.engine.suspend(document.hidden));
  }
  unlock() { this.engine.unlock(); }
  /** running — музыка забега с ударными; hush — приглушить (пауза) */
  mood(running: boolean, hush = false) { this.music.running = running; this.quietMusic = hush; this.apply(); }
  apply() {
    const { engine: e, s } = this;
    this.music.enabled = s.music && !s.mute;
    if (!e.ctx) return;
    const set = (g: GainNode, v: number, k: number) => g.gain.setTargetAtTime(v, e.now, k);
    set(e.master, s.mute ? 0 : 1, 0.05);
    set(e.music, s.music ? (this.quietMusic ? 0.18 : 0.5) : 0, 0.1);
    set(e.sfx, s.sfx ? 0.9 : 0, 0.05);
  }
}
