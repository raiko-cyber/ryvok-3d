import { beforeEach, describe, expect, it } from 'vitest';
import { GestureTracker } from '../src/pose/gestures';
import { Actor, count, STAND } from './body';

const T = STAND.torso, W = STAND.width, Y = STAND.y;
/** Дуга прыжка: вверх и вниз на h торса */
const jumpArc = (h: number, x = 0.5) => (k: number) => ({ x, y: Y - h * T * 4 * k * (1 - k) });
const squatArc = (h: number) => (k: number) => ({ y: Y + h * T * Math.sin(Math.PI * k) });

let g: GestureTracker, a: Actor;
beforeEach(() => { g = new GestureTracker(); a = new Actor(g); });

describe('калибровка', () => {
  it('проходит за 1,5 секунды неподвижности и запоминает тело', () => {
    g.startCalibration();
    expect(a.play(1.3, {})).toEqual([]);
    expect(g.calib.progress).toBeGreaterThan(0.6);
    expect(count(a.play(0.6, {}), 'calibrated')).toBe(1);
    expect(g.base.cx).toBeCloseTo(0.5, 2);
    expect(g.base.y).toBeCloseTo(Y, 2);
    expect(g.base.torso).toBeCloseTo(T, 2);
    expect(g.base.width).toBeCloseTo(W, 2);
  });
  it('без бёдер или головы просит отойти дальше', () => {
    g.startCalibration();
    expect(a.play(3, { hips: false })).toEqual([]);
    expect(g.calib).toEqual({ hint: 'farther', progress: 0 });
    a.play(1, { head: false });
    expect(g.calib.hint).toBe('farther');
  });
  it('сбоку от центра подсказывает, куда сдвинуться', () => {
    g.startCalibration();
    a.play(2, { x: 0.2 }); expect(g.calib.hint).toBe('center-right');
    a.play(2, { x: 0.8 }); expect(g.calib.hint).toBe('center-left');
    expect(g.calibrated).toBe(false);
  });
  it('не проходит, пока человек двигается', () => {
    g.startCalibration();
    a.play(4, (k) => ({ y: Y + 0.05 * Math.sin(k * 40) }));
    expect(g.calibrated).toBe(false);
    expect(g.calib.hint).toBe('still');
  });
  it('пустой кадр сбрасывает прогресс', () => {
    g.startCalibration();
    a.play(1.2, {}); a.frame(null);
    expect(g.calib).toEqual({ hint: 'nobody', progress: 0 });
  });
});

describe('дорожки', () => {
  beforeEach(() => { a.calibrate(); });
  it('шаг влево и вправо от лица игрока', () => {
    expect(a.play(0.5, { x: 0.5 - W })).toEqual([{ type: 'lane', lane: 0 }]);
    expect(a.play(0.5, {})).toEqual([{ type: 'lane', lane: 1 }]);
    expect(a.play(0.5, { x: 0.5 + W })).toEqual([{ type: 'lane', lane: 2 }]);
  });
  it('порог — 0,8 ширины плеч', () => {
    expect(a.play(0.4, { x: 0.5 + W * 0.7 })).toEqual([]);
    expect(a.play(0.2, { x: 0.5 + W * 0.9 })).toEqual([{ type: 'lane', lane: 2 }]);
  });
  it('гистерезис: колебания у порога не дёргают дорожку', () => {
    a.play(0.3, { x: 0.5 + W * 0.9 });
    expect(a.play(3, (k) => ({ x: 0.5 + W * (0.75 + 0.15 * Math.sin(k * 60)) }))).toEqual([]);
    expect(a.play(0.3, { x: 0.5 + W * 0.3 })).toEqual([{ type: 'lane', lane: 1 }]);
  });
  it('быстрый переход с края на край', () => {
    a.play(0.3, { x: 0.5 - W * 1.2 });
    a.play(0.4, (k) => ({ x: 0.5 + W * (-1.2 + 2.4 * k) }));
    expect(g.zone).toBe(2);
  });
});

describe('прыжок', () => {
  beforeEach(() => { a.calibrate(); });
  it('один прыжок — одно событие', () => {
    const ev = [...a.play(0.5, jumpArc(0.5)), ...a.play(1, {})];
    expect(count(ev, 'jump')).toBe(1);
    expect(count(ev, 'duck')).toBe(0);
  });
  it('серия из пяти прыжков', () => {
    for (let i = 0; i < 5; i++) { a.play(0.45, jumpArc(0.45)); a.play(0.35, {}); }
    expect(count(a.events, 'jump')).toBe(5);
  });
  it('порог — 0,17 торса', () => {
    expect(count(a.play(0.5, jumpArc(0.12)), 'jump')).toBe(0);
    expect(count(a.play(0.5, jumpArc(0.25)), 'jump')).toBe(1);
  });
  it('подсед перед прыжком и мягкое приземление не засчитываются как приседания', () => {
    const ev = [...a.play(0.22, squatArc(0.36)), ...a.play(0.45, jumpArc(0.5)), ...a.play(0.22, squatArc(0.36)), ...a.play(1, {})];
    expect(count(ev, 'jump')).toBe(1);
    expect(count(ev, 'squat')).toBe(0);
  });
  it('прыжок вбок меняет дорожку и остаётся прыжком', () => {
    const ev = a.play(0.5, (k) => ({ ...jumpArc(0.5)(k), x: 0.5 + W * 1.3 * k }));
    expect(count(ev, 'jump')).toBe(1);
    expect(g.zone).toBe(2);
  });
});

