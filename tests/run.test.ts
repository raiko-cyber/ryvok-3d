import { describe, expect, it } from 'vitest';
import { DIFFS, JUMP_TIME, laneX, type Difficulty } from '../src/game/balance';
import { Run, type RunEvent, type RunOptions } from '../src/game/run';
import { Spawner, type TrackObject } from '../src/game/spawner';
import { seeded } from '../src/util';

const DT = 1 / 60;
const make = (o: Partial<RunOptions> = {}, seed = 1) => new Run({ diff: 'norm', free: false, quiet: false, camera: false, rng: seeded(seed), ...o });
const obstacle = (o: TrackObject) => o.type === 'block' || o.type === 'hurdle' || o.type === 'bar';

/** Бот с человеческой реакцией: решает за 1 секунду до ряда. Доказывает, что трасса проходима. */
function bot(r: Run) {
  const ahead = r.objects.filter((o) => obstacle(o) && !o.done && o.z - o.depth < 0.5 && o.z > -40).sort((a, b) => b.z - a.z);
  if (!ahead.length) return;
  const row = ahead.filter((o) => Math.abs(o.z - ahead[0]!.z) < 3);
  const at = (l: number) => row.filter((o) => o.wide || Math.abs(o.x - laneX(l)) < 0.6);
  const blocked = (l: number) => at(l).some((o) => o.type === 'block');
  if (ahead[0]!.z > -r.speed && blocked(r.lane)) {
    const free = [0, 1, 2].filter((l) => !blocked(l)).sort((a, b) => Math.abs(a - r.lane) - Math.abs(b - r.lane));
    r.setLane(free[0]!);
  }
  const o = at(r.lane)[0], eta = o ? -o.z / r.speed : 9;
  if (o?.type === 'hurdle' && r.y === 0 && eta > 0 && eta < JUMP_TIME / 2) r.jump();
  r.duck(o?.type === 'bar' && eta < 0.35);
}
/** Ставит перед игроком один объект */
const place = (r: Run, o: Partial<TrackObject>) => { r.objects.length = 0; r.objects.push({ id: 999, type: 'hurdle', x: 0, y: 0, z: -0.3, depth: 0, wide: true, variant: 0, hinted: false, done: false, ...o }); };
const step = (r: Run, s: number) => { for (let t = 0; t < s; t += DT) r.update(DT); };

describe('трасса', () => {
  it('первые три ряда — обучение: шаг, прыжок, присед', () => {
    for (let seed = 0; seed < 20; seed++) {
      const s = new Spawner([], false, seeded(seed));
      expect([s.row(0), s.row(0), s.row(0)]).toEqual(['blocks', 'hurdleAll', 'barAll']);
    }
  });
  it('в первом ряду закрыт центр, чтобы пришлось шагнуть', () => {
    const r = make(); r.start();
    expect(r.objects.filter(obstacle)[0]).toMatchObject({ type: 'block', x: 0 });
  });
  it('в каждом ряду есть дорожка без контейнера, и монеты не прячутся внутри', () => {
    const out: TrackObject[] = [], s = new Spawner(out, false, seeded(3));
    for (let i = 0; i < 3000; i++) {
      out.length = 0; s.powerCooldown = 0; s.row(-100);
      const blocks = out.filter((o) => o.type === 'block');
      expect(new Set(blocks.map((b) => b.x)).size).toBeLessThan(3);
      for (const c of out.filter((o) => o.type === 'coin' || o.type === 'power'))
        expect(blocks.some((b) => Math.abs(b.x - c.x) < 0.6 && c.z < b.z && c.z > b.z - b.depth)).toBe(false);
    }
  });
  it.each<Difficulty>(['easy', 'norm', 'hot'])('«%s» можно пройти без единого удара', (diff) => {
    for (let seed = 1; seed <= 8; seed++) {
      const r = make({ diff }, seed); r.start();
      for (let i = 0; i < 180 * 60; i++) { bot(r); r.update(DT); }
      expect(r.stats.hits, `зерно ${seed}`).toBe(0);
      expect(r.speed).toBeGreaterThan(DIFFS[diff].base + 1);
      expect(r.objects.length).toBeLessThan(200);
    }
  });
});

describe('забег', () => {
  it('счёт = метры + монеты × 10', () => {
    const r = make(); r.start(); step(r, 1); r.coins = 7;
    expect(r.score).toBe(Math.floor(r.dist + 70));
  });
  it('три удара — конец, в режиме «Без проигрыша» — нет', () => {
    for (const free of [false, true]) {
      const r = make({ free }), ev: RunEvent[] = []; r.onEvent = (e) => ev.push(e); r.start();
      for (let i = 0; i < 3; i++) { place(r, {}); step(r, 1.8); }
      expect(r.stats.hits).toBe(3);
      expect(r.over).toBe(!free);
      expect(ev.filter((e) => e.type === 'over')).toHaveLength(free ? 0 : 1);
    }
  });
  it('после удара есть неуязвимость', () => {
    const r = make(); r.start();
    place(r, {}); step(r, 0.1); place(r, { id: 1000 }); step(r, 0.1);
    expect(r.lives).toBe(2);
  });
  it('щит спасает ровно от одного удара', () => {
    const r = make(); r.start();
    place(r, { type: 'power', power: 'shield', y: 1, wide: false }); step(r, 0.1);
    expect(r.shield).toBe(true);
    place(r, {}); step(r, 1.2);
    expect([r.shield, r.lives]).toEqual([false, 3]);
    place(r, {}); step(r, 0.1);
    expect(r.lives).toBe(2);
  });
  it('×2 удваивает монеты и заканчивается через 12 секунд', () => {
    const r = make(); r.start(); r.x2 = 12;
    place(r, { type: 'coin', y: 0.9 }); step(r, 0.1);
    expect(r.coins).toBe(2);
    r.objects.length = 0; r.invulnerable = 99; step(r, 12);
    expect(r.x2).toBe(0);
  });
  it('магнит притягивает монеты с чужой дорожки', () => {
    const r = make(); r.start(); r.magnet = 10;
    place(r, { type: 'coin', x: laneX(2), y: 0.9, z: -10, wide: false }); step(r, 1.2);
    expect(r.coins).toBe(1);
  });
  it('упражнения считаются только с камерой', () => {
    for (const camera of [false, true]) {
      const r = make({ camera }); r.start();
      r.jump(); r.setLane(0); r.duck(true); r.countSquat(); step(r, 1);
      const { jumps, steps, squats } = r.stats;
      expect([jumps, steps, squats]).toEqual(camera ? [1, 1, 1] : [0, 0, 0]);
      expect(r.stats.time > 0).toBe(camera);
    }
  });
  it('персонаж держит присед, пока держит игрок', () => {
    const r = make(); r.start(); r.invulnerable = 99; r.duck(true); step(r, 4);
    expect(r.ducking).toBe(true);
    r.duck(false); step(r, 0.5);
    expect(r.ducking).toBe(false);
  });
});
