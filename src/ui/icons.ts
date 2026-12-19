import type { PowerKind } from '../game/spawner';
import type { WorldDef } from '../world/worlds';

export const COIN = '<svg class="coin" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffc83d" stroke="#c98a12" stroke-width="2.4"/><path d="M12 7.5v9" stroke="#c98a12" stroke-width="2.6" stroke-linecap="round"/></svg>';
export const LOCK = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M7 10V8a5 5 0 0 1 10 0v2h1v11H6V10zm2 0h6V8a3 3 0 0 0-6 0z"/></svg>';
export const heartSVG = (f: boolean) => `<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.2 0 3.8 1.3 5.3 3.2 1.5-1.9 3.1-3.2 5.3-3.2 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" fill="${f ? '#ff4d5e' : 'rgba(42,30,46,.45)'}" stroke="#fff" stroke-width="1.6"/></svg>`;
export function medalSVG(on: boolean): string {
  const c = on ? '#ffc83d' : '#d9cbbb', d = on ? '#c98a12' : '#b5a797';
  return `<svg viewBox="0 0 40 40"><path d="M12 2h6l3 10h-6zM28 2h-6l-3 10h6z" fill="${on ? '#ff5a36' : '#cfc2b3'}"/><circle cx="20" cy="25" r="12" fill="${c}" stroke="${d}" stroke-width="2.5"/><path d="M20 18l2.1 4.3 4.7.7-3.4 3.3.8 4.7-4.2-2.2-4.2 2.2.8-4.7-3.4-3.3 4.7-.7z" fill="${on ? '#fff8ef' : '#efe6da'}"/></svg>`;
}
export const POWER_ICON: Record<PowerKind, string> = {
  magnet: '<svg viewBox="0 0 40 40"><path d="M10 8v12a10 10 0 0 0 20 0V8h-7v12a3 3 0 0 1-6 0V8z" fill="#e63946"/><path d="M10 8h7v5h-7zM23 8h7v5h-7z" fill="#d9dee3"/></svg>',
  shield: '<svg viewBox="0 0 40 40"><path d="M20 4l13 5v9c0 9-6 15-13 18C13 33 7 27 7 18V9z" fill="#3d8bfd"/><path d="M20 9l8 3v6c0 6-4 10-8 12z" fill="#9cc7ff"/></svg>',
  x2: '<svg viewBox="0 0 40 40"><rect x="4" y="6" width="32" height="28" rx="8" fill="#1f9d55"/><text x="20" y="27" text-anchor="middle" font-family="Rubik Variable,system-ui" font-weight="900" font-size="17" fill="#fff">×2</text></svg>'
};
export const worldSVG = (w: WorldDef) => `<svg viewBox="0 0 200 96" preserveAspectRatio="none"><defs><linearGradient id="g${w.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${w.skyTop}"/><stop offset="1" stop-color="${w.skyBot}"/></linearGradient></defs><rect width="200" height="96" fill="url(#g${w.id})"/>${w.decor === 'city' ? citySVG(!!w.night) : w.decor === 'snow' ? '<path d="M0 62l30-34 22 22 30-36 34 40 26-24 30 30 28-20v56H0z" fill="#8299b8"/><path d="M82 14l12 14-6-2-6 5-6-4-6 1zM30 28l9 10-5-1-4 3-4-3-5 2z" fill="#fff"/>' : '<path d="M0 60h24l6-18h40l6 18h40l4-12h30l4 12h46v36H0z" fill="#c97b62"/>'}<rect y="62" width="200" height="34" fill="${w.ground}"/><path d="M80 96l14-34h12l14 34z" fill="${w.asphalt}"/></svg>`;

function citySVG(night: boolean): string {
  const houses = [[0, 22, '#ff8a5c'], [30, 34, '#4fc3c7'], [58, 16, '#ffd166'], [122, 28, '#f78fb3'], [150, 14, '#8ecb6b'], [178, 30, '#7fa8f5']] as const;
  return '<path d="M40 62l30-40 18 20 16-26 34 46z" fill="' + (night ? '#4b4a8c' : '#8fb0da') + '"/>' + houses.map(([x, y, c]) => `<rect x="${x}" y="${y}" width="26" height="${64 - y}" fill="${c}"/>` + [0, 1, 2].map((r) => `<path d="M${x + 5} ${y + 6 + r * 10}h6v5h-6zM${x + 15} ${y + 6 + r * 10}h6v5h-6z" fill="${night ? '#ffe08a' : '#eaf7ff'}"/>`).join('')).join('');
}
