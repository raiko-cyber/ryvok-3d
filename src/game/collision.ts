import { LANE } from './balance';
import type { TrackObject } from './spawner';

/** Игрок глазами физики: стоит в z = 0, трасса едет на него. */
export interface Body { x: number; y: number; ducking: boolean }
export type Contact = 'none' | 'hit' | 'cleared';

/** Высота, на которой ноги проходят над барьером */
export const HURDLE_CLEAR = 0.5;
const BODY_HALF = 0.3;

export const bodyHeight = (b: Body) => (b.ducking ? 1 : 1.75);
/** Объект пересёк плоскость игрока за этот кадр (работает и при больших шагах) */
export const crossed = (o: TrackObject, prevZ: number) => prevZ < 0 && o.z >= 0;

export function contact(o: TrackObject, prevZ: number, b: Body): Contact {
  if (!o.wide && Math.abs(b.x - o.x) >= LANE * 0.48) return 'none';
  switch (o.type) {
    case 'hurdle': return !crossed(o, prevZ) ? 'none' : b.y < HURDLE_CLEAR ? 'hit' : 'cleared';
    case 'bar': return !crossed(o, prevZ) ? 'none' : b.ducking ? 'cleared' : 'hit';
    case 'block': return o.z > -BODY_HALF && Math.min(prevZ, o.z) - o.depth < BODY_HALF ? 'hit' : 'none';
    default: return 'none';
  }
}

export const touchesCoin = (o: TrackObject, prevZ: number, b: Body) =>
  crossed(o, prevZ) && Math.abs(b.x - o.x) < 0.62 && o.y > b.y - 0.3 && o.y < b.y + bodyHeight(b) + 0.25;

export const touchesPower = (o: TrackObject, prevZ: number, b: Body) => crossed(o, prevZ) && Math.abs(b.x - o.x) < 0.7;
