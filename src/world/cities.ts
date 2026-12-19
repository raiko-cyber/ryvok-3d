import * as THREE from 'three';
import { pick, rnd } from '../util';
import type { KindDef } from './decor';
import { leafy } from './materials';
import { SURF } from './surfaces';

/**
 * Города мира. Каждый собран из простых фигур: свои дома вдоль улицы,
 * дальний ряд высоток, знаменитые здания на горизонте и мелочи на тротуаре.
 * Дом стоит фасадом к +X, как и остальные постройки (см. decor.ts).
 */
export type Theme = 'nyc' | 'tokyo' | 'paris' | 'astana' | 'shymkent';

type Add = (g: THREE.BufferGeometry, c: string, glow?: number, surf?: number) => void;
type Box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, glow?: number, surf?: number) => void;
/** Всё, что нужно строителю: куда класть детали, ночь ли сейчас, номер дома (для разнообразия)
 *  и поверхность по умолчанию s (SURF), которую можно переключать перед серией деталей */
export interface Kit { add: Add; box: Box; night: boolean; n: number; s: number }

const row = (kind: string, count: number, variants: number, near: number): KindDef => ({ kind, count, variants, near, far: near, scale: [1, 1], row: true });

export const CITY_KINDS: Record<Theme, KindDef[]> = {
  nyc: [
    row('brick', 24, 4, 8.4), row('glass', 12, 3, 21),
    row('lamp', 14, 1, 0.75), row('taxi', 10, 1, 3.2), row('hydrant', 8, 1, 1.2), row('tree', 12, 2, 2.5),
  ],
  tokyo: [
    row('tshop', 24, 4, 8.4), row('glass', 10, 2, 21),
    row('lantern', 16, 1, 0.8), row('sakura', 20, 2, 2.6), row('vending', 8, 1, 3.4),
  ],
  paris: [
    row('haus', 24, 4, 8.4),
    row('lamp', 14, 1, 0.75), row('tree', 24, 2, 2.5), row('cafe', 8, 1, 3.3), row('bench', 10, 1, 1.5),
  ],
  astana: [
    row('amod', 24, 4, 8.4), row('aglass', 12, 3, 21),
    row('lamp', 14, 1, 0.75), row('tree', 16, 2, 2.5), row('yurt', 4, 1, 3.1),
  ],
  shymkent: [
    row('sbuild', 24, 4, 8.4),
    row('chinar', 18, 2, 2.6), row('stall', 8, 1, 3.4), row('lamp', 12, 1, 0.75),
    { kind: 'tulips', count: 20, variants: 2, near: 1.1, far: 3.4, scale: [0.8, 1.2] },
  ],
};

/**
 * Знаменитые здания стоят на горизонте в конце улицы, как если смотреть вдоль проспекта.
 * Вблизи их закрывали бы ряды домов, поэтому они неподвижны и видны всегда.
 */
export const LANDMARKS: Record<Theme, { kind: string; x: number; z: number; s: number; ry: number }[]> = {
  nyc: [{ kind: 'deco', x: -30, z: -175, s: 1.35, ry: 0.4 }, { kind: 'glass', x: 34, z: -185, s: 2.2, ry: Math.PI }],
  tokyo: [{ kind: 'ttower', x: 27, z: -170, s: 1.45, ry: 0.3 }, { kind: 'pagoda', x: -24, z: -150, s: 1.6, ry: 0.5 }],
  paris: [{ kind: 'eiffel', x: 24, z: -165, s: 1.7, ry: 0.35 }],
  astana: [{ kind: 'baiterek', x: -21, z: -160, s: 1.7, ry: 0 }, { kind: 'khan', x: 36, z: -190, s: 1.3, ry: 0.6 }],
  shymkent: [{ kind: 'dome', x: 25, z: -160, s: 1.5, ry: Math.PI * 0.8 }],
};

/** Большие постройки: тень от них за пределами карты теней, считать её незачем */
export const BIG = new Set(['brick', 'glass', 'deco', 'tshop', 'ttower', 'pagoda', 'haus', 'eiffel', 'amod', 'aglass', 'baiterek', 'khan', 'sbuild', 'dome']);

const WARM = ['#ffd98a', '#ffc46b', '#fff0c2'];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);

