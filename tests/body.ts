import type { GestureEvent, GestureTracker, Landmark } from '../src/pose/gestures';
import { seeded } from '../src/util';

/** Поза человека в кадре. Координаты — как видит сам игрок в зеркальном превью. */
export interface BodyPose {
  /** Центр тела, 0…1 слева направо на экране */
  x: number;
  /** Высота плеч */
  y: number;
  torso: number;
  /** Ширина плеч в долях ширины кадра */
  width: number;
  /** Подъём плеч без таза (пожимание), в долях торса */
  shrug: number;
  arms: 'down' | 'up';
  hips: boolean; head: boolean; shoulders: boolean;
}
export const STAND: BodyPose = { x: 0.5, y: 0.35, torso: 0.26, width: 0.13, shrug: 0, arms: 'down', hips: true, head: true, shoulders: true };

/** Синтетические 33 точки MediaPipe для заданной позы. */
export function landmarks(p: Partial<BodyPose> = {}, jitter: () => number = () => 0): Landmark[] {
  const b = { ...STAND, ...p }, lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  const put = (i: number, x: number, y: number, vis: boolean) => { lm[i] = { x: 1 - x + jitter(), y: y + jitter(), visibility: vis ? 0.95 : 0.1 }; };
  const sy = b.y - b.shrug * b.torso, hy = b.y + b.torso, h = b.width / 2;
  put(0, b.x, sy - b.torso * 0.45, b.head);
  put(11, b.x - h, sy, b.shoulders); put(12, b.x + h, sy, b.shoulders);
  const wy = b.arms === 'up' ? sy - b.torso : hy;
  put(15, b.x - h * 1.3, wy, true); put(16, b.x + h * 1.3, wy, true);
  put(23, b.x - h * 0.7, hy, b.hips); put(24, b.x + h * 0.7, hy, b.hips);
  return lm;
}

/** Проигрывает движение через распознаватель с частотой камеры 30 к/с и лёгким шумом. */
export class Actor {
  t = 1000;
  events: GestureEvent[] = [];
  private rng = seeded(7);
  constructor(readonly g: GestureTracker, readonly noise = 0.0025, readonly fps = 30) {}
  private jitter = () => (this.rng() - 0.5) * 2 * this.noise;

  frame(p: Partial<BodyPose> | null) {
    this.t += 1000 / this.fps;
    const ev = this.g.process(p && landmarks(p, this.jitter), this.t);
    this.events.push(...ev);
    return ev;
  }
  /** pose(k) — поза в момент k от 0 до 1. Возвращает события за это время. */
  play(seconds: number, pose: Partial<BodyPose> | null | ((k: number) => Partial<BodyPose>)) {
    const n = Math.round(seconds * this.fps), out: GestureEvent[] = [];
    for (let i = 1; i <= n; i++) out.push(...this.frame(typeof pose === 'function' ? pose(i / n) : pose));
    return out;
  }
  calibrate(p: Partial<BodyPose> = {}) { this.g.startCalibration(); return this.play(2.2, p); }
}
export const count = (ev: GestureEvent[], type: GestureEvent['type']) => ev.filter((e) => e.type === type).length;
