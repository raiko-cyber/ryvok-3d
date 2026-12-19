import { CHARS } from '../player/characters';
import { ROUTES } from '../world/routes';
import { WORLDS } from '../world/worlds';
import type { Difficulty } from '../game/balance';
import type { Lang } from '../i18n';
import type { Gfx } from '../world/look';
import type { TimeOfDay } from '../world/stage';

export interface Totals { runs: number; jumps: number; squats: number; steps: number; dist: number; coins: number; time: number }
export interface SaveData {
  coins: number; best: number;
  owned: string[]; char: string;
  worlds: string[]; world: string;
  missions: string[]; ach: Record<string, string>;
  totals: Totals;
  daily: { last: string; streak: number };
  music: boolean; sfx: boolean; mute: boolean;
  quiet: boolean; free: boolean; diff: Difficulty;
  /** Качество графики */
  gfx: Gfx;
  /** Время суток в городах */
  tod: TimeOfDay;
  /** Вибрация телефона при ударах, прыжках и бонусах */
  vibrate: boolean;
  /** Язык интерфейса */
  lang: Lang;
  /** Последняя выбранная камера */
  camera: string;
  /** Сколько раз пробежал каждый маршрут по настоящей улице до конца */
  routes: Record<string, number>;
}

export const SAVE_KEY = 'ryvok3d-save';

/** Бесплатные миры открыты всем сразу */
const FREE = () => WORLDS.filter((w) => w.price === 0).map((w) => w.id);
/** Бесплатные персонажи тоже */
const FREE_CHARS = () => CHARS.filter((c) => c.price === 0).map((c) => c.id);

export const defaults = (): SaveData => ({
  coins: 0, best: 0, owned: FREE_CHARS(), char: 'aya', worlds: FREE(), world: 'city', missions: [], ach: {},
  totals: { runs: 0, jumps: 0, squats: 0, steps: 0, dist: 0, coins: 0, time: 0 },
  daily: { last: '', streak: 0 },
  music: true, sfx: true, mute: false, quiet: false, free: false, diff: 'norm', gfx: 'auto', tod: 'auto', vibrate: true, lang: 'ru', camera: '', routes: {},
});

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const strings = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []);

/** Приводит что угодно к корректному сохранению: битые поля заменяются значениями по умолчанию. */
export function sanitize(raw: unknown): SaveData {
  const d = defaults();
  if (!isObj(raw)) return d;
  const owned = strings(raw.owned).filter((id) => CHARS.some((c) => c.id === id));
  const worlds = strings(raw.worlds).filter((id) => WORLDS.some((w) => w.id === id));
  if (!owned.includes('aya')) owned.unshift('aya');
  for (const id of FREE_CHARS()) if (!owned.includes(id)) owned.push(id);
  if (!worlds.includes('canyon')) worlds.unshift('canyon');
  // город появился позже: у старых сохранений открываем его и сразу показываем
  const seenCity = worlds.includes('city');
  if (!seenCity) worlds.unshift('city');
  for (const id of FREE()) if (!worlds.includes(id)) worlds.push(id);
  const t = isObj(raw.totals) ? raw.totals : {}, daily = isObj(raw.daily) ? raw.daily : {};
  const totals = { ...d.totals };
  for (const k of Object.keys(totals) as (keyof Totals)[]) totals[k] = num(t[k], 0);
  const routes: Record<string, number> = {};
  if (isObj(raw.routes)) for (const [k, v] of Object.entries(raw.routes)) if (k in ROUTES && num(v, 0) > 0) routes[k] = Math.floor(num(v, 0));
  const ach: Record<string, string> = {};
  if (isObj(raw.ach)) for (const [k, v] of Object.entries(raw.ach)) if (typeof v === 'string') ach[k] = v;
  return {
    coins: Math.floor(num(raw.coins, 0)), best: Math.floor(num(raw.best, 0)),
    owned, char: owned.includes(raw.char as string) ? (raw.char as string) : 'aya',
    worlds, world: seenCity && worlds.includes(raw.world as string) ? (raw.world as string) : 'city',
    missions: strings(raw.missions), ach, totals,
    daily: { last: typeof daily.last === 'string' ? daily.last : '', streak: Math.floor(num(daily.streak, 0)) },
    music: bool(raw.music, d.music), sfx: bool(raw.sfx, d.sfx), mute: bool(raw.mute, d.mute),
    quiet: bool(raw.quiet, d.quiet), free: bool(raw.free, d.free),
    diff: raw.diff === 'easy' || raw.diff === 'hot' ? raw.diff : 'norm',
    gfx: raw.gfx === 'high' || raw.gfx === 'low' ? raw.gfx : 'auto',
    tod: raw.tod === 'day' || raw.tod === 'night' ? raw.tod : 'auto',
    vibrate: bool(raw.vibrate, d.vibrate),
    lang: raw.lang === 'kk' ? 'kk' : 'ru',
    camera: typeof raw.camera === 'string' ? raw.camera : '',
    routes,
  };
}

export type KeyValue = Pick<Storage, 'getItem' | 'setItem'>;

export class SaveStore {
  readonly data: SaveData;
  constructor(readonly storage: KeyValue | null) {
    let raw: unknown = null;
    try { raw = JSON.parse(storage?.getItem(SAVE_KEY) ?? 'null'); } catch { /* битый JSON — начинаем заново */ }
    this.data = sanitize(raw);
  }
  commit() {
    // localStorage может быть запрещён (приватный режим) или переполнен — игра всё равно должна идти
    try { this.storage?.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { /* игнорируем */ }
  }
}

export function openStore(): SaveStore {
  let ls: Storage | null = null;
  try { ls = window.localStorage; } catch { /* хранилище недоступно */ }
  return new SaveStore(ls);
}
