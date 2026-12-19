import type { Character } from './characters';

/** SVG-портрет для меню и интерфейса забега */
export function avatarSVG(c: Character): string {
  if (c.robot) return `<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="${c.bg}"/><path d="M8 66c2-14 12-20 24-20s22 6 24 20z" fill="${c.top}"/><rect x="18" y="14" width="28" height="26" rx="7" fill="#9aa7b0"/><rect x="21" y="22" width="22" height="8" rx="4" fill="#1b2a33"/><circle cx="27" cy="26" r="2.4" fill="${c.accCol}"/><circle cx="37" cy="26" r="2.4" fill="${c.accCol}"/><path d="M32 14V6" stroke="#6d7b85" stroke-width="2.5"/><circle cx="32" cy="6" r="3.4" fill="${c.accCol}"/></svg>`;
  const h = c.hair, sk = c.skin;
  const hairs: Record<string, string> = {
    pony: `<path d="M18 28a14 14 0 0 1 28 0c-5-6-10-8-14-8s-9 2-14 8z" fill="${h}"/><path d="M44 18c8 2 9 12 6 20-2-6-4-10-8-12z" fill="${h}"/>`,
    short: `<path d="M18 27a14 14 0 0 1 28 0c-4-4-9-6-14-6s-10 2-14 6z" fill="${h}"/>`,
    puffs: `<circle cx="19" cy="15" r="8" fill="${h}"/><circle cx="45" cy="15" r="8" fill="${h}"/><path d="M18 27a14 14 0 0 1 28 0c-4-5-9-7-14-7s-10 2-14 7z" fill="${h}"/>`,
    mohawk: `<path d="M28 6h8l1 14h-10z" fill="${h}"/>`,
    braids: `<path d="M18 28a14 14 0 0 1 28 0c-5-6-10-8-14-8s-9 2-14 8z" fill="${h}"/><path d="M18 30q-5 12-2 26M46 30q5 12 2 26" fill="none" stroke="${h}" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="3 4.5"/><path d="M18 30q-5 12-2 26M46 30q5 12 2 26" fill="none" stroke="${h}" stroke-width="3.6" stroke-linecap="round"/><circle cx="16" cy="57" r="3" fill="#ffc83d"/><circle cx="48" cy="57" r="3" fill="#ffc83d"/>`,
    bob: `<path d="M17 31a15 15 0 0 1 30 0v10h-5v-11c-3-5-6-8-10-8s-7 3-10 8v11h-5z" fill="${h}"/>`
  };
  const accs: Record<string, string> = {
    band: `<rect x="18" y="19" width="28" height="4.5" rx="2" fill="${c.accCol}"/>`,
    cap: `<path d="M18 24a14 12 0 0 1 28 0z" fill="${c.accCol}"/><rect x="14" y="22" width="22" height="4" rx="2" fill="${c.accCol}"/>`,
    phones: `<path d="M16 30a16 16 0 0 1 32 0" fill="none" stroke="${c.accCol}" stroke-width="3"/><rect x="13" y="26" width="6" height="10" rx="3" fill="${c.accCol}"/><rect x="45" y="26" width="6" height="10" rx="3" fill="${c.accCol}"/>`,
    glasses: `<circle cx="27" cy="29" r="4.2" fill="none" stroke="${c.accCol}" stroke-width="1.8"/><circle cx="37" cy="29" r="4.2" fill="none" stroke="${c.accCol}" stroke-width="1.8"/><path d="M31.2 29h1.6" stroke="${c.accCol}" stroke-width="1.8"/>`,
    taqiya: `<path d="M28 12q-3-7 0-10 3 3 2 10zM36 12q3-7 0-10-3 3-2 10zM30.500 11q0-8 1.500-11 1.500 3 1.500 11z" fill="#fff8ef" stroke="#8a6a4a" stroke-width=".8"/><path d="M19 22l2-9q11-5 22 0l2 9q-13-5-26 0z" fill="${c.accCol}"/><path d="M18.500 23q13.500-6 27 0" fill="none" stroke="#ffc83d" stroke-width="3"/><circle cx="26" cy="15.500" r="1.400" fill="#ffc83d"/><circle cx="32" cy="14.500" r="1.800" fill="#ffc83d"/><circle cx="38" cy="15.500" r="1.400" fill="#ffc83d"/>`,
    qalpaq: `<path d="M20 20L29 3q3-2 6 0l9 17z" fill="${c.accCol}"/><path d="M32 2v17M25 19l5-16M39 19L34 3" stroke="#23335c" stroke-width="1.300" fill="none"/><path d="M13 17q19 7 38 0l-4 8q-15 4-30 0z" fill="#23335c"/><path d="M13 17q19 7 38 0" fill="none" stroke="#ffc83d" stroke-width="2"/>`,
    backpack: `<path d="M19 50l3 14M45 50l-3 14" stroke="${c.accCol}" stroke-width="5"/>`
  };
  const outfit: Record<string, string> = {
    tank: '<path d="M14 56q18-7 36 0" fill="none" stroke="#fff8ef" stroke-width="3"/>',
    jersey: '<text x="32" y="62" text-anchor="middle" font-family="Rubik Variable,system-ui" font-weight="900" font-size="12" fill="#fff8ef">7</text>',
    hoodie: '<path d="M20 49q12 10 24 0" fill="none" stroke="#e0a92b" stroke-width="5"/>',
    tee: '<path d="M11 58q21-6 42 0" fill="none" stroke="#ffc83d" stroke-width="3"/>',
    kamzol: '<path d="M24 48l8 9 8-9" fill="#fff3df"/><path d="M23 48l9 16 9-16" fill="none" stroke="#ffc83d" stroke-width="3"/>',
    shapan: '<path d="M22 48l10 16 10-16" fill="none" stroke="#ffc83d" stroke-width="4"/><path d="M15 60q-1-6 4-6t4 5M49 60q1-6-4-6t-4 5" fill="none" stroke="#ffc83d" stroke-width="2" stroke-linecap="round"/>',
    skirt: `<path d="M14 55q18-7 36 0M11 61q21-7 42 0" fill="none" stroke="${c.bottom}" stroke-width="2.6"/>`
  };
  const hair = hairs[c.style ?? ''] ?? '', acc = accs[c.acc] ?? '';
  return `<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="${c.bg}"/><path d="M8 66c2-14 12-20 24-20s22 6 24 20z" fill="${c.top}"/>${outfit[c.outfit] ?? ''}<rect x="28" y="38" width="8" height="9" fill="${sk}"/><circle cx="32" cy="29" r="14" fill="${sk}"/>${hair}<circle cx="27" cy="30" r="1.9" fill="#2a1e2e"/><circle cx="37" cy="30" r="1.9" fill="#2a1e2e"/><path d="M28 36q4 3 8 0" fill="none" stroke="#2a1e2e" stroke-width="1.6" stroke-linecap="round"/>${acc}</svg>`;
}
