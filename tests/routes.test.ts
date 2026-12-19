import { describe, expect, it } from 'vitest';
import { buildKind } from '../src/world/decor';
import { km, ROUTES, RouteTracker, type Route } from '../src/world/routes';
import { sanitize } from '../src/save/store';
import { ACHIEVEMENTS, unlockAchievements } from '../src/save/achievements';
import { WORLDS } from '../src/world/worlds';

const toy: Route = {
  theme: 'paris', title: 'Тест', from: 'А', to: 'Б', finishFact: '', length: 100,
  stops: [
    { at: 20, name: 'Первое', fact: 'один' },
    { at: 60, name: 'Второе', fact: 'два', open: [10, -1] },
    { at: 90, kind: 'fountain', open: [5, 0] },
  ],
};

describe('маршрут', () => {
  it('отмечает места по порядку, каждое один раз', () => {
    const t = new RouteTracker(toy);
    t.advance(19);
    expect(t.drain()).toEqual([]);
    t.advance(2);
    expect(t.drain().map((e) => e.type === 'stop' && e.stop.name)).toEqual(['Первое']);
    t.advance(50);
    expect(t.drain().map((e) => e.type === 'stop' && e.stop.name)).toEqual(['Второе']);
    expect(t.drain()).toEqual([]);
  });

  it('на финише начинает круг заново', () => {
    const t = new RouteTracker(toy);
    t.advance(95);
    t.drain();
    t.advance(30); // 125 → финиш на 100 и снова «Первое» на 120
    const ev = t.drain();
    expect(ev[0]).toEqual({ type: 'finish', lap: 1 });
    expect(ev[1]?.type === 'stop' && ev[1].stop.name).toBe('Первое');
    expect(t.lap).toBe(1);
    expect(t.pos).toBeCloseTo(25);
  });

  it('за один большой шаг засчитывает все пройденные круги', () => {
    const t = new RouteTracker(toy);
    t.advance(250);
    expect(t.drain().filter((e) => e.type === 'finish')).toHaveLength(2);
    expect(t.pos).toBeCloseTo(50);
  });

  it('подсказывает следующее место, а в конце — финиш', () => {
    const t = new RouteTracker(toy);
    expect(t.next()).toEqual({ name: 'Первое', left: 20 });
    t.advance(70);
    expect(t.next()).toEqual({ name: 'Б', left: 30 });
  });

  it('площадь закрывает дома только со своей стороны и видна через финиш', () => {
    const t = new RouteTracker(toy);
    expect(t.isOpen(55, 58, -1)).toBe(true);
    expect(t.isOpen(55, 58, 1)).toBe(false);
    expect(t.isOpen(30, 40, -1)).toBe(false);
    // площадь у самого финиша (90 ± 5) видна и с прошлого круга, и со следующего
    expect(t.isOpen(-12, -8, 1)).toBe(true);
    expect(t.isOpen(188, 192, 1)).toBe(true);
  });

  it('сбрасывается к началу улицы', () => {
    const t = new RouteTracker(toy);
    t.advance(130); t.reset();
    expect([t.pos, t.lap, t.drain().length]).toEqual([0, 0, 0]);
  });

  it('пишет километры по-русски', () => {
    expect(km(2950)).toBe('3,0');
    expect(km(1910)).toBe('1,9');
  });
});

describe('настоящие улицы', () => {
  const routes = Object.values(ROUTES);

  it('маршрут есть у каждого города мира', () => {
    for (const w of WORLDS) if (w.theme) expect(ROUTES[w.theme].theme).toBe(w.theme);
  });

  it('у каждого подписанного места есть факт и оно лежит на маршруте', () => {
    for (const r of routes) for (const s of r.stops) {
      if (!s.name) continue;
      expect(s.fact, s.name).toBeTruthy();
      expect(s.at).toBeGreaterThan(0);
      expect(s.at).toBeLessThan(r.length);
    }
  });

  it('каждое здание маршрута собирается в целую модель', () => {
    const kinds = new Set(routes.flatMap((r) => r.stops.map((s) => s.kind).filter((k): k is string => !!k)));
    for (const kind of kinds) for (const night of [false, true]) {
      const g = buildKind(kind, night);
      expect(g, kind).toBeTruthy();
      const p = g.attributes.position!.array as Float32Array;
      expect(p.length, kind).toBeGreaterThan(0);
      expect(p.every(Number.isFinite), kind).toBe(true);
      expect(g.attributes.color && g.attributes.surf, kind).toBeTruthy();
    }
  });
});

describe('сохранение маршрутов', () => {
  it('держит только известные улицы и целые числа', () => {
    const s = sanitize({ routes: { paris: 2.7, mars: 3, nyc: -1, tokyo: 'x' } });
    expect(s.routes).toEqual({ paris: 2 });
  });

  it('достижения за улицы', () => {
    const s = sanitize({ routes: { astana: 1 } });
    const got = unlockAchievements(s, '2026-12-19', null).map((a) => a.id);
    expect(got).toContain('street');
    expect(got).not.toContain('world');
    for (const id of Object.keys(ROUTES)) s.routes[id] = 1;
    expect(unlockAchievements(s, '2026-12-19', null).map((a) => a.id)).toEqual(['world']);
    expect(ACHIEVEMENTS.find((a) => a.id === 'world')!.reward).toBe(1000);
  });
});
