import { describe, expect, it } from 'vitest';
import { PlayerFocus } from '../src/pose/select';
import { PartyTable, type Turn } from '../src/save/party';
import { landmarks } from './body';

const turn = (n: number, score: number): Turn => ({ n, char: 'aya', score, jumps: 0, squats: 0, steps: 0 });
const memory = () => { let v: string | null = null; return { getItem: () => v, setItem: (_: string, x: string) => { v = x; } }; };

describe('таблица «По очереди»', () => {
  it('считает места, при равенстве выше тот, кто раньше', () => {
    const t = new PartyTable(null, 'd');
    expect([t.add(turn(1, 500)), t.add(turn(2, 900)), t.add(turn(3, 500))]).toEqual([1, 1, 3]);
    expect(t.ranking.map((x) => x.n)).toEqual([2, 1, 3]);
    expect(t.nextNumber).toBe(4);
  });
  it('переживает перезагрузку, но не следующий день', () => {
    const ls = memory(); new PartyTable(ls, 'd1').add(turn(1, 10));
    expect(new PartyTable(ls, 'd1').nextNumber).toBe(2);
    expect(new PartyTable(ls, 'd2').nextNumber).toBe(1);
  });
  it('битые данные не ломают игру', () => expect(new PartyTable({ getItem: () => '{', setItem: () => {} }, 'd').turns).toEqual([]));
});

describe('игрок среди зрителей', () => {
  const player = landmarks({ x: 0.5 }), crowd = landmarks({ x: 0.36, torso: 0.15, width: 0.08 });
  const playing = () => { const f = new PlayerFocus(); f.crowd = true; f.accept(player, 0); f.locked = true; return f; };
  it('без зрителей ничего не ограничивает', () => {
    const f = new PlayerFocus(); f.locked = true;
    expect(f.window(0)).toBeNull();
    expect(f.accept(player, 0)).toBe(player);
    expect(f.accept(crowd, 33)).toBe(crowd);
  });
  it('на калибровке видит только центр кадра', () => {
    const f = new PlayerFocus(); f.crowd = true;
    const [a, b] = f.window(0)!;
    expect(a).toBeGreaterThan(0.2); expect(b).toBeLessThan(0.8);
  });
  it('окно едет за игроком', () => {
    const f = playing();
    for (let i = 1; i <= 6; i++) expect(f.accept(landmarks({ x: 0.5 - 0.04 * i }), i * 40)).not.toBeNull();
    const [a, b] = f.window(250)!;
    expect((a + b) / 2).toBeCloseTo(0.74, 1); // в кадре камеры стороны зеркальны
  });
  it('не отдаёт управление зрителю и узнаёт вернувшегося игрока', () => {
    const f = playing();
    expect(f.accept(crowd, 60)).toBeNull();
    expect(f.accept(crowd, 3000)).toBeNull();
    const [a, b] = f.window(3000)!;
    expect((a + b) / 2).toBeCloseTo(0.5);
    expect(f.accept(player, 4000)).toBe(player);
  });
  it('сброс готовит к следующему игроку, даже если он ниже ростом', () => {
    const f = playing(); f.reset();
    const kid = landmarks({ x: 0.5, torso: 0.15, width: 0.08 });
    expect(f.accept(kid, 100)).toBe(kid);
  });
});
