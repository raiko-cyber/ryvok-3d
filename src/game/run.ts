import { emptyStats, type RunStats } from '../save/missions';
import { clamp, rnd, type Rng } from '../util';
import { COIN_SCORE, DESPAWN_Z, DIFFS, DUCK_TAIL, FIRST_ROW_Z, HINT_TIME, JUMP_HEIGHT, JUMP_TIME, laneX, LIVES, MAGNET_TIME, SPAWN_Z, X2_TIME, type Difficulty } from './balance';
import { contact, touchesCoin, touchesPower, type Body } from './collision';
import { Spawner, type PowerKind, type TrackObject } from './spawner';

export type RunEvent =
  | { type: 'coin'; x: number; y: number; z: number }
  | { type: 'power'; kind: PowerKind; x: number }
  | { type: 'shield' } | { type: 'hit' } | { type: 'over' }
  | { type: 'step' } | { type: 'jump' } | { type: 'duck' }
  | { type: 'hint'; text: string };

export interface RunOptions {
  diff: Difficulty;
  /** Режим «Без проигрыша» */
  free: boolean;
  /** Тихий режим: руки вверх вместо прыжка */
  quiet: boolean;
  /** Управление телом: упражнения идут в статистику */
  camera: boolean;
  rng?: Rng;
}

/** Один забег: чистая логика без Three.js и DOM. */
export class Run implements Body {
  readonly D;
  readonly objects: TrackObject[] = [];
  readonly stats: RunStats = emptyStats();
  /** Забег начался и ещё не записан в сохранение */
  active = false;
  over = false;
  time = 0; speed: number; coins = 0; lives = LIVES;
  lane = 1; x = 0; y = 0; ducking = false;
  magnet = 0; x2 = 0; shield = false;
  /** Секунд неуязвимости после удара */
  invulnerable = 0;
  /** Выполненные за забег задания и монеты за награды */
  readonly done: string[] = [];
  bonus = 0;
  onEvent: (e: RunEvent) => void = () => {};

  private ramp = 0; // «время разгона»: после удара откатывается назад
  private jumpLeft = 0; private jumpBuffer = 0;
  private duckHeld = false; private duckTail = 0;
  private nextRow = 0; private lastHit = 0;
  private rng: Rng; private spawner: Spawner;

  constructor(readonly opts: RunOptions) {
    this.D = DIFFS[opts.diff];
    this.speed = this.D.base;
    this.rng = opts.rng ?? Math.random;
    this.spawner = new Spawner(this.objects, opts.quiet, this.rng);
  }

  get dist() { return this.stats.dist; }
  get score() { return Math.floor(this.dist + this.coins * COIN_SCORE); }
  get rows() { return this.spawner.rows; }

  /** Расставляет первые ряды, чтобы не бежать по пустой трассе. */
  start() {
    if (this.active) return;
    this.active = true;
    let z = FIRST_ROW_Z;
    while (z > SPAWN_Z) { this.spawner.row(z); z -= this.rowGap(); }
    this.nextRow = SPAWN_Z - z;
  }
  private rowGap() { return this.speed * this.D.gap * rnd(0.9, 1.2, this.rng); }

  // ---- управление ----
  /** playing = false — до старта: дорожка меняется, но шаг не засчитывается */
  setLane(lane: number, playing = true) {
    lane = clamp(lane, 0, 2);
    if (lane === this.lane) return;
    this.lane = lane;
    if (!playing) return;
    if (this.opts.camera) this.stats.steps++;
    this.onEvent({ type: 'step' });
  }
  jump() {
    if (this.opts.camera) this.stats.jumps++;
    if (this.jumpLeft > 0) this.jumpBuffer = 0.16; else this.takeOff();
  }
  private takeOff() { this.jumpLeft = JUMP_TIME; this.jumpBuffer = 0; this.onEvent({ type: 'jump' }); }
  duck(on: boolean, playing = true) {
    if (on && !this.duckHeld && playing) this.onEvent({ type: 'duck' });
    if (!on && this.duckHeld) this.duckTail = DUCK_TAIL;
    this.duckHeld = on;
  }
  /** Полноценный присед (не кивок перед прыжком) — в статистику */
  countSquat() { if (this.opts.camera) this.stats.squats++; }

