import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KK } from '../src/i18n/kk';
import { CHARS } from '../src/player/characters';
import { ACHIEVEMENTS } from '../src/save/achievements';
import { MISSIONS } from '../src/save/missions';
import { defaults, sanitize } from '../src/save/store';
import { ROUTES } from '../src/world/routes';
import { WORLDS } from '../src/world/worlds';

const CYR = /[А-Яа-яЁё]/;
const missing = (list: (string | undefined)[]) => [...new Set(list.filter((s): s is string => !!s && CYR.test(s) && !(s in KK)))];
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : f.name.endsWith('.ts') ? [join(dir, f.name)] : []));

describe('казахский перевод', () => {
  it('переведены персонажи, миры, задания, достижения и маршруты', () => {
    expect(missing([
      ...CHARS.flatMap((c) => [c.name, c.desc]), ...WORLDS.map((w) => w.name), ...MISSIONS.map((m) => m.text), ...ACHIEVEMENTS.flatMap((a) => [a.name, a.desc]),
      ...Object.values(ROUTES).flatMap((r) => [r.title, r.from, r.to, r.finishFact, ...r.stops.flatMap((s) => [s.name, s.fact])]),
    ])).toEqual([]);
  });
  it('переведена страница', () => {
    const html = readFileSync('index.html', 'utf8').replace(/<!--[^]*?-->/g, '').split('<body>')[1]!;
    const own = ['Рывок', 'Қаз', 'Рус', 'Қазақша', 'Русский', 'Қазақша / Русский']; // название игры и языков не переводим
    const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]!.trim());
    expect(missing(texts).filter((t) => !own.includes(t))).toEqual([]);
  });
  it('переведены все строки в коде интерфейса', () => {
    const src = ['ui/ui.ts', 'game/app.ts', 'game/spawner.ts', 'game/balance.ts', 'pose/camera.ts', 'main.ts'].map((f) => readFileSync('src/' + f, 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '')).join('\n');
    const service = ['×2 7 Рывок'];
    expect(missing([...src.matchAll(/'([^'\n]*)'/g)].map((m) => m[1])).filter((t) => !service.includes(t))).toEqual([]);
    expect([...src.matchAll(/`[^`]*`/g)].map((m) => m[0].replace(/'[^'\n]*'/g, '')).filter((t) => CYR.test(t))).toEqual([]); // русский текст не склеиваем в шаблонах
  });
  it('в переводе те же подстановки, что и в оригинале', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    expect(Object.entries(KK).filter(([ru, kk]) => vars(ru) !== vars(kk) || !kk.trim())).toEqual([]);
  });
  it('нет лишних ключей', () => {
    const all = files('src').filter((f) => !f.endsWith('kk.ts')).map((f) => readFileSync(f, 'utf8')).join('\n') + readFileSync('index.html', 'utf8');
    expect(Object.keys(KK).filter((k) => !all.includes(k))).toEqual([]);
  });
  it('язык сохраняется, мусор превращается в русский', () => {
    expect(defaults().lang).toBe('ru');
    expect(sanitize({ lang: 'kk' }).lang).toBe('kk');
    expect(sanitize({ lang: 'xx' }).lang).toBe('ru');
  });
});

describe('бесплатные персонажи', () => {
  it('есть и у старых сохранений', () => {
    const free = CHARS.filter((c) => c.price === 0).map((c) => c.id);
    expect(free).toEqual(['aya', 'aisulu', 'erlan']);
    expect(sanitize({ owned: ['aya', 'zara'] }).owned).toEqual(expect.arrayContaining([...free, 'zara']));
  });
});
