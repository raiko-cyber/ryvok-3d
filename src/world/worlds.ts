import { mixHex } from '../util';
import type { Theme } from './cities';

export interface WorldDef {
  id: string; name: string; price: number;
  skyTop: string; skyBot: string; fog: string;
  ground: string; speck: string[]; asphalt: string;
  hills: [string, string]; hemi: [string, string]; sun: number; ambient: number;
  decor: 'desert' | 'snow' | 'city';
  /** Ночь: горят окна и фонари */
  night?: boolean;
  /** Город мира: свои дома и знаменитые здания */
  theme?: Theme;
  /** Что на горизонте: горы (по умолчанию) или силуэт города */
  horizon?: 'peaks' | 'skyline';
  /** Погода: дождь делает асфальт мокрым и блестящим */
  weather?: 'rain';
}

export const WORLDS: readonly WorldDef[] = [
  { id: 'city', name: 'Южный город', price: 0, skyTop: '#2f9df0', skyBot: '#c9efff', fog: '#cfeefa', ground: '#86cf62', speck: ['#75bf52', '#9add74', '#6bb24b'], asphalt: '#a08d7c', hills: ['#9dbbe0', '#6f94c4'], hemi: ['#e2f4ff', '#b9c79a'], sun: 0.95, ambient: 0.66, decor: 'city' },
  { id: 'night', name: 'Ночной город', price: 600, skyTop: '#141a46', skyBot: '#8a4f93', fog: '#563f7c', ground: '#2f5a55', speck: ['#28504c', '#386761', '#234844'], asphalt: '#5d5468', hills: ['#5f5a9a', '#3d3d7a'], hemi: ['#a9a6ff', '#4d3d6b'], sun: 0.42, ambient: 0.5, decor: 'city', night: true },
  { id: 'nyc', name: 'Нью-Йорк', price: 0, skyTop: '#5f9fd8', skyBot: '#e6edf4', fog: '#dde4ec', ground: '#a3a39f', speck: ['#8f8f8b', '#b5b5b0', '#9a9a95'], asphalt: '#8a8178', hills: ['#aab6c6', '#8896aa'], hemi: ['#e6eefc', '#a5a49c'], sun: 0.92, ambient: 0.62, decor: 'city', theme: 'nyc', horizon: 'skyline' },
  { id: 'tokyo', name: 'Токио', price: 0, skyTop: '#1d1446', skyBot: '#d4607e', fog: '#6e3f70', ground: '#3b3f55', speck: ['#33374b', '#454a63', '#2c3043'], asphalt: '#5f5664', hills: ['#6f5490', '#4c3c72'], hemi: ['#c9a8ff', '#4a3b5e'], sun: 0.45, ambient: 0.55, decor: 'city', night: true, theme: 'tokyo', weather: 'rain' },
  { id: 'paris', name: 'Париж', price: 0, skyTop: '#76abe2', skyBot: '#fde6cc', fog: '#f2e1cd', ground: '#cdbb9b', speck: ['#bba886', '#d9c8a8', '#c2ae8c'], asphalt: '#9c8f84', hills: ['#c9b8c6', '#a893a8'], hemi: ['#fff0dc', '#b8a07a'], sun: 1, ambient: 0.6, decor: 'city', theme: 'paris', horizon: 'skyline' },
  { id: 'astana', name: 'Астана', price: 0, skyTop: '#2a7fe0', skyBot: '#d6ecff', fog: '#dcebf7', ground: '#cfd6bf', speck: ['#bfc7ad', '#d9dfca', '#c5cdb4'], asphalt: '#9b948c', hills: ['#b6c6dc', '#93a8c6'], hemi: ['#e3f0ff', '#c9c3a2'], sun: 0.95, ambient: 0.6, decor: 'city', theme: 'astana', horizon: 'skyline' },
  { id: 'shymkent', name: 'Шымкент', price: 0, skyTop: '#3aa0ea', skyBot: '#fff0cf', fog: '#f4ecd6', ground: '#8cc65a', speck: ['#7bb84b', '#9bd468', '#6fae42'], asphalt: '#a6917a', hills: ['#a9c0d8', '#7f9cbf'], hemi: ['#e8f6ff', '#b9c78f'], sun: 1, ambient: 0.62, decor: 'city', theme: 'shymkent' },
  { id: 'canyon', name: 'Каньон', price: 0, skyTop: '#55c0dc', skyBot: '#ffe6bd', fog: '#f8dfb6', ground: '#e9b878', speck: ['#d9a35f', '#f3cd93', '#c98c4c'], asphalt: '#3f3a46', hills: ['#e3ad92', '#c97b62'], hemi: ['#cdeeff', '#e0a670'], sun: 0.92, ambient: 0.62, decor: 'desert' },
  { id: 'snow', name: 'Снежный перевал', price: 1000, skyTop: '#6f9fd8', skyBot: '#eef4fb', fog: '#e8eff8', ground: '#f3f7fb', speck: ['#dfe8f2', '#ffffff', '#cdd9e6'], asphalt: '#45464f', hills: ['#b9c9dc', '#8299b8'], hemi: ['#e6f0ff', '#b9c6d6'], sun: 0.72, ambient: 0.5, decor: 'snow' },
];
export const worldById = (id: string): WorldDef => WORLDS.find((w) => w.id === id) ?? WORLDS[0]!;

/** Тот же мир ночью: тёмное небо, горят окна и фонари */
export function nightOf(W: WorldDef): WorldDef {
  if (W.night) return W;
  return {
    ...W, night: true,
    skyTop: '#101a42', skyBot: mixHex(W.skyBot, '#6b3f7a', 0.72), fog: mixHex(W.fog, '#2b2a4c', 0.75),
    ground: mixHex(W.ground, '#1c2030', 0.55), speck: W.speck.map((c) => mixHex(c, '#1c2030', 0.55)),
    asphalt: mixHex(W.asphalt, '#2a2836', 0.4),
    hills: [mixHex(W.hills[0], '#2a2c55', 0.6), mixHex(W.hills[1], '#1e2048', 0.65)],
    hemi: ['#9fa6ff', '#3d3558'], sun: 0.4, ambient: 0.45,
  };
}
