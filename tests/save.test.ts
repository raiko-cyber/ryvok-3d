import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, addTotals, unlockAchievements } from '../src/save/achievements';
import { claimDaily, DAILY, dailyInfo } from '../src/save/daily';
import { completedMissions, emptyStats, missionById, refillMissions } from '../src/save/missions';
import { takeCharacter, takeWorld } from '../src/save/shop';
import { defaults, sanitize, SaveStore, SAVE_KEY, type KeyValue } from '../src/save/store';
import { charById, CHARS } from '../src/player/characters';
import { WORLDS, worldById } from '../src/world/worlds';
import { seeded } from '../src/util';

const memory = (init?: string): KeyValue & { value: string | null } => ({
  value: init ?? null,
  getItem(k) { return k === SAVE_KEY ? this.value : null; },
  setItem(_k, v) { this.value = v; },
});

describe('хранилище', () => {
  it('сохраняет и читает обратно', () => {
    const ls = memory(), a = new SaveStore(ls);
    a.data.coins = 777; a.data.owned.push('zara'); a.data.char = 'zara'; a.data.totals.squats = 42; a.data.music = false;
    a.commit();
    expect(new SaveStore(ls).data).toEqual(a.data);
  });
  it.each(['', '{битый', 'null', '[]', '42', '"строка"'])('мусор %j превращается в новое сохранение', (raw) => {
    expect(new SaveStore(memory(raw)).data).toEqual(defaults());
  });
  it('чинит отдельные поля, не теряя остальные', () => {
    const s = sanitize({ coins: -5, best: 'много', owned: ['max', 'max', 'чужой'], char: 'lina', worlds: 'snow', world: 'snow', totals: { squats: 10, jumps: NaN }, daily: null, diff: 'ад' });
    expect(s).toMatchObject({ coins: 0, best: 0, owned: ['aya', 'max', 'aisulu', 'erlan'], char: 'aya', worlds: WORLDS.filter((w) => w.price === 0).map((w) => w.id).sort((a, b) => (a === 'city' ? -1 : b === 'city' ? 1 : a === 'canyon' ? -1 : b === 'canyon' ? 1 : 0)), world: 'city', diff: 'norm', daily: { last: '', streak: 0 } });
    expect(s.totals).toMatchObject({ squats: 10, jumps: 0 });
  });
  it('игра живёт без localStorage и при переполнении', () => {
    expect(() => new SaveStore(null).commit()).not.toThrow();
    const full: KeyValue = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } };
    expect(() => new SaveStore(full).commit()).not.toThrow();
  });
});

describe('магазин', () => {
  it('покупка списывает монеты один раз', () => {
    const s = defaults(); s.coins = 600;
    expect(takeCharacter(s, charById('zara'))).toEqual({ ok: true, bought: true });
    expect(takeCharacter(s, charById('aya'))).toEqual({ ok: true, bought: false });
    expect(takeCharacter(s, charById('zara'))).toEqual({ ok: true, bought: false });
    expect([s.coins, s.char]).toEqual([100, 'zara']);
  });
  it('без денег ничего не меняется', () => {
    const s = defaults(); s.coins = 999;
    expect(takeWorld(s, worldById('snow')).ok).toBe(false);
    expect(s).toEqual({ ...defaults(), coins: 999 });
  });
});

describe('ежедневный бонус', () => {
  const day = (n: number) => new Date(2026, 1, 25 + n, 23, 30); // через границу месяца
  it('семь дней подряд, потом круг заново', () => {
    const s = defaults(), got: number[] = [];
    for (let i = 0; i < 8; i++) got.push(claimDaily(s, day(i))!.reward);
    expect(got).toEqual([...DAILY, 50]);
    expect(s.coins).toBe(1375 + 50);
  });
  it('второй раз за день не выдаётся', () => {
    const s = defaults(); claimDaily(s, day(0));
    expect(claimDaily(s, day(0))).toBeNull();
    expect(dailyInfo(s, day(0))).toMatchObject({ can: false, day: 1 });
  });
  it('пропуск дня сбрасывает серию', () => {
    const s = defaults(); claimDaily(s, day(0)); claimDaily(s, day(1));
    expect(dailyInfo(s, day(3))).toEqual({ can: true, day: 1, reward: 50 });
  });
});

describe('задания', () => {
  it('всегда три разных, выполненные не возвращаются сразу', () => {
    for (let seed = 0; seed < 200; seed++) {
      const s = defaults(); s.missions = ['sq20', 'нет-такого'];
      refillMissions(s, ['c50', 'd600'], seeded(seed));
      expect(new Set(s.missions).size).toBe(3);
      expect(new Set(s.missions.map((id) => missionById(id)!.key)).size).toBe(3);
      expect(s.missions).not.toContain('c50');
    }
  });
  it('упражнения требуют камеру, дистанция — нет', () => {
    const s = defaults(); s.missions = ['sq20', 'd600', 'c50'];
    const r = { ...emptyStats(), squats: 25, dist: 700, coins: 10 };
    expect(completedMissions(s, r, false, []).map((m) => m.id)).toEqual(['d600']);
    expect(completedMissions(s, r, true, []).map((m) => m.id)).toEqual(['sq20', 'd600']);
    expect(completedMissions(s, r, true, ['sq20', 'd600'])).toEqual([]);
  });
});

describe('достижения', () => {
  it('их тринадцать', () => expect(ACHIEVEMENTS).toHaveLength(13));
  it('засчитываются прямо в забеге и платят один раз', () => {
    const s = defaults(); s.totals.squats = 95;
    const run = { stats: { ...emptyStats(), squats: 5 }, camera: true };
    expect(unlockAchievements(s, 'd', { ...run, camera: false })).toEqual([]);
    expect(unlockAchievements(s, 'd', run).map((a) => a.id)).toEqual(['sq100']);
    expect(unlockAchievements(s, 'd', run)).toEqual([]);
    expect(s.coins).toBe(200);
  });
  it('«Вся команда» и «Марафонец»', () => {
    const s = defaults(); s.owned = CHARS.map((c) => c.id); s.totals.dist = 5000;
    expect(unlockAchievements(s, 'd', null).map((a) => a.id)).toEqual(['km5', 'team']);
  });
  it('без камеры упражнения не попадают в общую статистику', () => {
    const r = { ...emptyStats(), jumps: 3, squats: 4, steps: 5, time: 60, dist: 100.9, coins: 8 };
    expect(addTotals(defaults().totals, r, false)).toMatchObject({ jumps: 0, squats: 0, steps: 0, time: 0, dist: 100, coins: 8 });
    expect(addTotals(defaults().totals, r, true)).toMatchObject({ jumps: 3, squats: 4, steps: 5, time: 60 });
  });
});