/** Брус между двумя точками */
function beam(k: Kit, a: THREE.Vector3, b: THREE.Vector3, r: number, c: string, glow = 1, seg = 6) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg).translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  k.add(g.translate(a.x, a.y, a.z), c, glow);
}
/** Прямоугольная усечённая пирамида: низ a×b (полуразмеры), верх в t раз меньше */
const frustum = (a: number, b: number, t: number, h: number) =>
  new THREE.CylinderGeometry(t, 1, h, 4, 1).rotateY(Math.PI / 4).scale(a * Math.SQRT2, 1, b * Math.SQRT2);

/** Сетка окон на фасаде +X */
function windows(k: Kit, x: number, y0: number, rows: number, fh: number, cols: number, span: number, ww: number, wh: number, glass: string, frame?: string, litChance = 0.6, z0 = 0) {
  for (let f = 0; f < rows; f++) {
    const y = y0 + f * fh + fh / 2;
    for (let c = 0; c < cols; c++) {
      const z = z0 + (c - (cols - 1) / 2) * (span / cols);
      if (frame) k.add(new THREE.PlaneGeometry(ww + 0.2, wh + 0.2).rotateY(Math.PI / 2).translate(x + 0.01, y, z), frame);
      const on = k.night && Math.random() < litChance;
      k.add(new THREE.PlaneGeometry(ww, wh).rotateY(Math.PI / 2).translate(x + 0.03, y, z), on ? pick(WARM) : glass, on ? 3.2 : 1, on ? SURF.paint : SURF.glass);
      if (frame) {
        // подоконник, перемычка и откосы: стекло оказывается в глубине стены
        const t = frame;
        k.box(0.26, 0.08, ww + 0.34, x + 0.13, y - wh / 2 - 0.07, z, t, 1, SURF.paint);
        k.box(0.12, 0.1, ww + 0.24, x + 0.06, y + wh / 2 + 0.08, z, t, 1, SURF.paint);
        for (const sd of [-1, 1]) k.box(0.13, wh + 0.08, 0.07, x + 0.065, y, z + sd * (ww / 2 + 0.035), t, 1, SURF.paint);
      }
    }
  }
}

// ---------- Нью-Йорк ----------
function brick(k: Kit) {
  const wall = ['#9c4a32', '#86412d', '#b0603f', '#7a4b3c'][k.n % 4]!, w = 6, len = 10.6, floors = 4 + (k.n % 3), fh = 1.6, base = 0.8, h = base + floors * fh;
  k.box(w, h, len, 0, h / 2, 0, wall, 1, SURF.brick);
  k.box(w + 0.35, 0.4, len + 0.35, 0, h + 0.1, 0, '#d8cfc0', 1, SURF.stone);
  k.box(1, 0.8, 1.8, w / 2 + 0.5, 0.4, 3, '#b9b0a3');
  k.add(new THREE.PlaneGeometry(1.1, 1.9).rotateY(Math.PI / 2).translate(w / 2 + 0.03, 1.75, 3), '#3a2a22');
  windows(k, w / 2, base, floors, fh, 4, len, 0.95, 1.15, '#55728c', '#eee4d4');
  // пожарная лестница
  const fe = '#2b2b2b';
  k.s = SURF.metal;
  for (let f = 1; f < floors; f++) {
    const y = base + f * fh;
    k.box(0.9, 0.08, 4.4, w / 2 + 0.45, y, -2.4, fe);
    k.box(0.05, 0.55, 4.4, w / 2 + 0.88, y + 0.28, -2.4, fe);
    beam(k, V(w / 2 + 0.6, y + 0.04, -4.2), V(w / 2 + 0.6, y + fh, -1.4), 0.04, fe, 1, 4);
  }
  k.s = SURF.paint;
  // бак для воды на крыше
  if (k.n % 2 === 0) {
    for (const [x, z] of [[-1.6, 1.4], [-0.4, 1.4], [-1.6, 2.6], [-0.4, 2.6]] as const) k.box(0.12, 1.2, 0.12, x, h + 0.7, z, '#4a3a2c');
    k.add(new THREE.CylinderGeometry(0.95, 0.95, 1.6, 12).translate(-1, h + 2.1, 2), '#8a6a4a');
    k.add(new THREE.ConeGeometry(1.05, 0.8, 12).translate(-1, h + 3.3, 2), '#5d4632');
  }
}

