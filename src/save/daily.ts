import { dateKey } from '../util';
import type { SaveData } from './store';

export const DAILY = [50, 75, 100, 150, 200, 300, 500] as const;

export interface DailyInfo {
  /** Можно ли забрать бонус сегодня */
  can: boolean;
  /** Номер дня серии: который заберём сейчас или уже забрали сегодня */
  day: number;
  reward: number;
}

export function dailyInfo(s: SaveData, now = new Date()): DailyInfo {
  const today = dateKey(now);
  const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const can = s.daily.last !== today;
  const day = !can ? Math.max(1, s.daily.streak) : s.daily.last === dateKey(y) ? s.daily.streak + 1 : 1;
  return { can, day, reward: DAILY[(day - 1) % 7]! };
}

/** Начисляет бонус. Возвращает null, если сегодня уже забирали. */
export function claimDaily(s: SaveData, now = new Date()): DailyInfo | null {
  const d = dailyInfo(s, now);
  if (!d.can) return null;
  s.coins += d.reward;
  s.daily = { last: dateKey(now), streak: d.day };
  return d;
}
