/**
 * Распознавание жестов по точкам тела. Чистая логика: ни камеры, ни DOM —
 * на вход приходят точки и время, на выход идут события.
 *
 * Координаты нормированы на кадр: x 0…1 слева направо (камера не зеркальная), y 0…1 сверху вниз.
 */
export interface Landmark { x: number; y: number; visibility?: number }
export type Zone = 0 | 1 | 2;
export type GestureEvent =
  | { type: 'calibrated' }
  | { type: 'lane'; lane: Zone }
  | { type: 'jump' }
  /** Персонаж садится и встаёт сразу вслед за игроком */
  | { type: 'duck'; on: boolean }
  /** Настоящий присед, а не кивок перед прыжком: для статистики */
  | { type: 'squat' };

export type CalibHint = 'starting' | 'nobody' | 'farther' | 'closer' | 'center-left' | 'center-right' | 'still' | 'hold';

const NOSE = 0, L_SHOULDER = 11, R_SHOULDER = 12, L_WRIST = 15, R_WRIST = 16, L_HIP = 23, R_HIP = 24;

export const LANE_SHOULDERS = 0.8; // порог дорожки в долях ширины плеч
export const JUMP_TORSO = 0.17; //    прыжок: подъём плеч в долях торса
export const SQUAT_TORSO = 0.3; //    присед: опускание плеч в долях торса
const LANE_RETURN = 0.55; //          гистерезис: вернуться в центр можно ближе этой доли порога
const HOLD_SECONDS = 1.5;
const MIN_SQUAT_MS = 180;
const LANDING_MS = 250; //            приземление после прыжка — не присед
const MAX_AIR_MS = 1000; //           дольше секунды в воздухе не висят: человек просто подошёл ближе

interface Measure { cx: number; sy: number; hy: number | null; torso: number | null; width: number; head: boolean; handsUp: boolean }

const visible = (lm: Landmark[], i: number) => !!lm[i] && (lm[i]!.visibility ?? 1) > 0.55;
export const isVisible = visible;

/** aspect — ширина кадра / высота */
function measure(lm: Landmark[] | null, aspect: number): Measure | null {
  if (!lm || !visible(lm, L_SHOULDER) || !visible(lm, R_SHOULDER)) return null;
  const ls = lm[L_SHOULDER]!, rs = lm[R_SHOULDER]!;
  const hips = visible(lm, L_HIP) && visible(lm, R_HIP);
  const sx = 1 - (ls.x + rs.x) / 2, sy = (ls.y + rs.y) / 2; // зеркалим: «вправо» для игрока = вправо на экране
  const hx = hips ? 1 - (lm[L_HIP]!.x + lm[R_HIP]!.x) / 2 : sx;
  const hy = hips ? (lm[L_HIP]!.y + lm[R_HIP]!.y) / 2 : null;
  const head = visible(lm, NOSE), nose = lm[NOSE]!;
  return {
    cx: (sx + hx) / 2, sy, hy, torso: hy === null ? null : hy - sy,
    width: Math.hypot(ls.x - rs.x, (ls.y - rs.y) / aspect), head,
    handsUp: head && visible(lm, L_WRIST) && visible(lm, R_WRIST) && lm[L_WRIST]!.y < nose.y && lm[R_WRIST]!.y < nose.y,
  };
}

export class GestureTracker {
  /** Тихий режим: «прыжок» — обе руки выше головы */
  quiet = false;
  calibrating = false;
  calibrated = false;
  calib: { hint: CalibHint; progress: number } = { hint: 'starting', progress: 0 };
  /** Базовая линия: центр тела, высота плеч, длина торса, ширина плеч */
  base = { cx: 0.5, y: 0.4, torso: 0.3, width: 0.15 };
  zone: Zone = 1;
  jumping = false;
  squatting = false;
  /** Когда игрока видели в последний раз и с какого момента видим непрерывно (0 — не видим) */
  lastSeen = -Infinity;
  seenSince = 0;

  private lastT = 0;
  private samples: { t: number; cx: number; sy: number; torso: number; width: number }[] = [];
  private hold = 0;
  private relaxUntil = 0;
  private jumpSince = 0; private landedAt = -Infinity;
  private squatSince = 0; private squatCounted = false; private awaySince = 0;

  get laneThreshold() { return Math.max(0.055, this.base.width * LANE_SHOULDERS); }
  get jumpLine() { return this.base.y - this.base.torso * JUMP_TORSO; }
  get squatLine() { return this.base.y + this.base.torso * SQUAT_TORSO; }

  startCalibration() {
    this.calibrating = true; this.calibrated = false;
    this.samples = []; this.hold = 0; this.zone = 1; this.jumping = this.squatting = false;
    this.calib = { hint: 'starting', progress: 0 };
  }

  /**
   * На ближайшие ms жесты не распознаются, а базовая линия быстро подтягивается к игроку.
   * Нужно после паузы: человек мог вернуться и встать чуть ближе или дальше.
   */
  relax(now: number, ms: number) { this.relaxUntil = now + ms; this.jumping = this.squatting = false; }

  process(lm: Landmark[] | null, t: number, aspect = 4 / 3): GestureEvent[] {
    const dt = Math.min(0.2, Math.max(0, (t - (this.lastT || t)) / 1000));
    this.lastT = t;
    const m = measure(lm, aspect);
    if (!m) {
      this.seenSince = 0;
      if (this.calibrating) { this.samples = []; this.hold = 0; this.calib = { hint: 'nobody', progress: 0 }; }
      return [];
    }
    this.seenSince ||= t;
    this.lastSeen = t;
    if (this.calibrating) return this.calibrate(m, t, dt);
    if (!this.calibrated) return [];
    const ev: GestureEvent[] = [];
    this.lane(m, ev);
    if (t < this.relaxUntil) { this.adapt(m, 4, dt); return ev; }
    this.vertical(m, t, dt, ev);
    return ev;
  }