/** Стеклянная высотка. В Астане — голубая с золотой короной. */
function glass(k: Kit, astana: boolean) {
  const floors = 14 + (k.n % 4) * 3, fh = 1.4, w = 6, len = 9, h = floors * fh + 1;
  const body = astana ? ['#3aa6d8', '#2f8fd0', '#4cc0e0'][k.n % 3]! : ['#7d97ad', '#6c8aa3', '#8aa3b6'][k.n % 3]!;
  const band = astana ? '#e8eef4' : '#c9d1d8';
  k.box(w, h, len, 0, h / 2, 0, body, 1, SURF.glass);
  for (let f = 1; f <= floors; f++) k.box(w + 0.06, 0.16, len + 0.06, 0, f * fh, 0, band, 1, SURF.metal);
  for (let c = 0; c <= 6; c++) k.box(0.1, h, 0.1, w / 2 + 0.03, h / 2, -len / 2 + (c * len) / 6, band, 1, SURF.metal);
  if (k.night) windows(k, w / 2 + 0.02, 0.6, floors, fh, 6, len, 1.2, 0.8, body, undefined, 0.45);
  if (astana) {
    k.add(new THREE.ConeGeometry(4.4, 5, 4).rotateY(Math.PI / 4).translate(0, h + 2.5, 0), '#e5b53a', 1.3, SURF.metal);
    k.add(new THREE.CylinderGeometry(0.08, 0.08, 4, 5).translate(0, h + 7, 0), '#e5b53a');
  } else {
    k.box(3, 1.6, 4, -0.8, h + 0.8, 0, '#9aa6b0');
    k.add(new THREE.CylinderGeometry(0.07, 0.07, 5, 5).translate(-0.8, h + 4, 0), '#d0d6db');
    k.add(new THREE.SphereGeometry(0.15, 6, 4).translate(-0.8, h + 6.5, 0), '#ff4a3d', k.night ? 5 : 1.5);
  }
}

/** Высотка ар-деко: уступы и шпиль */
function deco(k: Kit) {
  const stone = '#cfc6b6', line = '#9d9486', glow = k.night ? 3 : 1;
  let y = 0;
  k.s = SURF.stone;
  for (const [s, h] of [[11, 18], [8.5, 16], [6.5, 12], [4.5, 8]] as const) {
    k.box(s, h, s, 0, y + h / 2, 0, stone);
    for (let i = -2; i <= 2; i++) {
      const o = (i * s) / 6;
      k.box(0.25, h * 0.94, 0.25, s / 2 + 0.05, y + h / 2, o, line); k.box(0.25, h * 0.94, 0.25, -s / 2 - 0.05, y + h / 2, o, line);
      k.box(0.25, h * 0.94, 0.25, o, y + h / 2, s / 2 + 0.05, line); k.box(0.25, h * 0.94, 0.25, o, y + h / 2, -s / 2 - 0.05, line);
    }
    k.box(s + 0.4, 0.4, s + 0.4, 0, y + h, 0, '#e2dbcd', k.night ? 2 : 1);
    y += h;
  }
  k.add(new THREE.CylinderGeometry(1.4, 1.7, 3, 8).translate(0, y + 1.5, 0), stone, glow);
  k.add(new THREE.ConeGeometry(0.55, 9, 8).translate(0, y + 7.5, 0), '#d9d2c4');
}

function taxi(k: Kit) {
  const y = '#ffc61a', dark = '#27303b';
  k.s = SURF.glaze;
  k.box(1.02, 0.42, 2.15, 0, 0.42, 0, y);
  k.box(0.92, 0.38, 1.15, 0, 0.82, -0.05, y);
  k.box(0.96, 0.26, 0.95, 0, 0.83, -0.05, dark, 1, SURF.glass);
  k.box(0.8, 0.26, 1.2, 0, 0.83, -0.05, dark, 1, SURF.glass);
  for (let i = 0; i < 8; i++) k.box(1.04, 0.07, 0.13, 0, 0.52, -0.92 + i * 0.26, i % 2 ? '#151515' : '#ffffff');
  k.box(0.42, 0.14, 0.16, 0, 1.08, -0.05, '#ffffff', k.night ? 3 : 1);
  for (const [x, z] of [[-0.5, -0.7], [0.5, -0.7], [-0.5, 0.72], [0.5, 0.72]] as const) k.add(new THREE.CylinderGeometry(0.21, 0.21, 0.14, 10).rotateZ(Math.PI / 2).translate(x, 0.21, z), '#151515');
  for (const x of [-0.32, 0.32]) k.box(0.2, 0.1, 0.04, x, 0.52, -1.08, '#fff7d0', k.night ? 4 : 1.2);
}

function hydrant(k: Kit) {
  const r = '#d8282f';
  k.s = SURF.glaze;
  k.add(new THREE.CylinderGeometry(0.13, 0.15, 0.55, 10).translate(0, 0.28, 0), r);
  k.add(new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.55, 0), r);
  k.add(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 6).rotateZ(Math.PI / 2).translate(0, 0.36, 0), r);
}

