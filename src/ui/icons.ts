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
export const worldSVG = (w: WorldDef) => `<svg viewBox="0 0 200 96" preserveAspectRatio="none"><defs><linearGradient id="g${w.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${w.skyTop}"/><stop offset="1" stop-color="${w.skyBot}"/></linearGradient></defs><rect width="200" height="96" fill="url(#g${w.id})"/>${w.theme ? themeSVG(w.theme) : w.decor === 'city' ? citySVG(!!w.night) : w.decor === 'snow' ? '<path d="M0 62l30-34 22 22 30-36 34 40 26-24 30 30 28-20v56H0z" fill="#8299b8"/><path d="M82 14l12 14-6-2-6 5-6-4-6 1zM30 28l9 10-5-1-4 3-4-3-5 2z" fill="#fff"/>' : '<path d="M0 60h24l6-18h40l6 18h40l4-12h30l4 12h46v36H0z" fill="#c97b62"/>'}<rect y="62" width="200" height="34" fill="${w.ground}"/><path d="M80 96l14-34h12l14 34z" fill="${w.asphalt}"/></svg>`;

function citySVG(night: boolean): string {
  const houses = [[0, 22, '#ff8a5c'], [30, 34, '#4fc3c7'], [58, 16, '#ffd166'], [122, 28, '#f78fb3'], [150, 14, '#8ecb6b'], [178, 30, '#7fa8f5']] as const;
  return '<path d="M40 62l30-40 18 20 16-26 34 46z" fill="' + (night ? '#4b4a8c' : '#8fb0da') + '"/>' + houses.map(([x, y, c]) => `<rect x="${x}" y="${y}" width="26" height="${64 - y}" fill="${c}"/>` + [0, 1, 2].map((r) => `<path d="M${x + 5} ${y + 6 + r * 10}h6v5h-6zM${x + 15} ${y + 6 + r * 10}h6v5h-6z" fill="${night ? '#ffe08a' : '#eaf7ff'}"/>`).join('')).join('');
}

/** Значок города мира для магазина: его главное здание */
function themeSVG(t: string): string {
  switch (t) {
    case 'nyc': return '<path d="M0 62V40h16v-8h14v30h10V28h12v34h10V18h6V4h2v14h6v44h12V36h16v26h12V30h14v32h12V44h18v18z" fill="#7f8ea3"/><path d="M128 64l3-6h22l3 6z" fill="#ffc61a"/>';
    case 'tokyo': return '<path d="M0 62l40-30 26 20 30-26 40 36z" fill="#5a4580"/><path d="M118 62l12-48h4l12 48h-6l-8-34-8 34z" fill="#e8442a"/><path d="M124 40h16v4h-16zM127 26h10v3h-10z" fill="#f4f1ea"/><rect x="20" y="34" width="10" height="28" fill="#ff3fa4"/><rect x="40" y="40" width="8" height="22" fill="#3fe0ff"/>';
    case 'paris': return '<path d="M86 62l10-26 3-24 1-10 1 10 3 24 10 26h-6c-2-8-5-12-8-12s-6 4-8 12z" fill="#7a5a3c"/><path d="M0 62V44h22v18zM150 62V46h50v16z" fill="#e9dcc0"/><path d="M0 44l11-6 11 6zM150 46l25-8 25 8z" fill="#5f6e82"/>';
    case 'astana': return '<rect x="20" y="22" width="14" height="40" fill="#3aa6d8"/><path d="M20 22l7-8 7 8z" fill="#e5b53a"/><rect x="150" y="30" width="16" height="32" fill="#2f8fd0"/><path d="M98 62l2-30h4l2 30z" fill="#f4f6f8"/><path d="M96 32l6-8 6 8" stroke="#f4f6f8" stroke-width="2" fill="none"/><circle cx="102" cy="20" r="7" fill="#f2c14e"/>';
    default: return '<path d="M0 62l36-34 30 26 34-30 40 38z" fill="#9db3cc"/><rect x="82" y="30" width="24" height="32" fill="#d9b98a"/><path d="M88 62V44a6 6 0 0 1 12 0v18z" fill="#1b4f8a"/><path d="M106 40a14 14 0 0 1 28 0z" fill="#1fa7b8"/><rect x="106" y="40" width="28" height="22" fill="#d9b98a"/><rect x="74" y="22" width="5" height="40" fill="#d9b98a"/>';
  }
}
