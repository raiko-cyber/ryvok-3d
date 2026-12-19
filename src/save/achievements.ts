import { CHARS } from '../player/characters';
import { ROUTES } from '../world/routes';
import type { RunStats } from './missions';
import type { SaveData, Totals } from './store';

export interface AchContext { s: SaveData; totals: Totals; clean: number }
export interface Achievement { id: string; name: string; desc: string; reward: number; test: (c: AchContext) => boolean }

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'first', name: 'Первый забег', desc: 'Заверши первый забег', reward: 50, test: (c) => c.totals.runs >= 1 },
  { id: 'sq100', name: 'Стальные ноги', desc: '100 приседаний всего', reward: 200, test: (c) => c.totals.squats >= 100 },
  { id: 'sq500', name: 'Железные ноги', desc: '500 приседаний всего', reward: 600, test: (c) => c.totals.squats >= 500 },
  { id: 'j100', name: 'Кузнечик', desc: '100 прыжков всего', reward: 200, test: (c) => c.totals.jumps >= 100 },
  { id: 'j500', name: 'Кенгуру', desc: '500 прыжков всего', reward: 600, test: (c) => c.totals.jumps >= 500 },
  { id: 'km5', name: 'Марафонец', desc: 'Пробеги 5 км всего', reward: 300, test: (c) => c.totals.dist >= 5000 },
  { id: 'coin1k', name: 'Копилка', desc: 'Собери 1000 монет всего', reward: 200, test: (c) => c.totals.coins >= 1000 },
  { id: 'clean1k', name: 'Ни царапины', desc: '1000 м за забег без столкновений', reward: 400, test: (c) => c.clean >= 1000 },
  { id: 'time30', name: 'Полчаса спорта', desc: '30 минут в движении всего', reward: 400, test: (c) => c.totals.time >= 1800 },
  { id: 'team', name: 'Вся команда', desc: 'Открой всех персонажей', reward: 500, test: (c) => c.s.owned.length >= CHARS.length },
  { id: 'week', name: 'Неделя подряд', desc: 'Забери бонус 7 дней подряд', reward: 500, test: (c) => c.s.daily.streak >= 7 },
  { id: 'street', name: 'Настоящая улица', desc: 'Пробеги маршрут по настоящей улице до конца', reward: 300, test: (c) => Object.keys(c.s.routes).length >= 1 },
  { id: 'world', name: 'Вокруг света', desc: 'Пробеги маршруты во всех пяти городах', reward: 1000, test: (c) => Object.keys(ROUTES).every((id) => (c.s.routes[id] ?? 0) > 0) },
];

/** Прибавляет забег к общей статистике. Упражнения идут в зачёт только с камерой. */
export function addTotals(t: Totals, r: RunStats, camera: boolean): Totals {
  return {
    runs: t.runs, dist: t.dist + Math.floor(r.dist), coins: t.coins + r.coins,
    jumps: t.jumps + (camera ? r.jumps : 0), squats: t.squats + (camera ? r.squats : 0),
    steps: t.steps + (camera ? r.steps : 0), time: t.time + (camera ? Math.round(r.time) : 0),
  };
}

/** Открывает и оплачивает новые достижения. run — статистика текущего, ещё не записанного забега. */
export function unlockAchievements(s: SaveData, today: string, run: { stats: RunStats; camera: boolean } | null): Achievement[] {
  const totals = run ? addTotals(s.totals, run.stats, run.camera) : s.totals;
  const fresh = ACHIEVEMENTS.filter((a) => !s.ach[a.id] && a.test({ s, totals, clean: run?.stats.clean ?? 0 }));
  for (const a of fresh) { s.ach[a.id] = today; s.coins += a.reward; }
  return fresh;
}