// ---------- Токио ----------
const NEON = ['#ff3fa4', '#3fe0ff', '#ffe14d', '#7dff6a', '#ff6b3d', '#b28bff'];
/** Два-три узких дома с вертикальными неоновыми вывесками */
function tshop(k: Kit) {
  const segs = k.n % 2 ? [3.4, 3.6, 3.6] : [5.1, 5.5];
  let z0 = -5.3;
  segs.forEach((L, i) => {
    const zc = z0 + L / 2; z0 += L;
    const floors = 4 + ((k.n + i * 3) % 5), fh = 1.35, h = 1.8 + floors * fh;
    k.box(6, h, L - 0.12, 0, h / 2, zc, pick(['#e8e2d6', '#cfd3d8', '#b9a99a', '#8d97a3', '#f2eadf']), 1, SURF.plaster);
    k.box(6.2, 0.25, L, 0, h + 0.05, zc, '#6d7177');
    windows(k, 3, 1.8, floors, fh, 2, L - 0.6, 0.9, 0.85, '#4a5a70', '#d9dde2', 0.6, zc);
    const glow = k.night ? 4 : 1.4, a = NEON[(k.n + i) % NEON.length]!, b = NEON[(k.n + i + 3) % NEON.length]!;
    const sh = h * 0.6;
    k.box(0.2, sh, 0.75, 3.35, 1.9 + sh / 2, zc + L / 2 - 0.6, a, glow);
    for (let j = 0; j < Math.floor(sh / 0.6); j++) k.box(0.22, 0.34, 0.45, 3.37, 2.2 + j * 0.6, zc + L / 2 - 0.6, '#1d1a2b');
    k.box(0.14, 0.7, L - 0.7, 3.1, 1.95, zc, b, glow * 0.85);
    k.add(new THREE.PlaneGeometry(L - 0.8, 1.3).rotateY(Math.PI / 2).translate(3.03, 0.85, zc), k.night ? '#ffe7b3' : '#cfe6f0', k.night ? 2.4 : 1);
    if (i === 0) k.box(0.5, 0.45, 0.8, 3.25, 1.8 + fh * 2, zc - L / 2 + 0.7, '#e6e6e6');
  });
}

/** Решётчатая телебашня: красные и белые пояса */
function ttower(k: Kit) {
  const red = '#e8442a', white = '#f4f1ea', glow = k.night ? 1.8 : 1;
  k.s = SURF.glaze;
  const legs = (y0: number, y1: number, s0: number, s1: number, n: number, r: number) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, s = (t: number) => s0 + (s1 - s0) * t, y = (t: number) => y0 + (y1 - y0) * t;
      beam(k, V(sx * s(t0), y(t0), sz * s(t0)), V(sx * s(t1), y(t1), sz * s(t1)), r, i % 2 ? white : red, glow, 5);
    }
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, s0i = s0 + (s1 - s0) * t0, s1i = s0 + (s1 - s0) * t1, ya = y0 + (y1 - y0) * t0, yb = y0 + (y1 - y0) * t1, c = i % 2 ? white : red;
      for (const f of [-1, 1]) {
        beam(k, V(-s0i, ya, f * s0i), V(s1i, yb, f * s1i), r * 0.35, c, glow, 4); beam(k, V(s0i, ya, f * s0i), V(-s1i, yb, f * s1i), r * 0.35, c, glow, 4);
        beam(k, V(f * s0i, ya, -s0i), V(f * s1i, yb, s1i), r * 0.35, c, glow, 4); beam(k, V(f * s0i, ya, s0i), V(f * s1i, yb, -s1i), r * 0.35, c, glow, 4);
      }
    }
  };
  legs(0, 20, 8, 3, 5, 0.42);
  k.box(7.2, 2.4, 7.2, 0, 21, 0, '#e9eef2', k.night ? 2.2 : 1);
  legs(22.2, 42, 2.8, 1, 5, 0.3);
  k.box(3.2, 1.4, 3.2, 0, 42.6, 0, '#e9eef2', k.night ? 2.2 : 1);
  legs(43.3, 54, 0.6, 0.15, 4, 0.18);
}