  // ---------- калибровка ----------
  private calibrate(m: Measure, t: number, dt: number): GestureEvent[] {
    const reset = (hint: CalibHint): GestureEvent[] => { this.samples = []; this.hold = 0; this.calib = { hint, progress: 0 }; return []; };
    if (!m.head || m.torso === null || m.torso <= 0.02) return reset('farther');
    if (m.cx < 0.3) return reset('center-right');
    if (m.cx > 0.7) return reset('center-left');
    if (m.torso < 0.09) return reset('closer');

    this.samples.push({ t, cx: m.cx, sy: m.sy, torso: m.torso, width: m.width });
    this.samples = this.samples.filter((s) => t - s.t < 1000);
    const range = (k: 'sy' | 'cx') => { const v = this.samples.map((s) => s[k]); return Math.max(...v) - Math.min(...v); };
    const scale = Math.max(1, m.torso / 0.25);
    const still = this.samples.length >= 3 && range('sy') < 0.035 * scale && range('cx') < 0.05 * scale;
    this.hold = still ? this.hold + dt : Math.max(0, this.hold - dt);
    this.calib = { hint: still ? 'hold' : 'still', progress: Math.min(1, this.hold / HOLD_SECONDS) };
    if (this.hold < HOLD_SECONDS) return [];

    const avg = (k: 'cx' | 'sy' | 'torso' | 'width') => this.samples.reduce((a, s) => a + s[k], 0) / this.samples.length;
    this.base = { cx: avg('cx'), y: avg('sy'), torso: avg('torso'), width: avg('width') };
    this.calibrating = false; this.calibrated = true; this.relaxUntil = 0; this.landedAt = -Infinity;
    return [{ type: 'calibrated' }];
  }

  // ---------- дорожка ----------
  private lane(m: Measure, ev: GestureEvent[]) {
    const T = this.laneThreshold, off = m.cx - this.base.cx;
    let z = this.zone;
    if (z === 1) z = off < -T ? 0 : off > T ? 2 : 1;
    else if (z === 0) z = off > T ? 2 : off > -T * LANE_RETURN ? 1 : 0;
    else z = off < -T ? 0 : off < T * LANE_RETURN ? 1 : 2;
    if (z !== this.zone) { this.zone = z; ev.push({ type: 'lane', lane: z }); }
  }

  // ---------- прыжок и присед ----------
  private vertical(m: Measure, t: number, dt: number, ev: GestureEvent[]) {
    const { base } = this, J = base.torso * JUMP_TORSO, S = base.torso * SQUAT_TORSO;
    const rise = base.y - m.sy;
    const torsoK = m.torso === null ? 1 : m.torso / base.torso, widthK = m.width / base.width;

    if (this.quiet) {
      if (m.handsUp && !this.jumping) { this.jumping = true; ev.push({ type: 'jump' }); }
      else if (!m.handsUp) this.jumping = false;
    } else if (!this.jumping) {
      // В прыжке вместе с плечами поднимается таз, а размер тела не меняется.
      // Иначе это пожатие плечами или шаг к камере.
      const hipRise = m.hy === null ? Infinity : base.y + base.torso - m.hy;
      if (!this.squatting && rise > J && hipRise > J * 0.35 && torsoK < 1.15) {
        this.jumping = true; this.jumpSince = t; ev.push({ type: 'jump' });
      }
    } else if (rise < J * 0.4) { this.jumping = false; this.landedAt = t; }
    else if (t - this.jumpSince > MAX_AIR_MS) { this.jumping = false; this.adapt(m, Infinity, dt); return; }

    // Отошёл от камеры: стал меньше целиком. При приседе ширина плеч сохраняется.
    const away = torsoK < 0.88 && widthK < 0.88;
    const airborne = this.jumping && !this.quiet;
    if (!this.squatting) {
      if (!airborne && -rise > S && !away && t - this.landedAt > LANDING_MS) {
        this.squatting = true; this.squatSince = t; this.squatCounted = false; this.awaySince = 0;
        ev.push({ type: 'duck', on: true });
      }
    } else {
      if (!this.squatCounted && t - this.squatSince >= MIN_SQUAT_MS) { this.squatCounted = true; ev.push({ type: 'squat' }); }
      this.awaySince = away ? this.awaySince || t : 0;
      const left = this.awaySince > 0 && t - this.awaySince > 800;
      if (-rise < S * 0.5 || left) {
        this.squatting = false; ev.push({ type: 'duck', on: false });
        if (left) this.adapt(m, Infinity, dt);
      }
    }
    if (airborne || this.squatting) return;

    // Медленная подстройка базовой линии. Сутулость и неглубокий присед почти не сдвигают её,
    // иначе обычное выпрямление засчиталось бы как прыжок.
    const smaller = torsoK < 0.93 && widthK < 0.93;
    this.adapt(m, rise > -J * 0.5 || smaller ? 1.2 : 0.25, dt);
  }

  /** rate — скорость подстройки в 1/с; Infinity — сразу */
  private adapt(m: Measure, rate: number, dt: number) {
    const k = rate === Infinity ? 1 : 1 - Math.exp(-rate * dt), { base } = this;
    base.y += (m.sy - base.y) * k;
    if (m.torso !== null && m.torso > 0.02) base.torso += (m.torso - base.torso) * k * 0.6;
    base.width += (m.width - base.width) * k * 0.6;
    if (this.zone === 1) base.cx += (m.cx - base.cx) * k * 0.1;
  }
}
