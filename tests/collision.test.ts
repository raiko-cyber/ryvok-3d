import { describe, expect, it } from 'vitest';
import { contact, touchesCoin, touchesPower, type Body } from '../src/game/collision';
import { laneX } from '../src/game/balance';
import type { TrackObject } from '../src/game/spawner';

const obj = (o: Partial<TrackObject>): TrackObject => ({ id: 1, type: 'hurdle', x: 0, y: 0, z: 0.1, depth: 0, wide: false, variant: 0, hinted: false, done: false, ...o });
const body = (b: Partial<Body> = {}): Body => ({ x: 0, y: 0, ducking: false, ...b });

describe('барьер', () => {
  const o = obj({ type: 'hurdle' });
  it('бьёт стоящего', () => expect(contact(o, -0.1, body())).toBe('hit'));
  it('присед не помогает', () => expect(contact(o, -0.1, body({ ducking: true }))).toBe('hit'));
  it('прыжок спасает', () => expect(contact(o, -0.1, body({ y: 0.9 }))).toBe('cleared'));
  it('слишком низкий прыжок — удар', () => expect(contact(o, -0.1, body({ y: 0.3 }))).toBe('hit'));
  it('не касается, пока не доехал или уже проехал', () => {
    expect(contact(obj({ z: -0.2 }), -0.4, body())).toBe('none');
    expect(contact(obj({ z: 0.4 }), 0.2, body())).toBe('none');
  });
  it('соседняя дорожка безопасна, широкий барьер — нет', () => {
    expect(contact(o, -0.1, body({ x: laneX(2) }))).toBe('none');
    expect(contact(obj({ wide: true }), -0.1, body({ x: laneX(2) }))).toBe('hit');
  });
  it('не проскакивает при большом шаге кадра', () => expect(contact(obj({ z: 1.1 }), -0.05, body())).toBe('hit'));
});

describe('перекладина', () => {
  const o = obj({ type: 'bar' });
  it('бьёт стоящего и прыгающего', () => {
    expect(contact(o, -0.1, body())).toBe('hit');
    expect(contact(o, -0.1, body({ y: 1.2 }))).toBe('hit');
  });
  it('присед спасает', () => expect(contact(o, -0.1, body({ ducking: true }))).toBe('cleared'));
});

describe('контейнер', () => {
  const at = (z: number) => obj({ type: 'block', z, depth: 5.6 });
  it('бьёт по всей длине, прыжок и присед не спасают', () => {
    for (const z of [0, 2, 5.5]) {
      expect(contact(at(z), z - 0.2, body({ y: 1.2 }))).toBe('hit');
      expect(contact(at(z), z - 0.2, body({ ducking: true }))).toBe('hit');
    }
  });
  it('свободен до и после', () => {
    expect(contact(at(-1), -1.2, body())).toBe('none');
    expect(contact(at(6.4), 6.2, body())).toBe('none');
  });
  it('можно обойти', () => expect(contact(at(1), 0.8, body({ x: laneX(0) }))).toBe('none'));
});

describe('монеты и бонусы', () => {
  const coin = (o: Partial<TrackObject> = {}) => obj({ type: 'coin', y: 0.9, ...o });
  it('собирается на своей дорожке', () => {
    expect(touchesCoin(coin(), -0.1, body())).toBe(true);
    expect(touchesCoin(coin({ x: laneX(0) }), -0.1, body())).toBe(false);
  });
  it('монета на дуге достаётся только в прыжке', () => {
    expect(touchesCoin(coin({ y: 2.3 }), -0.1, body())).toBe(false);
    expect(touchesCoin(coin({ y: 2.3 }), -0.1, body({ y: 1.3 }))).toBe(true);
  });
  it('бонус подбирается', () => expect(touchesPower(obj({ type: 'power', y: 1 }), -0.1, body())).toBe(true));
});