function pagoda(k: Kit) {
  const body = '#c8402b', roof = '#3d4650', glow = k.night ? 1.6 : 1;
  k.box(13, 1.2, 13, 0, 0.6, 0, '#bfb4a4');
  let y = 1.2, s = 4.6;
  for (let t = 0; t < 5; t++) {
    k.box(s * 1.2, 2.2, s * 1.2, 0, y + 1.1, 0, body, glow);
    k.box(s * 1.24, 0.25, s * 1.24, 0, y + 2.2, 0, '#f1ece2');
    k.add(frustum(s * 1.25, s * 1.25, 0.45, 1.4).translate(0, y + 3, 0), roof, 1, SURF.roof);
    y += 3.4; s *= 0.82;
  }
  k.s = SURF.metal;
  k.add(new THREE.CylinderGeometry(0.22, 0.22, 6, 6).translate(0, y + 2.5, 0), '#d9a63a');
  for (let i = 0; i < 7; i++) k.add(new THREE.TorusGeometry(0.5, 0.08, 4, 10).rotateX(Math.PI / 2).translate(0, y + 0.6 + i * 0.6, 0), '#d9a63a');
}

function sakura(k: Kit) {
  const h = rnd(1.2, 1.6);
  k.add(new THREE.CylinderGeometry(0.1, 0.16, h, 6).translate(0, h / 2, 0), '#5a3d33');
  k.box(0.8, 0.22, 0.8, 0, 0.11, 0, '#e9dfd0');
  for (const [x, y, z, r] of [[0, 0.7, 0, 0.85], [0.5, 0.35, 0.2, 0.6], [-0.45, 0.4, -0.2, 0.62], [0.05, 1.25, -0.1, 0.55]] as const) k.add(leafy(r, x * 5 + z).translate(x, h + y, z), pick(['#ffb7cf', '#ffc9da', '#f7a2c0']), 1, SURF.leaves);
}

function lantern(k: Kit) {
  k.box(0.1, 2.6, 0.1, 0, 1.3, 0, '#3b2a22');
  k.box(0.7, 0.08, 0.08, 0.3, 2.55, 0, '#3b2a22');
  k.add(new THREE.SphereGeometry(0.28, 10, 8).scale(1, 1.3, 1).translate(0.6, 2.05, 0), '#e03a2f', k.night ? 3.2 : 1.2);
  for (const y of [1.65, 2.45]) k.add(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 8).translate(0.6, y, 0), '#1d1a1a');
}

function vending(k: Kit) {
  const c = pick(['#f4f4f4', '#2f6fd8', '#e8442a']);
  k.box(0.75, 1.8, 0.9, 0, 0.9, 0, c, 1, SURF.glaze);
  k.box(0.04, 0.9, 0.7, 0.39, 1.2, 0, '#e8f6ff', k.night ? 3 : 1.3);
  for (let i = 0; i < 4; i++) k.box(0.06, 0.16, 0.12, 0.41, 1.5 - (i % 2) * 0.35, -0.2 + (i > 1 ? 0.4 : 0), pick(NEON));
}

// ---------- Париж ----------
function haus(k: Kit) {
  const wall = ['#efe3c8', '#f2e8d3', '#e9dcc0', '#f4ead6'][k.n % 4]!, trim = '#fbf5e8', slate = '#5f6e82', iron = '#2a2a2a';
  const w = 6, len = 10.6, floors = 5, fh = 1.55, base = 2.2, h = base + floors * fh;
  k.box(w, h, len, 0, h / 2, 0, wall, 1, SURF.stone);
  const shop = ['#2f5d4a', '#7a1f2b', '#1f3b5c', '#6b4a2a'][k.n % 4]!;
  k.add(new THREE.PlaneGeometry(len * 0.92, 1.9).rotateY(Math.PI / 2).translate(w / 2 + 0.02, 1.05, 0), shop);
  for (let i = 0; i < 3; i++) k.add(new THREE.PlaneGeometry(2.4, 1.3).rotateY(Math.PI / 2).translate(w / 2 + 0.04, 1, (i - 1) * 3.2), k.night ? '#ffe2a6' : '#a9c3cf', k.night ? 2.6 : 1);
  k.box(0.18, 0.22, len + 0.1, w / 2 + 0.05, base, 0, trim);
  windows(k, w / 2, base, floors, fh, 5, len, 0.85, 1.2, '#7f97a8', trim);
  for (const f of [1, 4]) {
    const y = base + f * fh;
    k.box(0.5, 0.08, len * 0.94, w / 2 + 0.25, y + 0.05, 0, trim);
    k.box(0.04, 0.5, len * 0.94, w / 2 + 0.48, y + 0.32, 0, iron, 1, SURF.metal);
  }
  k.box(w + 0.4, 0.32, len + 0.4, 0, h, 0, trim);
  k.add(frustum(w / 2 + 0.05, len / 2 + 0.05, 0.62, 2.6).translate(0, h + 1.45, 0), slate, 1, SURF.roof);
  for (let i = 0; i < 3; i++) {
    const z = (i - 1) * 3.4;
    k.box(0.8, 0.95, 0.9, w / 2 - 0.55, h + 1.1, z, slate, 1, SURF.roof);
    k.add(new THREE.PlaneGeometry(0.5, 0.6).rotateY(Math.PI / 2).translate(w / 2 - 0.13, h + 1.1, z), k.night && Math.random() < 0.5 ? '#ffd98a' : '#9fb3c2', k.night ? 3 : 1);
  }
  for (const z of [-3.6, 2.4]) k.box(0.7, 1.4, 1, -0.8, h + 2.9, z, '#b7725a', 1, SURF.brick);
}

