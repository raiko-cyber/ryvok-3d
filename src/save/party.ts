import type { KeyValue } from './store';

/** Один ход в режиме «По очереди» */
export interface Turn { n: number; char: string; score: number; jumps: number; squats: number; steps: number }
export const PARTY_KEY = 'ryvok3d-party';
export const PARTY_SECONDS = 60;

/** Таблица мероприятия: живёт один день, с личным прогрессом не смешивается. */
export class PartyTable {
  turns: Turn[] = [];
  constructor(private storage: KeyValue | null, private day: string) {
    try {
      const d = JSON.parse(storage?.getItem(PARTY_KEY) ?? 'null') as { day?: string; turns?: Turn[] } | null;
      if (d?.day === day && Array.isArray(d.turns)) this.turns = d.turns.filter((t) => Number.isFinite(t?.n) && Number.isFinite(t?.score));
    } catch { /* битые данные — начинаем пустую таблицу */ }
  }
  get nextNumber() { return this.turns.reduce((m, t) => Math.max(m, t.n), 0) + 1; }
  get ranking() { return [...this.turns].sort((a, b) => b.score - a.score || a.n - b.n); }
  /** Записывает ход и возвращает занятое место */
  add(t: Turn): number { this.turns.push(t); this.save(); return this.ranking.indexOf(t) + 1; }
  clear() { this.turns = []; this.save(); }
  private save() { try { this.storage?.setItem(PARTY_KEY, JSON.stringify({ day: this.day, turns: this.turns })); } catch { /* хранилище недоступно */ } }
}
