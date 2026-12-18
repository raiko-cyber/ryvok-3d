export interface WorldDef {
  id: string; name: string; price: number;
  skyTop: string; skyBot: string; fog: string;
  ground: string; speck: string[]; asphalt: string;
  hills: [string, string]; hemi: [string, string]; sun: number; ambient: number;
  decor: 'desert' | 'snow';
}

export const WORLDS: readonly WorldDef[] = [
  { id: 'canyon', name: 'Каньон', price: 0, skyTop: '#55c0dc', skyBot: '#ffe6bd', fog: '#f8dfb6', ground: '#e9b878', speck: ['#d9a35f', '#f3cd93', '#c98c4c'], asphalt: '#3f3a46', hills: ['#e3ad92', '#c97b62'], hemi: ['#cdeeff', '#e0a670'], sun: 0.92, ambient: 0.62, decor: 'desert' },
  { id: 'snow', name: 'Снежный перевал', price: 1000, skyTop: '#6f9fd8', skyBot: '#eef4fb', fog: '#e8eff8', ground: '#f3f7fb', speck: ['#dfe8f2', '#ffffff', '#cdd9e6'], asphalt: '#45464f', hills: ['#b9c9dc', '#8299b8'], hemi: ['#e6f0ff', '#b9c6d6'], sun: 0.72, ambient: 0.5, decor: 'snow' },
];
export const worldById = (id: string): WorldDef => WORLDS.find((w) => w.id === id) ?? WORLDS[0]!;