function eiffel(k: Kit) {
  const c = '#7a5a3c', glow = k.night ? 2 : 1;
  k.s = SURF.metal;
  const L: [number, number][] = [[9, 0], [5.4, 9], [2.6, 22], [0.55, 44]];
  const R = [0.75, 0.5, 0.34];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) {
    const [a, ya] = L[i]!, [b, yb] = L[i + 1]!;
    beam(k, V(sx * a, ya, sz * a), V(sx * b, yb, sz * b), R[i]!, c, glow);
  }
  // решётка: косые раскосы на каждой грани
  for (let i = 0; i < 3; i++) {
    const [a, ya] = L[i]!, [b, yb] = L[i + 1]!, steps = i === 2 ? 5 : 3;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, t1 = (s + 1) / steps, w0 = a + (b - a) * t0, w1 = a + (b - a) * t1, y0 = ya + (yb - ya) * t0, y1 = ya + (yb - ya) * t1;
      for (const f of [-1, 1]) {
        beam(k, V(-w0, y0, f * w0), V(w1, y1, f * w1), 0.1, c, glow, 4); beam(k, V(w0, y0, f * w0), V(-w1, y1, f * w1), 0.1, c, glow, 4);
        beam(k, V(f * w0, y0, -w0), V(f * w1, y1, w1), 0.1, c, glow, 4); beam(k, V(f * w0, y0, w0), V(f * w1, y1, -w1), 0.1, c, glow, 4);
      }
    }
  }
  // арки у основания
  for (const r of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) k.add(new THREE.TorusGeometry(6.4, 0.32, 6, 20, Math.PI).translate(0, 0.6, 7.4).rotateY(r), c, glow);
  k.box(12.6, 1.3, 12.6, 0, 9, 0, c, glow);
  k.box(6.6, 1, 6.6, 0, 22, 0, c, glow);
  k.box(1.8, 1.8, 1.8, 0, 44.8, 0, c, glow);
  k.add(new THREE.CylinderGeometry(0.12, 0.2, 5, 6).translate(0, 48, 0), c, glow);
  if (k.night) for (const y of [9.7, 22.6]) k.box(y < 10 ? 12.8 : 6.8, 0.12, y < 10 ? 12.8 : 6.8, 0, y, 0, '#ffd27a', 4);
}

function cafe(k: Kit) {
  for (const z of [-0.8, 0.8]) {
    k.s = SURF.metal;
    k.add(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 14).translate(0, 0.72, z), '#2f4f3f');
    k.add(new THREE.CylinderGeometry(0.03, 0.05, 0.7, 6).translate(0, 0.36, z), '#2f4f3f');
    k.s = SURF.paint;
    for (const x of [-0.5, 0.5]) { k.box(0.36, 0.05, 0.36, x, 0.45, z, '#b8763e'); k.box(0.05, 0.4, 0.36, x + Math.sign(x) * 0.16, 0.65, z, '#b8763e'); }
  }
  k.add(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 6).translate(0, 1.05, 0), '#e9e2d6');
  k.add(new THREE.ConeGeometry(1.6, 0.55, 12).translate(0, 2.15, 0), pick(['#c8102e', '#1f5d8a', '#2f6b4f']));
  k.add(new THREE.ConeGeometry(0.7, 0.25, 12).translate(0, 2.4, 0), '#fbf5e8');
}

