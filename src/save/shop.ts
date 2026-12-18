import type { Character } from '../player/characters';
import type { WorldDef } from '../world/worlds';
import type { SaveData } from './store';

/** Покупает (если ещё не куплено) и выбирает. false — не хватило монет. */
export function takeCharacter(s: SaveData, c: Character): { ok: boolean; bought: boolean } {
  return take(s, c, s.owned, () => { s.char = c.id; });
}
export function takeWorld(s: SaveData, w: WorldDef): { ok: boolean; bought: boolean } {
  return take(s, w, s.worlds, () => { s.world = w.id; });
}
function take(s: SaveData, item: { id: string; price: number }, owned: string[], select: () => void) {
  const bought = !owned.includes(item.id);
  if (bought) {
    if (s.coins < item.price) return { ok: false, bought: false };
    s.coins -= item.price;
    owned.push(item.id);
  }
  select();
  return { ok: true, bought };
}