describe('присед', () => {
  beforeEach(() => { a.calibrate(); });
  it('держится, пока человек сидит', () => {
    expect(a.play(0.3, (k) => ({ y: Y + 0.6 * T * k }))).toContainEqual({ type: 'duck', on: true });
    expect(count(a.play(5, { y: Y + 0.6 * T }), 'duck')).toBe(0);
    expect(g.squatting).toBe(true);
    const up = a.play(0.4, (k) => ({ y: Y + 0.6 * T * (1 - k) }));
    expect(up).toContainEqual({ type: 'duck', on: false });
    expect(count([...up, ...a.play(1, {})], 'jump')).toBe(0);
    expect(count(a.events, 'squat')).toBe(1);
  });
  it('порог — 0,3 торса', () => {
    expect(count(a.play(0.8, squatArc(0.22)), 'duck')).toBe(0);
    expect(count(a.play(0.8, squatArc(0.45)), 'squat')).toBe(1);
  });
  it('двадцать приседаний подряд считаются точно', () => {
    for (let i = 0; i < 20; i++) { a.play(0.9, squatArc(0.7)); a.play(0.3, {}); }
    expect(count(a.events, 'squat')).toBe(20);
    expect(count(a.events, 'jump')).toBe(0);
  });
});

describe('нет ложных срабатываний', () => {
  beforeEach(() => { a.calibrate(); });
  it('минута спокойной стойки с шумом и дыханием', () => {
    expect(a.play(60, (k) => ({ y: Y + 0.012 * Math.sin(k * 60 * 1.5), x: 0.5 + 0.015 * Math.sin(k * 20) }))).toEqual([]);
  });
  it('пожимание плечами — не прыжок', () => {
    expect(a.play(0.6, (k) => ({ shrug: 0.25 * Math.sin(Math.PI * k) }))).toEqual([]);
  });
  it.each([['к камере', 1.4], ['от камеры', 0.72]])('шаги %s не дают жестов, после них всё работает', (_, scale) => {
    const at = (s: number) => ({ y: 0.5 + (Y - 0.5) * s, torso: T * s, width: W * s });
    a.play(1, (k) => at(1 + (scale - 1) * k));
    a.play(4, at(scale));
    expect(a.events.filter((e) => e.type !== 'calibrated')).toEqual([]);
    const p = at(scale);
    expect(count(a.play(0.5, (k) => ({ ...p, y: p.y - 0.5 * p.torso * 4 * k * (1 - k) })), 'jump')).toBe(1);
    a.play(0.6, p);
    expect(count(a.play(0.9, (k) => ({ ...p, y: p.y + 0.6 * p.torso * Math.sin(Math.PI * k) })), 'squat')).toBe(1);
  });
  it('до калибровки жестов нет', () => {
    const fresh = new Actor(new GestureTracker());
    expect(fresh.play(1, jumpArc(0.6))).toEqual([]);
  });
});

describe('тихий режим', () => {
  beforeEach(() => { g.quiet = true; a.calibrate(); });
  it('руки вверх заменяют прыжок', () => {
    const ev = [...a.play(0.5, { arms: 'up' }), ...a.play(0.5, {}), ...a.play(0.5, { arms: 'up' })];
    expect(count(ev, 'jump')).toBe(2);
  });
  it('обычный прыжок не считается', () => { expect(count(a.play(0.5, jumpArc(0.5)), 'jump')).toBe(0); });
  it('присед работает как обычно', () => { expect(count(a.play(0.9, squatArc(0.6)), 'squat')).toBe(1); });
});

describe('игрок пропал и вернулся', () => {
  beforeEach(() => { a.calibrate(); });
  it('отслеживает последнее появление', () => {
    const seen = g.lastSeen;
    a.play(2, null);
    expect(g.seenSince).toBe(0);
    expect(a.t - seen).toBeGreaterThan(1500);
    a.play(1, {});
    expect(a.t - g.seenSince).toBeGreaterThan(900);
  });
  it('после паузы подстраивается под новое место', () => {
    a.play(2, null);
    const near = { y: 0.28, torso: T * 1.3, width: W * 1.3 };
    a.events = [];
    g.relax(a.t, 2400);
    a.play(2.4, near); a.play(1, near);
    expect(a.events).toEqual([]);
    expect(count(a.play(0.5, (k) => ({ ...near, y: near.y - 0.5 * near.torso * 4 * k * (1 - k) })), 'jump')).toBe(1);
  });
});

it('работает и на 12 кадрах в секунду', () => {
  const slow = new Actor(new GestureTracker(), 0.0025, 12);
  slow.calibrate();
  for (let i = 0; i < 5; i++) { slow.play(0.5, jumpArc(0.6)); slow.play(0.6, {}); slow.play(1, squatArc(0.7)); slow.play(0.5, {}); }
  expect(count(slow.events, 'jump')).toBe(5);
  expect(count(slow.events, 'squat')).toBe(5);
});