// ---------- Астана ----------
function amod(k: Kit) {
  const wall = ['#eae6df', '#f2efe9', '#dfe6ee', '#e9e1d2'][k.n % 4]!, w = 6, len = 10.6, floors = 6 + (k.n % 3), fh = 1.5, base = 2, h = base + floors * fh;
  k.box(w, h, len, 0, h / 2, 0, wall, 1, SURF.plaster);
  k.add(new THREE.PlaneGeometry(len * 0.9, 1.7).rotateY(Math.PI / 2).translate(w / 2 + 0.02, 1, 0), k.night ? '#ffe2a6' : '#7fb8dc', k.night ? 2.4 : 1);
  windows(k, w / 2, base, floors, fh, 5, len, 1.3, 1, '#3f86c4', '#cdd8e3');
  k.box(w + 0.3, 0.35, len + 0.3, 0, h + 0.1, 0, '#e5b53a', 1.15, SURF.metal);
  if (k.n % 2) k.add(new THREE.SphereGeometry(1.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(-0.5, h + 0.2, 0), '#2f8fd0', 1, SURF.glaze);
}

/** Байтерек: белый ствол из перевитых опор, крона из лучей и золотой шар */
function baiterek(k: Kit) {
  const white = '#f4f6f8', gold = '#f2c14e';
  k.s = SURF.glaze;
  k.add(new THREE.CylinderGeometry(7, 7.4, 1, 24).translate(0, 0.5, 0), '#d9dee5');
  k.add(new THREE.CylinderGeometry(3.6, 4, 2.2, 20).translate(0, 2, 0), white);
  k.add(new THREE.CylinderGeometry(0.9, 0.9, 32, 10).translate(0, 17, 0), white);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    beam(k, V(2.5 * Math.cos(a), 2.5, 2.5 * Math.sin(a)), V(2.2 * Math.cos(a + 1.1), 31.5, 2.2 * Math.sin(a + 1.1)), 0.3, white, 1, 6);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    beam(k, V(1.6 * Math.cos(a), 31, 1.6 * Math.sin(a)), V(5.6 * Math.cos(a), 41.5, 5.6 * Math.sin(a)), 0.28, white, 1, 5);
  }
  k.add(new THREE.SphereGeometry(4.1, 22, 16).translate(0, 38.6, 0), gold, k.night ? 2.6 : 1.4, SURF.metal);
  k.add(new THREE.CylinderGeometry(0.15, 0.3, 3, 6).translate(0, 44, 0), white);
}

/** Шатёр-купол: наклонённый светлый конус с кольцами */
function khan(k: Kit) {
  const shell = '#efe2b8', ring = '#c9b98f', glow = k.night ? 2.2 : 1.05;
  k.s = SURF.glaze;
  k.add(new THREE.ConeGeometry(14, 32, 28, 1, true).translate(0, 16, 0).rotateZ(0.1), shell, glow);
  for (let i = 1; i < 7; i++) { const y = i * 4.2, r = 14 * (1 - y / 32) + 0.15; k.add(new THREE.TorusGeometry(r, 0.12, 4, 28).rotateX(Math.PI / 2).translate(0, y, 0).rotateZ(0.1), ring); }
  beam(k, V(3.2, 31.6, 0), V(4.1, 40, 0), 0.25, '#dfe6ee');
  k.add(new THREE.CylinderGeometry(14.5, 14.5, 0.8, 28).translate(0, 0.4, 0), '#d9dee5');
}

// ---------- Шымкент ----------
function sbuild(k: Kit) {
  const wall = ['#f1dfc0', '#e8cfa8', '#f5e6cc', '#ecd4b2'][k.n % 4]!, tile = '#1fa7b8', w = 6, len = 10.6, floors = 2 + (k.n % 2), fh = 1.7, base = 2.5, h = base + floors * fh;
  k.box(w, h, len, 0, h / 2, 0, wall, 1, SURF.plaster);
  k.box(w + 0.08, 0.32, len + 0.08, 0, base, 0, tile, 1, SURF.glaze);
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 2.5;
    k.add(new THREE.PlaneGeometry(1.6, 1.4).rotateY(Math.PI / 2).translate(w / 2 + 0.02, 0.7, z), k.night ? '#ffd98a' : '#6b4a35', k.night ? 2.4 : 1);
    k.add(new THREE.CircleGeometry(0.8, 12, 0, Math.PI).rotateY(Math.PI / 2).translate(w / 2 + 0.02, 1.4, z), k.night ? '#ffd98a' : '#6b4a35', k.night ? 2.4 : 1);
  }
  windows(k, w / 2, base + 0.1, floors, fh, 4, len, 0.9, 1.05, '#5aa9d6', '#1f7f8c');
  for (let i = 0; i < 9; i++) k.box(0.5, 0.45, 0.6, w / 2 - 0.25, h + 0.22, -4.8 + i * 1.2, '#e2c59c');
  if (k.n % 3 === 0) k.add(new THREE.SphereGeometry(1.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(-0.8, h, 0), tile, 1, SURF.glaze);
}

