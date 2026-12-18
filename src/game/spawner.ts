import { pick, rnd, type Rng } from '../util';
import { laneX } from './balance';

export type PowerKind = 'magnet' | 'shield' | 'x2';
export type RowKind = 'blocks' | 'hurdleAll' | 'barAll' | 'hurdleOne' | 'barOne' | 'mix';

export interface TrackObject {
  id: number;
  type: 'coin' | 'power' | 'hurdle' | 'bar' | 'block';
  x: number; y: number;
  /** Передний край; объект тянется вглубь на depth */
  z: number; depth: number;
  /** Во всю ширину дороги */
  wide: boolean;
  /** Цвет контейнера */
  variant: number;
  power?: PowerKind;
  hint?: string;
  hinted: boolean; done: boolean;
}

/** Первые три ряда — обучение по порядку: шаг, прыжок, присед */
const TUTORIAL: readonly RowKind[] = ['blocks', 'hurdleAll', 'barAll'];
const WEIGHTS: readonly [RowKind, number][] = [['blocks', 3], ['hurdleAll', 2.3], ['barAll', 2.3], ['hurdleOne', 1.1], ['barOne', 1.1], ['mix', 1.1]];
const HINTS: Record<RowKind, string> = {
  blocks: 'Шаг в сторону!', hurdleAll: 'Прыгай!', barAll: 'Приседай!',
  hurdleOne: 'Прыгай или в сторону', barOne: 'Присядь или в сторону', mix: 'Прыжок или присед!',
};
const BLOCK_DEPTH = 5.6;

/** Раскладывает ряды препятствий, монеты и бонусы. */
export class Spawner {
  rows = 0;
  /** Секунд до следующего бонуса */
  powerCooldown = 14;
  private last: RowKind | null = null;
  private last2: RowKind | null = null;
  private nextId = 1;

  constructor(private out: TrackObject[], private quiet: boolean, private rng: Rng) {}

  private add(o: Partial<TrackObject> & Pick<TrackObject, 'type' | 'x' | 'z'>): TrackObject {
    const full: TrackObject = { id: this.nextId++, y: 0, depth: 0, wide: false, variant: 0, hinted: false, done: false, ...o };
    this.out.push(full);
    return full;
  }

  private choose(): RowKind {
    if (this.rows < TUTORIAL.length) return TUTORIAL[this.rows]!;
    const w = WEIGHTS.filter(([k]) => !(k === this.last && k === this.last2));
    let r = this.rng() * w.reduce((a, [, v]) => a + v, 0);
    for (const [k, v] of w) if ((r -= v) <= 0) return k;
    return 'blocks';
  }

  private coins(x: number, z0: number, n: number, y = 0.9) {
    for (let k = 0; k < n; k++) this.add({ type: 'coin', x, y, z: z0 - k * 1.8 });
  }

  row(z: number): RowKind {
    const kind = this.choose(), rng = this.rng;
    this.last2 = this.last; this.last = kind; this.rows++;
    const lanes = [0, 1, 2];
    for (let i = 2; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [lanes[i], lanes[j]] = [lanes[j]!, lanes[i]!]; }
    const [a, b, c] = lanes.map(laneX) as [number, number, number];
    const hint = this.quiet && kind === 'hurdleAll' ? 'Руки вверх!' : HINTS[kind];
    const block = (x: number, dz = 0) => this.add({ type: 'block', x, z: z + dz, depth: BLOCK_DEPTH, variant: Math.floor(rng() * 4) });
    const coins = rng() < 0.75;
    let safe = a, first: TrackObject;

    if (kind === 'blocks') {
      // В самом первом ряду закрыт центр: игрок стоит там и обязан шагнуть
      const tutorial = this.rows === 1;
      const closed = tutorial ? [laneX(1)] : rng() < 0.55 ? [b, c] : [b];
      if (tutorial) safe = laneX(rng() < 0.5 ? 0 : 2);
      first = block(closed[0]!);
      if (closed[1] !== undefined) block(closed[1]);
      if (coins || tutorial) this.coins(safe, z + 2, 6);
    } else if (kind === 'hurdleAll') {
      first = this.add({ type: 'hurdle', x: 0, z, wide: true });
      // дуга монет повторяет траекторию прыжка
      if (coins) for (let k = -2; k <= 2; k++) this.add({ type: 'coin', x: a, z: z - k * 1.5, y: 0.9 + 1.4 * (1 - (k / 2.6) ** 2) });
    } else if (kind === 'barAll') {
      first = this.add({ type: 'bar', x: 0, z, wide: true });
      if (coins) this.coins(a, z + 3.6, 5, 0.5);
    } else if (kind === 'hurdleOne' || kind === 'barOne') {
      const type = kind === 'hurdleOne' ? 'hurdle' : 'bar';
      first = this.add({ type, x: a, z }); this.add({ type, x: b, z }); block(c, 1);
      if (coins) this.coins(a, z + 7, 3);
    } else {
      block(a, 1);
      first = this.add({ type: 'hurdle', x: b, z }); this.add({ type: 'bar', x: c, z });
      safe = b;
      if (coins) this.coins(b, z - 3, 3, 2.1);
    }
    first.hint = hint;

    if (this.powerCooldown <= 0 && this.rows > 3) {
      this.add({ type: 'power', power: pick(['magnet', 'shield', 'x2'] as const, rng), x: safe, y: 1, z: z + 9 });
      this.powerCooldown = rnd(16, 28, rng);
    }
    return kind;
  }
}
