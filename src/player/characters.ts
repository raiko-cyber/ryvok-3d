export type HairStyle = 'pony' | 'short' | 'puffs' | 'mohawk' | 'bob' | 'braids';
export type Outfit = 'tank' | 'jersey' | 'hoodie' | 'tee' | 'skirt' | 'metal' | 'kamzol' | 'shapan';
export type Accessory = 'band' | 'cap' | 'phones' | 'backpack' | 'glasses' | 'antenna' | 'taqiya' | 'qalpaq';

export interface Character {
  id: string; name: string; price: number; desc: string;
  robot?: boolean; shorts?: boolean;
  skin: string; hair: string; style: HairStyle | null; outfit: Outfit;
  top: string; bottom: string; shoes: string;
  acc: Accessory; accCol: string;
  /** Фон аватарки */
  bg: string;
}

export const CHARS: readonly Character[] = [
  { id: 'aya', name: 'Ая', price: 0, desc: 'Бегает по утрам и всегда успевает к первому уроку.', skin: '#e8b38f', hair: '#2b1b17', style: 'pony', outfit: 'tank', top: '#ff5a36', bottom: '#13877f', shorts: true, shoes: '#f4f1ea', acc: 'band', accCol: '#ffc83d', bg: '#ffe2b3' },
  { id: 'aisulu', name: 'Айсулу', price: 0, desc: 'Танцует на Наурызе и бежит легко, как ветер в степи.', skin: '#efc19c', hair: '#1d1412', style: 'braids', outfit: 'kamzol', top: '#c2183f', bottom: '#fff3df', shoes: '#8f1230', acc: 'taqiya', accCol: '#c2183f', bg: '#ffd7c9' },
  { id: 'erlan', name: 'Ерлан', price: 0, desc: 'Надел дедушкин шапан — и никто не может его догнать.', skin: '#d9a07a', hair: '#1a1414', style: 'short', outfit: 'shapan', top: '#1769b5', bottom: '#2b2740', shoes: '#4a2c1a', acc: 'qalpaq', accCol: '#fff8ef', bg: '#cdeaf7' },
  { id: 'timur', name: 'Тимур', price: 250, desc: 'Капитан школьной команды по баскетболу.', skin: '#c98b62', hair: '#1a1414', style: 'short', outfit: 'jersey', top: '#2f6fd8', bottom: '#2a2a33', shoes: '#ff5a36', acc: 'cap', accCol: '#ffc83d', bg: '#cfe3ff' },
  { id: 'zara', name: 'Зара', price: 500, desc: 'Танцует под музыку, даже когда её никто не слышит.', skin: '#8d5a3b', hair: '#24160f', style: 'puffs', outfit: 'hoodie', top: '#ffc83d', bottom: '#ff7a59', shorts: true, shoes: '#ffffff', acc: 'phones', accCol: '#2a1e2e', bg: '#fff0b8' },
  { id: 'max', name: 'Макс', price: 800, desc: 'Скейтер. Падает часто, сдаётся никогда.', skin: '#f0c8a8', hair: '#d9a441', style: 'mohawk', outfit: 'tee', top: '#1f9d55', bottom: '#38343d', shoes: '#e63946', acc: 'backpack', accCol: '#e63946', bg: '#d4f2df' },
  { id: 'lina', name: 'Лина', price: 1200, desc: 'Чемпионка района по прыжкам в длину.', skin: '#f3d1b5', hair: '#b5332a', style: 'bob', outfit: 'skirt', top: '#ffffff', bottom: '#e63946', shorts: true, shoes: '#2a1e2e', acc: 'glasses', accCol: '#2a1e2e', bg: '#ffd9d6' },
  { id: 'bo', name: 'Робо-Бо', price: 2000, desc: 'Робот-тренер. Считает приседания точнее всех.', robot: true, skin: '#9aa7b0', hair: '#6d7b85', style: null, outfit: 'metal', top: '#b8c4cc', bottom: '#6d7b85', shoes: '#3a434a', acc: 'antenna', accCol: '#38e0ff', bg: '#d8f6ff' },
];
export const charById = (id: string): Character => CHARS.find((c) => c.id === id) ?? CHARS[0]!;
