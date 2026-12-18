export type Difficulty = 'easy' | 'norm' | 'hot';
export interface DiffDef { base: number; max: number; accel: number; gap: number; name: string }

/** base/max — м/с, accel — прирост скорости за секунду, gap — секунд между рядами. */
export const DIFFS: Record<Difficulty, DiffDef> = {
  easy: { base: 9, max: 15, accel: 0.05, gap: 2.6, name: 'Разминка' },
  norm: { base: 10.5, max: 19, accel: 0.07, gap: 2.1, name: 'Норм' },
  hot: { base: 12, max: 23, accel: 0.09, gap: 1.75, name: 'Жарко' },
};

export const LANE = 1.3;
export const ROAD_W = LANE * 3 + 0.5;
export const laneX = (lane: number) => (lane - 1) * LANE;
/** Где появляются новые ряды и где стоит самый первый (z игрока = 0, трасса уходит в минус). */
export const SPAWN_Z = -118;
export const FIRST_ROW_Z = -52;
export const DESPAWN_Z = 9;

export const JUMP_TIME = 0.82;
export const JUMP_HEIGHT = 1.4;
/** Присед держится ещё немного после того, как игрок начал вставать. */
export const DUCK_TAIL = 0.3;

export const LIVES = 3;
export const MAGNET_TIME = 10;
export const X2_TIME = 12;
export const COIN_SCORE = 10;
export const HINT_TIME = 60;
