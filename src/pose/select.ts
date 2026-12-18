import { isVisible, type Landmark } from './gestures';

const FORGET_MS = 1200; // столько ждём пропавшего игрока там, где он был, потом — в центре
const GONE_MS = 10_000; // столько помним его рост: зрители сзади мельче и за него не сойдут
const CALIB_HALF = 0.22; // половина окна на калибровке, доля ширины кадра

/**
 * Следит за одним игроком, когда вокруг стоят зрители: распознавание видит только окно вокруг него.
 * Без зрителей (crowd = false) ничего не ограничивает.
 */
export class PlayerFocus {
  crowd = false;
  /** Игрок откалиброван: окно едет за ним. Пока нет — смотрим только в центр. */
  locked = false;
  private last: { x: number; size: number; width: number; t: number } | null = null;
  reset() { this.last = null; this.locked = false; }

  /** Видимая распознаванию часть кадра по горизонтали, [от, до] в долях; null — весь кадр */
  window(t: number): [number, number] | null {
    if (!this.crowd) return null;
    const { last } = this;
    if (!this.locked || !last) return [0.5 - CALIB_HALF, 0.5 + CALIB_HALF];
    const half = Math.max(0.18, last.width * 1.6), x = t - last.t > FORGET_MS ? 0.5 : last.x;
    return [Math.max(0, x - half), Math.min(1, x + half)];
  }

  /** Пропускает игрока и отсеивает того, кто на него не похож */
  accept(lm: Landmark[] | null, t: number): Landmark[] | null {
    if (!this.crowd || !lm) return lm;
    if (!isVisible(lm, 11) || !isVisible(lm, 12)) return lm;
    const x = (lm[11]!.x + lm[12]!.x) / 2, width = Math.hypot(lm[11]!.x - lm[12]!.x, lm[11]!.y - lm[12]!.y);
    const hips = isVisible(lm, 23) && isVisible(lm, 24);
    const size = Math.max(width, hips ? (lm[23]!.y + lm[24]!.y - lm[11]!.y - lm[12]!.y) / 2 : 0);
    if (this.last && t - this.last.t > GONE_MS) this.last = null;
    const { last } = this;
    if (this.locked && last) {
      const away = t - last.t;
      // присед и наклон укорачивают торс на миг, поэтому рядом с прежним местом допуск мягче
      if (size < last.size * (Math.abs(x - last.x) < 0.06 ? 0.5 : 0.8)) return null;
      if (away <= FORGET_MS && Math.abs(x - last.x) > 0.08 + away * 0.0015) return null;
    }
    // рост сглаживаем, чтобы один кривой кадр не сбил сравнение
    this.last = { x, width, t, size: last && this.locked ? last.size + (size - last.size) * 0.1 : size };
    return lm;
  }
}
