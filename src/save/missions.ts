import { pick, type Rng } from '../util';
import type { SaveData } from './store';

/** Счётчики одного забега */
export interface RunStats {
  jumps: number; squats: number; steps: number;
  coins: number; pu: number; dist: number; clean: number;
  /** Время в движении, только с камерой */
  time: number; hits: number;
}
export const emptyStats = (): RunStats => ({ jumps: 0, squats: 0, steps: 0, coins: 0, pu: 0, dist: 0, clean: 0, time: 0, hits: 0 });

export interface Mission { id: string; text: string; key: keyof RunStats; goal: number; reward: number }
export const MISSIONS: readonly Mission[] = [
  { id: 'sq20', text: 'Сделай 20 приседаний за забег', key: 'squats', goal: 20, reward: 120 },
  { id: 'sq40', text: 'Сделай 40 приседаний за забег', key: 'squats', goal: 40, reward: 220 },
  { id: 'j15', text: 'Сделай 15 прыжков за забег', key: 'jumps', goal: 15, reward: 100 },
  { id: 'j30', text: 'Сделай 30 прыжков за забег', key: 'jumps', goal: 30, reward: 200 },
  { id: 'st30', text: 'Сделай 30 шагов в сторону', key: 'steps', goal: 30, reward: 100 },
  { id: 't3', text: 'Двигайся 3 минуты за забег', key: 'time', goal: 180, reward: 150 },
  { id: 'd600', text: 'Пробеги 600 м за забег', key: 'dist', goal: 600, reward: 100 },
  { id: 'd1500', text: 'Пробеги 1500 м за забег', key: 'dist', goal: 1500, reward: 250 },
  { id: 'c50', text: 'Собери 50 монет за забег', key: 'coins', goal: 50, reward: 100 },
  { id: 'c150', text: 'Собери 150 монет за забег', key: 'coins', goal: 150, reward: 250 },
  { id: 'pu2', text: 'Подбери 2 бонуса за забег', key: 'pu', goal: 2, reward: 120 },
  { id: 'cl700', text: 'Пробеги 700 м без столкновений', key: 'clean', goal: 700, reward: 180 },
];
export const missionById = (id: string) => MISSIONS.find((m) => m.id === id);

const EXERCISE: readonly (keyof RunStats)[] = ['squats', 'jumps', 'steps', 'time'];
/** Упражнения засчитываются только с камерой */
export const needsCamera = (m: Mission) => EXERCISE.includes(m.key);

/** Дополняет список до трёх заданий, по возможности разных типов. exclude — только что выполненные. */
export function refillMissions(s: SaveData, exclude: readonly string[] = [], rng: Rng = Math.random) {
  s.missions = s.missions.filter((id) => missionById(id)).slice(0, 3);
  while (s.missions.length < 3) {
    const free = MISSIONS.filter((m) => !s.missions.includes(m.id));
    const fresh = free.filter((m) => !exclude.includes(m.id));
    const varied = fresh.filter((m) => !s.missions.some((id) => missionById(id)!.key === m.key));
    s.missions.push(pick(varied.length ? varied : fresh.length ? fresh : free, rng).id);
  }
}

/** Задания, которые только что выполнились (ещё не в done). */
export function completedMissions(s: SaveData, stats: RunStats, camera: boolean, done: readonly string[]): Mission[] {
  return s.missions.filter((id) => !done.includes(id)).map((id) => missionById(id)!)
    .filter((m) => (camera || !needsCamera(m)) && stats[m.key] >= m.goal);
}