/** Портал с аркой и голубой купол, как в старинной среднеазиатской архитектуре */
function dome(k: Kit) {
  const sand = '#d9b98a', tile = '#1fa7b8', deep = '#1b4f8a', gold = '#e5b53a';
  k.box(3, 16, 13, 0, 8, 0, sand, 1, SURF.stone);
  k.box(0.4, 10.5, 6, 1.4, 5.25, 0, deep);
  for (const s of [-1, 1]) beam(k, V(1.45, 10.5, s * 3), V(1.45, 13, 0), 0.35, deep, 1, 4);
  for (const s of [-1, 1]) k.box(0.3, 15, 0.7, 1.55, 7.8, s * 3.7, tile);
  k.box(0.3, 0.7, 8.1, 1.55, 15, 0, tile);
  k.add(new THREE.CylinderGeometry(5.4, 5.4, 4, 20).translate(-6, 12, 0), sand);
  k.add(new THREE.CylinderGeometry(5.5, 5.5, 0.6, 20).translate(-6, 14, 0), tile);
  k.add(new THREE.SphereGeometry(5.6, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 1).translate(-6, 14, 0), tile, k.night ? 1.5 : 1, SURF.glaze);
  k.add(new THREE.CylinderGeometry(0.15, 0.15, 3, 6).translate(-6, 21.8, 0), gold);
  k.add(new THREE.SphereGeometry(0.45, 8, 6).translate(-6, 22.8, 0), gold);
  for (const s of [-1, 1]) {
    k.add(new THREE.CylinderGeometry(0.85, 1, 22, 12).translate(-2, 11, s * 9), sand);
    for (const y of [6, 12, 18]) k.add(new THREE.CylinderGeometry(1.02, 1.02, 0.6, 12).translate(-2, y, s * 9), tile);
    k.add(new THREE.SphereGeometry(1.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(-2, 22, s * 9), tile);
  }
}

function chinar(k: Kit) {
  const h = rnd(1.6, 2.1);
  k.add(new THREE.CylinderGeometry(0.16, 0.26, h, 7).translate(0, h / 2, 0), '#8a7a66');
  k.box(0.9, 0.22, 0.9, 0, 0.11, 0, '#e9dfd0');
  for (const [x, y, z, r] of [[0, 0.8, 0, 1.15], [0.8, 0.4, 0.3, 0.8], [-0.75, 0.5, -0.3, 0.85], [0.1, 1.5, -0.1, 0.8], [0.3, 0.6, -0.8, 0.7]] as const) k.add(leafy(r, x * 3 + z * 7).translate(x, h + y, z), pick(['#2f8a3e', '#3a9a45', '#2a7a37']), 1, SURF.leaves);
}

function stall(k: Kit) {
  for (const [x, z] of [[-0.6, -1], [0.6, -1], [-0.6, 1], [0.6, 1]] as const) k.box(0.07, 2.1, 0.07, x, 1.05, z, '#6b4a35');
  for (let i = 0; i < 6; i++) k.box(1.5, 0.08, 0.36, 0, 2.1, -0.9 + i * 0.36, i % 2 ? '#fbf5e8' : '#1fa7b8');
  k.box(1.2, 0.08, 1.9, 0, 0.8, 0, '#8a6a4a');
  for (let i = 0; i < 5; i++) k.add(new THREE.SphereGeometry(0.22, 10, 8).scale(1.15, 1, 1).translate(rnd(-0.35, 0.35), 1.02, -0.7 + i * 0.35), '#2f7d32');
  for (let i = 0; i < 4; i++) k.add(new THREE.SphereGeometry(0.15, 8, 6).scale(1.4, 1, 1).translate(rnd(-0.3, 0.3), 0.98, -0.55 + i * 0.36), '#f2c94c');
}

const BUILDERS: Record<string, (k: Kit) => void> = {
  brick, glass: (k) => glass(k, false), aglass: (k) => glass(k, true), deco, taxi, hydrant,
  tshop, ttower, pagoda, sakura, lantern, vending,
  haus, eiffel, cafe,
  amod, baiterek, khan,
  sbuild, dome, chinar, stall,
};
export const cityBuilder = (kind: string) => BUILDERS[kind];