  // ---- шаг симуляции ----
  /** Плавное перестроение, когда забег не идёт (меню, отсчёт) */
  settle(dt: number) {
    this.slide(dt);
    this.jumpLeft = 0; this.y = Math.max(0, this.y - dt * 6);
    this.duckTail = Math.max(0, this.duckTail - dt);
    this.ducking = this.duckHeld || this.duckTail > 0;
  }
  private slide(dt: number) { this.x += (laneX(this.lane) - this.x) * Math.min(1, dt * 12); }

  /** Прокручивает трассу без игрока (экран конца забега) */
  drift(dz: number) { for (const o of this.objects) o.z += dz; this.prune(); }

  update(dt: number) {
    if (this.over) return;
    this.time += dt; this.ramp += dt;
    if (this.opts.camera) this.stats.time += dt;
    this.speed = Math.min(this.D.max, this.D.base + this.ramp * this.D.accel);
    this.magnet = Math.max(0, this.magnet - dt);
    this.x2 = Math.max(0, this.x2 - dt);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.spawner.powerCooldown -= dt;
    this.body(dt);

    const dz = this.speed * dt;
    this.stats.dist += dz;
    this.stats.clean = Math.max(this.stats.clean, this.dist - this.lastHit);
    this.nextRow -= dz;
    if (this.nextRow <= 0) { this.spawner.row(SPAWN_Z); this.nextRow += this.rowGap(); }

    for (const o of this.objects) {
      const prev = o.z;
      o.z += dz;
      if (o.hint && !o.hinted && this.time < HINT_TIME && -o.z / this.speed < 1.35) { o.hinted = true; this.onEvent({ type: 'hint', text: o.hint }); }
      if (!o.done) this.interact(o, prev, dt);
      if (this.over) return;
    }
    this.prune();
  }

  private body(dt: number) {
    this.slide(dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.jumpLeft > 0) {
      this.jumpLeft = Math.max(0, this.jumpLeft - dt);
      const t = 1 - this.jumpLeft / JUMP_TIME;
      this.y = 4 * JUMP_HEIGHT * t * (1 - t);
      if (this.jumpLeft <= 0 && this.jumpBuffer > 0) this.takeOff();
    } else this.y = 0;
    this.duckTail = Math.max(0, this.duckTail - dt);
    this.ducking = (this.duckHeld || this.duckTail > 0) && this.y < 0.25;
  }

  private interact(o: TrackObject, prev: number, dt: number) {
    if (o.type === 'coin') {
      if (this.magnet > 0 && o.z > -18 && o.z < 1) {
        const k = Math.min(1, dt * 9);
        o.x += (this.x - o.x) * k; o.y += (this.y + 1 - o.y) * k; o.z += -o.z * Math.min(1, dt * 5);
        if (Math.hypot(o.x - this.x, o.z) < 0.8) this.takeCoin(o);
      } else if (touchesCoin(o, prev, this)) this.takeCoin(o);
    } else if (o.type === 'power') {
      if (touchesPower(o, prev, this)) this.takePower(o);
    } else if (this.invulnerable <= 0) {
      const c = contact(o, prev, this);
      if (c === 'hit') this.hit(o);
      else if (c === 'cleared') o.done = true;
    }
  }

  private takeCoin(o: TrackObject) {
    o.done = true;
    const v = this.x2 > 0 ? 2 : 1;
    this.coins += v; this.stats.coins += v;
    this.onEvent({ type: 'coin', x: o.x, y: o.y, z: o.z });
  }
  private takePower(o: TrackObject) {
    o.done = true; this.stats.pu++;
    if (o.power === 'magnet') this.magnet = MAGNET_TIME;
    else if (o.power === 'x2') this.x2 = X2_TIME;
    else this.shield = true;
    this.onEvent({ type: 'power', kind: o.power!, x: o.x });
  }
  private hit(o: TrackObject) {
    o.done = true;
    if (this.shield) { this.shield = false; this.invulnerable = 1; this.onEvent({ type: 'shield' }); return; }
    this.stats.hits++; this.lastHit = this.dist;
    this.invulnerable = 1.6;
    this.ramp = Math.max(0, this.ramp - 5);
    if (!this.opts.free && --this.lives <= 0) this.over = true;
    this.onEvent({ type: 'hit' });
    if (this.over) this.onEvent({ type: 'over' });
  }

  private prune() {
    let n = 0;
    for (const o of this.objects) if (!(o.z - o.depth > DESPAWN_Z || (o.done && (o.type === 'coin' || o.type === 'power')))) this.objects[n++] = o;
    this.objects.length = n;
  }
}
