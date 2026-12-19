import * as THREE from 'three';
import { pick } from '../util';
import { beam, frustum, NEON, V, WARM, windows, type Kit } from './cities';
import { leafy } from './materials';
import { SURF } from './surfaces';

/**
 * Знаменитые места с маршрутов (routes.ts): упрощённые формы настоящих зданий, собранные из фигур.
 * Без вывесок, логотипов и надписей. Размеры — примерно в половину настоящих, чтобы влезали в кадр.
 * Здания сбоку стоят фасадом к +X (к дороге, если стоят слева); арки и ворота — поперёк дороги, проезд вдоль Z.
 */

/** Вертикальная призма по контуру [x, z] от высоты y0 на h вверх; k < 1 — чуть меньше (утопленная полоса окон) */
function prism(pts: [number, number][], y0: number, h: number, k = 1) {
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(cx + (x - cx) * k, -(cz + (z - cz) * k))));
  return new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2).translate(0, y0, 0);
}
/** Двускатная крыша вдоль Z: ширина w, высота h, длина len */
function gable(w: number, h: number, len: number) {
  const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}
/** Сетка окон на фасаде, смотрящем в −X (для правой половины симметричных зданий) */
function windowsBack(k: Kit, x: number, y0: number, rows: number, fh: number, cols: number, span: number, ww: number, wh: number, glass: string, lit = 0.5) {
  for (let f = 0; f < rows; f++) for (let c = 0; c < cols; c++) {
    const on = k.night && Math.random() < lit, z = (c - (cols - 1) / 2) * (span / cols);
    k.add(new THREE.PlaneGeometry(ww, wh).rotateY(-Math.PI / 2).translate(x - 0.03, y0 + f * fh + fh / 2, z), on ? pick(WARM) : glass, on ? 3.2 : 1, on ? SURF.paint : SURF.glass);
  }
}
const glow = (k: Kit, day = 1, night = 3) => (k.night ? night : day);

/** Фонтан: чаша, ярусы и струи. Ставится в точку (x, z) с размером r */
export function fountainAt(k: Kit, x: number, z: number, r = 4) {
  const stone = '#d8cdb9', water = k.night ? '#7fc8ff' : '#bfe6f5', jet = k.night ? 2.2 : 1.15;
  k.add(new THREE.CylinderGeometry(r, r + 0.2, 0.8, 28).translate(x, 0.4, z), stone, 1, SURF.stone);
  k.add(new THREE.CylinderGeometry(r - 0.35, r - 0.35, 0.1, 28).translate(x, 0.72, z), water, jet, SURF.glass);
  k.add(new THREE.CylinderGeometry(r * 0.12, r * 0.16, r * 0.75, 12).translate(x, r * 0.37, z), stone, 1, SURF.stone);
  k.add(new THREE.SphereGeometry(r * 0.42, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(x, r * 0.85, z), stone, 1, SURF.stone);
  k.add(new THREE.CylinderGeometry(r * 0.06, r * 0.08, r * 0.45, 8).translate(x, r * 1.05, z), stone);
  k.add(new THREE.SphereGeometry(r * 0.22, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(x, r * 1.3, z), stone);
  k.add(new THREE.CylinderGeometry(0.06, 0.12, r * 0.6, 6).translate(x, r * 1.6, z), '#ffffff', jet, SURF.glaze);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    beam(k, V(x + Math.cos(a) * (r - 0.5), 0.8, z + Math.sin(a) * (r - 0.5)), V(x + Math.cos(a) * r * 0.5, r * 0.75, z + Math.sin(a) * r * 0.5), 0.05, '#e8f8ff', jet, 4);
  }
}

/** Дерево с пышной кроной в точке (x, z) */
function treeAt(k: Kit, x: number, z: number, h: number, r: number, c: string, tall = 1) {
  k.add(new THREE.CylinderGeometry(r * 0.12, r * 0.18, h, 7).translate(x, h / 2, z), '#6b5440');
  for (const [dx, dy, dz, rr] of [[0, 0.2, 0, 1], [r * 0.5, -0.3, r * 0.25, 0.7], [-r * 0.45, -0.2, -r * 0.3, 0.72], [0.1, r * 0.75 * tall, -0.1, 0.62]] as const) {
    k.add(leafy(r * rr, x + z + dx).scale(1, tall, 1).translate(x + dx, h + r * 0.55 * tall + dy, z + dz), c, 1, SURF.leaves);
  }
}

// ==================== Нью-Йорк ====================

/** Флэтайрон: клин между Пятой авеню (+X) и Бродвеем, нос — на север (−Z) */
function flatiron(k: Kit) {
  const pts: [number, number][] = [[4, 15], [-11, 15], [-1.2, -11], [1.6, -14.4], [4, -13]];
  const stone = '#ddd0b6', trim = '#c9ba9b', glass = k.night ? '#2f3658' : '#51677c';
  k.add(prism(pts, 0, 6), trim, 1, SURF.stone);
  k.add(prism(pts, 0.4, 3.2, 1.004), k.night ? '#ffd98a' : '#9fb6c4', glow(k, 1, 2.4), SURF.glass);
  let y = 6;
  for (let f = 0; f < 16; f++) {
    k.add(prism(pts, y, 1.3), stone, 1, SURF.stone);
    const on = k.night && Math.random() < 0.55;
    k.add(prism(pts, y + 1.3, 0.9, 0.99), on ? pick(WARM) : glass, on ? 3 : 1, on ? SURF.paint : SURF.glass);
    y += 2.2;
  }
  k.add(prism(pts, y, 1.4, 1.035), trim, 1, SURF.stone);
  k.add(prism(pts, y + 1.4, 2.4, 0.97), stone, 1, SURF.stone);
}

/** Эмпайр-стейт-билдинг: уступы, светлые простенки, корона и мачта */
function empire(k: Kit) {
  const stone = '#d4cbbb', pier = '#a8a196', tiers: [number, number, number][] = [[24, 34, 14], [18, 26, 52], [14, 20, 8], [11, 15, 6], [8, 10, 5]];
  let y = 0;
  tiers.forEach(([w, d, h], i) => {
    k.box(w, h, d, 0, y + h / 2, 0, stone, 1, SURF.stone);
    if (i < 2) {
      for (let c = 0; c <= 8; c++) k.box(0.35, h * 0.96, 0.35, w / 2 + 0.12, y + h / 2, -d / 2 + (c * d) / 8, pier, 1, SURF.metal);
      windows(k, w / 2 + 0.05, y + 0.5, Math.floor(h / 2.6), 2.6, 8, d, 1.6, 1.3, k.night ? '#2b3350' : '#5d7286', undefined, 0.5);
    }
    k.box(w + 0.5, 0.5, d + 0.5, 0, y + h, 0, '#e3dccf', glow(k, 1, 1.6), SURF.stone);
    y += h;
  });
  k.add(new THREE.CylinderGeometry(2.6, 3.2, 5, 8).translate(0, y + 2.5, 0), stone, glow(k, 1, 2.2), SURF.stone);
  k.add(new THREE.CylinderGeometry(1.1, 2.2, 8, 8).translate(0, y + 9, 0), '#c9c2b4', glow(k, 1, 2), SURF.metal);
  k.add(new THREE.CylinderGeometry(0.25, 0.45, 14, 6).translate(0, y + 20, 0), '#bfc4c8', 1, SURF.metal);
  k.add(new THREE.SphereGeometry(0.35, 8, 6).translate(0, y + 27.2, 0), '#ff4a3d', glow(k, 1.5, 5));
}

/** Лежащий лев на постаменте, мордой к +X */
function lion(k: Kit, x: number, z: number) {
  const c = '#d7cfbf';
  k.s = SURF.stone;
  k.box(4.2, 1.8, 1.7, x, 0.9, z, '#cfc6b4');
  k.add(new THREE.SphereGeometry(0.9, 16, 10).scale(1.9, 0.75, 0.75).translate(x - 0.3, 2.45, z), c);
  k.add(new THREE.SphereGeometry(0.72, 16, 10).translate(x + 1.25, 2.85, z), c);
  k.add(new THREE.SphereGeometry(0.45, 12, 8).translate(x + 1.75, 2.95, z), c);
  k.add(new THREE.BoxGeometry(0.4, 0.28, 0.42).translate(x + 2.15, 2.8, z), c);
  for (const s of [-1, 1]) k.box(1.4, 0.35, 0.35, x + 1.4, 1.98, z + s * 0.35, c);
  beam(k, V(x - 1.9, 2.2, z), V(x - 2.4, 1.85, z + 0.5), 0.1, c);
  k.s = SURF.paint;
}

/** Публичная библиотека: мраморный фасад, портик из парных колонн, ступени и два льва */
function library(k: Kit) {
  const m = '#ece4d3', dark = k.night ? '#ffd98a' : '#4b4a4a';
  k.s = SURF.stone;
  k.box(14, 15, 64, 0, 7.5, 0, m);
  k.box(15.2, 1, 65, 0.4, 15.4, 0, '#e2d9c6');
  k.box(13, 2.2, 30, -0.5, 17, 0, m);
  k.box(5, 3.6, 30, 9.5, 1.8, 0, m);
  for (let i = 0; i < 4; i++) k.box(1.3, 0.9 * (4 - i), 30, 12.6 + i * 1.3, 0.45 * (4 - i), 0, '#e6dece');
  for (const z of [-11, -6.5, 6.5, 11]) for (const dz of [-0.75, 0.75]) k.add(new THREE.CylinderGeometry(0.55, 0.62, 9.5, 14).translate(10.8, 3.6 + 4.75, z + dz), '#f3ecdf', 1, SURF.stone);
  k.box(3, 2.4, 27, 10.8, 14.3, 0, '#e8e0cf');
  for (const z of [-3.6, 0, 3.6]) {
    k.s = SURF.paint;
    k.add(new THREE.PlaneGeometry(2.6, 5).rotateY(Math.PI / 2).translate(7.03, 6.1, z), dark, glow(k, 1, 2.4));
    k.add(new THREE.CircleGeometry(1.3, 14, 0, Math.PI).rotateY(Math.PI / 2).translate(7.03, 8.6, z), dark, glow(k, 1, 2.4));
    k.s = SURF.stone;
  }
  for (const s of [-1, 1]) windows(k, 7, 3, 2, 5.5, 4, 18, 1.6, 3, k.night ? '#39406f' : '#5f7486', '#f3ecdf', 0.6, s * 23);
  lion(k, 14.2, -16.5); lion(k, 14.2, 16.5);
}

/** Рокфеллер-центр: тонкая башня с уступами, площадь с катком и большой новогодней ёлкой */
function rockefeller(k: Kit) {
  const stone = '#cfc7b8', line = '#a39b8d';
  let y = 0;
  for (const [w, d, h] of [[13, 28, 46], [11, 20, 22], [9, 13, 14]] as const) {
    k.box(w, h, d, -6, y + h / 2, 0, stone, 1, SURF.stone);
    for (let c = 0; c <= 10; c++) k.box(0.25, h * 0.97, 0.25, -6 + w / 2 + 0.1, y + h / 2, -d / 2 + (c * d) / 10, line, 1, SURF.stone);
    if (k.night) windows(k, -6 + w / 2 + 0.05, y + 0.4, Math.floor(h / 2.4), 2.4, 10, d, 1.4, 1.1, '#2b3350', undefined, 0.45);
    y += h;
  }
  // невысокие дома по краям площади
  for (const s of [-1, 1]) { k.box(12, 9, 8, 6, 4.5, s * 13, stone, 1, SURF.stone); windows(k, 12, 0.6, 3, 2.8, 4, 7, 1.2, 1.6, k.night ? '#39406f' : '#5f7486', '#e6dfd2', 0.6, s * 13); }
  // каток
  k.box(9, 0.3, 12, 6, 0.15, 0, '#8c8478', 1, SURF.stone);
  k.box(8.2, 0.32, 11, 6, 0.17, 0, '#e8f6ff', glow(k, 1.05, 1.6), SURF.glaze);
  for (let i = 0; i < 8; i++) { const z = -5.5 + i * 1.57; k.add(new THREE.CylinderGeometry(0.05, 0.05, 5, 5).translate(11, 2.5, z), '#d0d6db', 1, SURF.metal); k.box(0.04, 0.8, 1.2, 11.05, 4.4, z + 0.6, NEON[i % NEON.length]!); }
  // ёлка с огоньками и звездой
  const gx = 2, tiers = [[3.6, 5, 4], [2.8, 4.2, 7.2], [2, 3.6, 10], [1.2, 3, 12.6]] as const;
  k.add(new THREE.CylinderGeometry(0.35, 0.45, 3, 8).translate(gx, 1.5, 0), '#5a3d2a');
  for (const [r, h, yy] of tiers) k.add(new THREE.ConeGeometry(r, h, 14).translate(gx, yy, 0), '#1f5a3a', 1, SURF.leaves);
  for (let i = 0; i < 46; i++) {
    const t = i / 46, a = i * 2.4, r = 3.4 * (1 - t) + 0.2, yy = 2.6 + t * 11;
    k.add(new THREE.SphereGeometry(0.13, 6, 4).translate(gx + Math.cos(a) * r, yy, Math.sin(a) * r), pick(['#ffd34d', '#ff5a5a', '#7fd4ff', '#ffffff']), glow(k, 2, 5));
  }
  k.add(new THREE.OctahedronGeometry(0.7).translate(gx, 14.6, 0), '#ffd34d', glow(k, 2.2, 5), SURF.metal);
}

/** Собор Святого Патрика: белый неоготический, две башни со шпилями на фасаде к +X */
function stpatrick(k: Kit) {
  const m = '#ebe6dc', roof = '#6d7178';
  k.s = SURF.stone;
  k.box(40, 17, 16, -6, 8.5, 0, m);
  k.add(gable(16.4, 7, 40).rotateY(Math.PI / 2).translate(-6, 17, 0), roof, 1, SURF.roof);
  k.box(6, 14, 30, -10, 7, 0, m); // поперечный неф
  k.add(gable(6.4, 4, 30).translate(-10, 14, 0), roof, 1, SURF.roof);
  k.box(3, 22, 16, 15.5, 11, 0, m);
  for (const s of [-1, 1]) {
    k.box(5.2, 28, 5.2, 15.8, 14, s * 6, m);
    k.box(5.8, 0.6, 5.8, 15.8, 28, s * 6, '#ded8cc');
    k.add(new THREE.ConeGeometry(3.4, 24, 4).rotateY(Math.PI / 4).translate(15.8, 40, s * 6), m);
    for (const [dx, dz] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]] as const) k.add(new THREE.ConeGeometry(0.45, 3.5, 4).translate(15.8 + dx, 30, s * 6 + dz), m);
    k.s = SURF.paint;
    k.add(new THREE.PlaneGeometry(1.4, 5).rotateY(Math.PI / 2).translate(18.42, 18, s * 6), k.night ? '#ffd98a' : '#4a5566', glow(k, 1, 2.6));
    k.s = SURF.stone;
  }
  k.s = SURF.paint;
  k.add(new THREE.CircleGeometry(2.3, 20).rotateY(Math.PI / 2).translate(17.03, 15, 0), k.night ? '#ffb85a' : '#5b6b8a', glow(k, 1.1, 3.2), SURF.glass);
  k.add(new THREE.PlaneGeometry(3, 5.5).rotateY(Math.PI / 2).translate(17.03, 2.75, 0), '#3a2a22');
  k.add(new THREE.CircleGeometry(1.55, 3).rotateZ(Math.PI / 2).scale(1, 1.4, 1).rotateY(Math.PI / 2).translate(17.03, 5.9, 0), '#3a2a22');
  k.s = SURF.stone;
  for (let i = 0; i < 7; i++) k.add(new THREE.ConeGeometry(0.4, 3, 4).translate(-24 + i * 6, 18.5, 8.3), m);
}

/** Край Центрального парка: каменная ограда и большие деревья */
function park(k: Kit) {
  k.box(0.7, 1.1, 120, 7, 0.55, 0, '#a89c88', 1, SURF.stone);
  for (let i = 0; i < 26; i++) {
    const x = 4 - (i % 4) * 6 - (i % 3), z = -56 + i * 4.4;
    treeAt(k, x, z, 3.5 + (i % 3), 2.4 + (i % 4) * 0.4, pick(['#3f8f4a', '#4d9a4f', '#367f42', '#5aa356']));
  }
}

// ==================== Париж ====================

/** Площадь Согласия: обелиск на постаменте и два фонтана */
function concorde(k: Kit) {
  k.box(3.2, 4.4, 3.2, 0, 2.2, 0, '#8f8078', 1, SURF.stone);
  k.box(3.8, 0.6, 3.8, 0, 0.3, 0, '#7d7068', 1, SURF.stone);
  k.add(frustum(1.15, 1.15, 0.62, 21).translate(0, 4.4 + 10.5, 0), '#c9a48a', 1, SURF.stone);
  k.add(new THREE.ConeGeometry(1.15 * 0.62 * Math.SQRT2, 1.8, 4).rotateY(Math.PI / 4).translate(0, 4.4 + 21 + 0.9, 0), '#e5b53a', glow(k, 1.2, 2.2), SURF.metal);
  fountainAt(k, 3, -16, 4.2); fountainAt(k, 3, 16, 4.2);
  for (const z of [-24, 24]) { k.add(new THREE.CylinderGeometry(0.18, 0.22, 7, 8).translate(8, 3.5, z), '#2a3a38', 1, SURF.metal); k.add(new THREE.SphereGeometry(0.45, 10, 8).translate(8, 7.2, z), '#ffe9a8', glow(k, 1.2, 5)); }
}

/** Пти-Пале: каменный фасад с колоннадой, парадный вход с аркой и купол */
function petitpalais(k: Kit) {
  const m = '#efe7d6';
  k.s = SURF.stone;
  k.box(16, 13, 60, 0, 6.5, 0, m);
  k.box(17, 1, 61, 0.3, 13.4, 0, '#e4dac6');
  k.box(4, 17, 12, 9.5, 8.5, 0, m);
  k.s = SURF.paint;
  k.add(new THREE.PlaneGeometry(6, 7).rotateY(Math.PI / 2).translate(11.52, 4.5, 0), k.night ? '#ffd98a' : '#3d3a35', glow(k, 1, 2.6));
  k.add(new THREE.CircleGeometry(3, 16, 0, Math.PI).rotateY(Math.PI / 2).translate(11.52, 8, 0), '#d7b45a', glow(k, 1.1, 2.6), SURF.metal);
  k.s = SURF.stone;
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.add(new THREE.CylinderGeometry(0.45, 0.5, 9, 12).translate(8.6, 2 + 4.5, s * (9 + i * 3.4)), '#f4eee2');
  k.add(new THREE.CylinderGeometry(5, 5.3, 3, 20).translate(0, 15, 0), m);
  k.add(new THREE.SphereGeometry(5, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 1).translate(0, 16.5, 0), '#8ea0a2', 1, SURF.roof);
  k.add(new THREE.CylinderGeometry(0.6, 0.8, 2.2, 10).translate(0, 23, 0), '#d7b45a', 1, SURF.metal);
}

/** Гран-Пале: длинный фасад с колоннадой, стеклянный свод с рёбрами и стеклянный купол */
function grandpalais(k: Kit) {
  const m = '#ece3d0', gl = k.night ? '#6f86b8' : '#a9c0cc', rib = '#3f5e55';
  k.s = SURF.stone;
  k.box(12, 15, 96, 2, 7.5, 0, m);
  k.box(13, 1.2, 97, 2.4, 15.6, 0, '#e0d6c1');
  for (let i = 0; i < 26; i++) k.add(new THREE.CylinderGeometry(0.5, 0.55, 11, 12).translate(8.6, 2.5 + 5.5, -45 + i * 3.6), '#f3ecdf');
  k.box(4, 20, 14, 9, 10, 0, m);
  k.s = SURF.glass;
  k.add(new THREE.CylinderGeometry(14, 14, 84, 28, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(-12, 15, 0), gl, glow(k, 1, 1.6));
  k.s = SURF.metal;
  for (let i = 0; i <= 10; i++) k.add(new THREE.TorusGeometry(14.1, 0.18, 4, 20, Math.PI).translate(-12, 15, -42 + i * 8.4), rib);
  k.add(new THREE.SphereGeometry(8, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.25, 1).translate(-12, 28, 0), gl, glow(k, 1, 1.6), SURF.glass);
  k.add(new THREE.CylinderGeometry(8.2, 8.2, 1, 24).translate(-12, 28, 0), rib);
  k.add(new THREE.CylinderGeometry(0.12, 0.12, 6, 6).translate(-12, 41, 0), '#d0d6db');
  k.box(0.05, 1.4, 2.4, -12, 43, 1.2, '#2f5bd8'); k.box(0.05, 1.4, 2.4, -12, 43, 3.6, '#ffffff'); k.box(0.05, 1.4, 2.4, -12, 43, 6, '#e63946');
}

/** Роща: несколько деревьев с пышными кронами (сады на Елисейских Полях, парк в Шымкенте) */
function grove(k: Kit) {
  for (const [x, z, h, r] of [[0, 0, 3.2, 2.2], [-5, 6, 3.6, 2.5], [-3, -7, 3, 2], [-9, -1, 3.8, 2.6], [-8, 9, 3.2, 2.1], [-11, -9, 3.5, 2.3]] as const) treeAt(k, x, z, h, r, pick(['#3f8f4a', '#4d9a4f', '#367f42']));
  for (const z of [-12, 12]) k.box(9, 0.5, 1.2, -4, 0.25, z, '#5d8f4a', 1, SURF.leaves);
}

/** Триумфальная арка: проезд вдоль Z проходит прямо под центральным сводом */
function arc(k: Kit) {
  const stone = '#dccfb6', relief = '#e7dcc6', W = 12.5, H = 21, D = 12, hw = 4.1, spring = 11.9;
  const sh = new THREE.Shape([new THREE.Vector2(-W, 0), new THREE.Vector2(W, 0), new THREE.Vector2(W, H), new THREE.Vector2(-W, H)]);
  const hole = new THREE.Path();
  hole.moveTo(-hw, 0); hole.lineTo(-hw, spring); hole.absarc(0, spring, hw, Math.PI, 0, true); hole.lineTo(hw, 0); hole.lineTo(-hw, 0);
  sh.holes.push(hole);
  const g = glow(k, 1, 1.5);
  k.add(new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -D / 2), stone, g, SURF.stone);
  // боковые проходы поперёк (тёмные проёмы на торцах)
  k.s = SURF.paint;
  for (const s of [-1, 1]) {
    k.add(new THREE.PlaneGeometry(4.4, 7).rotateY(s * Math.PI / 2).translate(s * (W + 0.02), 3.5, 0), '#5d5446');
    k.add(new THREE.CircleGeometry(2.2, 12, 0, Math.PI).rotateY(s * Math.PI / 2).translate(s * (W + 0.02), 7, 0), '#5d5446');
  }
  k.s = SURF.stone;
  k.box(2 * W + 1, 1.2, D + 1, 0, H + 0.6, 0, '#e3d8c2', g);
  k.box(2 * W, 0.9, D, 0, H + 1.65, 0, relief, g);
  k.box(2 * W - 0.2, 4.4, D - 0.2, 0, H + 4.3, 0, stone, g);
  k.box(2 * W + 0.6, 0.6, D + 0.6, 0, H + 6.8, 0, '#e3d8c2', g);
  for (let i = 0; i < 15; i++) for (const s of [-1, 1]) k.box(0.9, 1.1, 0.2, -W + 1 + i * 1.75, H + 4.6, s * (D / 2 + 0.05), '#d2c4a8');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.box(5, 7.5, 0.4, sx * 8.3, 6, sz * (D / 2 + 0.1), relief, g);
    k.box(5, 3.4, 0.3, sx * 8.3, 16.2, sz * (D / 2 + 0.1), relief, g);
  }
}

// ==================== Токио ====================

/** Сидящий бронзовый пёс на постаменте, мордой к +X */
function hachiko(k: Kit) {
  const b = '#6b5a3e';
  k.box(1.3, 1.3, 0.9, 0, 0.65, 0, '#9a948a', 1, SURF.stone);
  k.s = SURF.metal;
  k.add(new THREE.SphereGeometry(0.33, 14, 10).scale(1.25, 1, 0.85).translate(-0.15, 1.62, 0), b);
  k.add(new THREE.SphereGeometry(0.27, 14, 10).scale(1, 1.35, 0.9).translate(0.13, 1.9, 0), b);
  k.add(new THREE.SphereGeometry(0.2, 14, 10).translate(0.24, 2.28, 0), b);
  k.add(new THREE.BoxGeometry(0.2, 0.12, 0.14).translate(0.43, 2.23, 0), b);
  k.add(new THREE.ConeGeometry(0.07, 0.17, 6).translate(0.2, 2.5, 0.1), b);
  k.add(new THREE.ConeGeometry(0.07, 0.15, 6).rotateZ(-0.7).translate(0.27, 2.44, -0.11), b);
  for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(0.05, 0.06, 0.5, 6).translate(0.24, 1.55, s * 0.09), b);
  k.add(new THREE.TorusGeometry(0.11, 0.04, 6, 10, Math.PI * 1.3).rotateY(Math.PI / 2).translate(-0.47, 1.62, 0), b);
}

/** Дом у перекрёстка Сибуя с огромными светящимися экранами */
function screens(k: Kit) {
  const body = ['#3b3f4a', '#4a4550', '#3a4552'][k.n % 3]!;
  k.box(10, 26, 22, 0, 13, 0, body, 1, SURF.plaster);
  k.add(new THREE.PlaneGeometry(20, 3.2).rotateY(Math.PI / 2).translate(5.02, 1.7, 0), k.night ? '#ffe7b3' : '#bfe6f0', glow(k, 1, 2.6));
  const bands = 6, a = NEON[k.n % NEON.length]!, c = NEON[(k.n + 2) % NEON.length]!;
  for (let i = 0; i < bands; i++) k.add(new THREE.PlaneGeometry(16, 9 / bands).rotateY(Math.PI / 2).translate(5.04, 10 + (i + 0.5) * (9 / bands), 0), i % 2 ? a : c, glow(k, 1.5, 3.6));
  k.box(0.4, 9.6, 16.6, 5.1, 14.5, 0, '#1d1a2b', 1, SURF.metal);
  k.add(new THREE.PlaneGeometry(7, 5).rotateY(Math.PI / 2).translate(5.04, 21.5, -5), NEON[(k.n + 4) % NEON.length]!, glow(k, 1.4, 3.4));
  windows(k, 5, 3.6, 2, 3, 5, 20, 2.4, 1.6, '#4a5a70', undefined, 0.7);
  k.box(4, 3, 6, -2, 27.5, 4, '#6d7177', 1, SURF.metal);
}

/** Стеклянная высотка у станции Сибуя: рёбра и открытая корона на крыше */
function sqtower(k: Kit) {
  const gl = k.night ? '#24304a' : '#5d7a99', fin = '#c8d0d8', h = 88;
  k.box(15, h, 15, 0, h / 2, 0, gl, 1, SURF.glass);
  for (let c = 0; c <= 6; c++) for (const s of [-1, 1]) {
    k.box(0.3, h, 0.3, 7.6, h / 2, -7.5 + c * 2.5, fin, 1, SURF.metal);
    k.box(0.3, h, 0.3, -7.5 + c * 2.5, h / 2, s * 7.6, fin, 1, SURF.metal);
  }
  if (k.night) windows(k, 7.55, 1, 30, 2.9, 6, 14, 1.8, 1.4, gl, undefined, 0.35);
  for (const s of [-1, 1]) { k.box(15.4, 0.6, 0.6, 0, h + 4, s * 7.4, fin, glow(k, 1, 2.4), SURF.metal); k.box(0.6, 0.6, 15.4, s * 7.4, h + 4, 0, fin, glow(k, 1, 2.4), SURF.metal); }
  for (const [x, z] of [[-7.4, -7.4], [7.4, -7.4], [-7.4, 7.4], [7.4, 7.4]] as const) k.box(0.5, 4, 0.5, x, h + 2, z, fin, 1, SURF.metal);
  k.add(new THREE.SphereGeometry(0.4, 8, 6).translate(0, h + 1, 0), '#ff4a3d', glow(k, 1.5, 5));
}

/** Парк Мияшита: длинный низкий дом с садом и деревьями на крыше и скалодромом на торце */
function miyashita(k: Kit) {
  const wall = '#d8d4cc', len = 110;
  k.box(12, 11, len, 0, 5.5, 0, wall, 1, SURF.plaster);
  for (const y of [2, 7]) k.add(new THREE.PlaneGeometry(len - 4, 2.6).rotateY(Math.PI / 2).translate(6.02, y, 0), k.night ? '#ffe2a6' : '#9ec3d6', glow(k, 1, 2.4), SURF.glass);
  k.box(12.4, 0.6, len + 0.4, 0, 11.2, 0, '#5d9a4a', 1, SURF.leaves);
  k.box(0.2, 1.1, len, 6.1, 12, 0, '#c9d0d6', 1, SURF.metal);
  for (let i = 0; i < 12; i++) treeAt(k, -2 + (i % 2) * 3, -50 + i * 9, 1.6, 1.5, pick(['#4d9a4f', '#5aa356', '#3f8f4a']));
  k.box(0.4, 9, 7, 6.2, 4.8, len / 2 - 6, '#f0f0f0');
  for (let i = 0; i < 24; i++) k.box(0.3, 0.35, 0.35, 6.45, 1 + (i % 6) * 1.4, len / 2 - 9 + Math.floor(i / 6) * 1.6, NEON[i % NEON.length]!, glow(k, 1, 2));
}

/** Дзельковы Омотэсандо: высокие деревья с вытянутыми кронами */
function zelkova(k: Kit) {
  for (let i = 0; i < 5; i++) treeAt(k, -(i % 2) * 2.5, -16 + i * 8, 4.5, 2, pick(['#3d8a45', '#4b9650']), 1.5);
}

/** Ворота улицы Такэсита: два столба и яркая вывеска с шарами, без надписей */
function takeshita(k: Kit) {
  const pink = '#ff6fa5', gold = '#ffd84d';
  for (const s of [-1, 1]) k.box(0.5, 6.2, 0.5, 0, 3.1, s * 4.6, '#e9e4ee', 1, SURF.metal);
  k.box(0.5, 2.4, 9.8, 0, 6.2, 0, pink, glow(k, 1.1, 2.6), SURF.glaze);
  k.box(0.56, 0.3, 10, 0, 7.45, 0, gold, glow(k, 1.1, 2.6));
  k.box(0.56, 0.3, 10, 0, 4.95, 0, gold, glow(k, 1.1, 2.6));
  for (let i = 0; i < 7; i++) k.add(new THREE.SphereGeometry(0.38, 12, 8).translate(0.35, 6.2, -3.9 + i * 1.3), NEON[i % NEON.length]!, glow(k, 1.4, 3.6), SURF.glaze);
  for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.6, 12, 8).translate(0, 8.1, s * 4.2), s < 0 ? '#7fd4ff' : '#ffe14d', glow(k, 1.2, 3), SURF.glaze);
}

/** Большие деревянные тории: проезд вдоль Z проходит между столбами */
function torii(k: Kit) {
  const wood = '#8a7058', dark = '#2b2522', half = 7.2;
  for (const s of [-1, 1]) {
    k.add(new THREE.CylinderGeometry(0.55, 0.65, 12, 16).translate(s * half, 6, 0), wood);
    k.add(new THREE.CylinderGeometry(0.75, 0.75, 0.8, 16).translate(s * half, 0.4, 0), dark, 1, SURF.metal);
  }
  k.box(2 * half + 3.4, 0.7, 0.7, 0, 9.4, 0, wood);
  k.box(2 * half + 2.4, 0.6, 1.1, 0, 11.05, 0, wood);
  k.box(2 * half + 4, 0.8, 1.4, 0, 11.75, 0, wood);
  for (const s of [-1, 1]) k.add(new THREE.BoxGeometry(2.4, 0.8, 1.4).rotateZ(s * 0.12).translate(s * (half + 2.9), 11.95, 0), wood);
  k.box(0.6, 1.4, 0.5, 0, 10.2, 0, wood);
}

// ==================== Астана ====================

/** Золотая башня-цилиндр у Ак Орды */
function goldtower(k: Kit) {
  const gold = '#d6a93a', band = '#a87d22', h = 56, r = 9;
  k.add(new THREE.CylinderGeometry(r, r, h, 36).translate(0, h / 2, 0), gold, glow(k, 1.15, 1.5), SURF.metal);
  for (let i = 1; i < 18; i++) {
    const on = k.night && i % 3 !== 0;
    k.add(new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.7, 36, 1, true).translate(0, i * 3.1, 0), on ? '#ffd98a' : band, on ? 2.6 : 1, on ? SURF.paint : SURF.glass);
  }
  k.add(new THREE.CylinderGeometry(r + 0.4, r + 0.4, 1, 36).translate(0, h + 0.5, 0), '#e8c35a', 1, SURF.metal);
  k.box(10, 6, 30, -6, 3, 0, '#e6e2da', 1, SURF.plaster);
}

/** Транспортная башня: высокий голубой корпус со скошенным верхом, похож на зажигалку */
function lighter(k: Kit) {
  const gl = k.night ? '#24406a' : '#3f8fc8', h = 74;
  k.add(new THREE.CylinderGeometry(7, 7, h, 28).scale(1, 1, 1.7).translate(0, h / 2, 0), gl, 1, SURF.glass);
  for (let i = 1; i < 24; i++) k.add(new THREE.CylinderGeometry(7.05, 7.05, 0.25, 28, 1, true).scale(1, 1, 1.7).translate(0, i * 3, 0), '#d6e2ec', 1, SURF.metal);
  k.add(new THREE.CylinderGeometry(6.4, 7, 10, 28).scale(1, 1, 1.7).translate(-1.2, h + 5, 0), '#eef2f6', glow(k, 1, 1.8), SURF.glaze);
  k.add(new THREE.BoxGeometry(14, 1, 24).rotateZ(0.3).translate(-1.5, h + 10.5, 0), '#d7b45a', glow(k, 1.1, 2), SURF.metal);
  if (k.night) windows(k, 6.9, 2, 22, 3, 5, 18, 1.8, 1.4, gl, undefined, 0.4);
}

/** Национальный архив: голубой стеклянный купол-«яйцо» на светлом основании */
function archive(k: Kit) {
  k.add(new THREE.CylinderGeometry(15, 15.5, 6, 32).translate(0, 3, 0), '#eef0f2', 1, SURF.plaster);
  k.add(new THREE.PlaneGeometry(20, 3).rotateY(Math.PI / 2).translate(14.9, 3, 0), k.night ? '#ffe2a6' : '#7fb8dc', glow(k, 1, 2.4));
  k.add(new THREE.SphereGeometry(12, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.65, 1).translate(0, 6, 0), k.night ? '#3a6fa8' : '#4f90c8', glow(k, 1, 1.7), SURF.glass);
  for (let i = 1; i < 7; i++) { const t = i / 7, y = 6 + t * 19.8, r = 12 * Math.sqrt(1 - t * t) + 0.08; k.add(new THREE.TorusGeometry(r, 0.12, 4, 32).rotateX(Math.PI / 2).translate(0, y, 0), '#dfe8f0', 1, SURF.metal); }
}

/** «Северное сияние»: три волнистые светло-зелёные башни разной высоты */
function nlights(k: Kit) {
  const gl = k.night ? '#3e7e70' : '#8fd1b8';
  ([[0, -18, 30], [-6, 0, 36], [0, 18, 33]] as const).forEach(([x, z, n], t) => {
    for (let j = 0; j < n; j++) {
      const w = Math.sin(j * 0.32 + t * 1.7) * 1.4, y = j * 2.2;
      const on = k.night && Math.random() < 0.35;
      k.add(new THREE.CylinderGeometry(5.2, 5.2, 1.6, 22).scale(1.5, 1, 1).translate(x + w, y + 0.8, z), on ? pick(WARM) : gl, on ? 2.4 : 1, on ? SURF.paint : SURF.glass);
      k.add(new THREE.CylinderGeometry(5.35, 5.35, 0.6, 22).scale(1.5, 1, 1).translate(x + w, y + 1.9, z), '#e8f2ee', 1, SURF.plaster);
    }
    k.add(new THREE.CylinderGeometry(1.5, 4.5, 5, 22).scale(1.5, 1, 1).translate(x + Math.sin(n * 0.32 + t * 1.7) * 1.4, n * 2.2 + 2.5, z), '#c9eadc', glow(k, 1, 2), SURF.glaze);
  });
}

/** Арка «КазМунайГаза»: два одинаковых дома, наверху соединённые аркой над бульваром */
function kmgarch(k: Kit) {
  const wall = '#d9e6ee', gl = k.night ? '#2b3a5c' : '#4f86b4', gold = '#d7b45a', h = 46, inner = 9;
  for (const s of [-1, 1]) {
    const cx = s * (inner + 6);
    k.box(12, h, 22, cx, h / 2, 0, wall, 1, SURF.plaster);
    k.box(12.4, 0.8, 22.4, cx, h + 0.4, 0, gold, glow(k, 1.1, 2), SURF.metal);
    if (s < 0) windows(k, -inner, 1, 15, 2.9, 6, 20, 2.2, 1.8, gl, undefined, 0.5);
    else windowsBack(k, inner, 1, 15, 2.9, 6, 20, 2.2, 1.8, gl, 0.5);
  }
  // арка: полукольцо с проёмом под ним
  const ring = new THREE.Shape();
  ring.absarc(0, 0, inner + 0.2, 0, Math.PI, false);
  ring.lineTo(-inner + 2.2, 0);
  ring.absarc(0, 0, inner - 2.2, Math.PI, 0, true);
  ring.lineTo(inner + 0.2, 0);
  k.add(new THREE.ExtrudeGeometry(ring, { depth: 20, bevelEnabled: false, curveSegments: 20 }).translate(0, 32, -10), wall, 1, SURF.plaster);
  k.box(2 * inner + 0.4, 5, 20, 0, 43.5, 0, wall, 1, SURF.plaster);
  k.add(new THREE.PlaneGeometry(2 * inner - 1, 2.4).translate(0, 43.5, 10.02), k.night ? '#ffd98a' : gl, glow(k, 1, 2.6), SURF.glass);
  k.add(new THREE.TorusGeometry(inner + 0.25, 0.25, 6, 24, Math.PI).translate(0, 32, 10.05), gold, glow(k, 1.1, 2.2), SURF.metal);
}

// ==================== Шымкент ====================

/** Стела на площади: светлый столб на ступенях с золотым навершием */
function stele(k: Kit) {
  for (let i = 0; i < 3; i++) k.box(8 - i * 2, 0.6, 8 - i * 2, 0, 0.3 + i * 0.6, 0, '#e2d6c2', 1, SURF.stone);
  k.add(frustum(1.3, 1.3, 0.55, 20).translate(0, 1.8 + 10, 0), '#f1ece2', glow(k, 1, 1.6), SURF.stone);
  k.add(new THREE.TorusGeometry(1.4, 0.2, 8, 24).translate(0, 22.8, 0), '#e5b53a', glow(k, 1.2, 2.6), SURF.metal);
  k.add(new THREE.SphereGeometry(0.6, 14, 10).translate(0, 22.8, 0), '#e5b53a', glow(k, 1.2, 2.6), SURF.metal);
  for (const s of [-1, 1]) k.box(0.3, 14, 0.2, 1.05, 9, s * 0.62, '#1fa7b8', 1, SURF.glaze);
}

/** Железный пешеходный мост над дорогой: настил, фермы и лестницы по краям */
function bridge(k: Kit) {
  const iron = '#2f6f7a', y = 6.6, span = 34;
  k.s = SURF.metal;
  k.box(span, 0.5, 4, 0, y, 0, iron);
  for (const s of [-1, 1]) {
    k.box(span, 0.25, 0.25, 0, y + 2.6, s * 1.9, iron);
    for (let i = 0; i <= 12; i++) {
      const x = -span / 2 + (i * span) / 12;
      k.box(0.18, 2.6, 0.18, x, y + 1.3, s * 1.9, iron);
      if (i < 12) beam(k, V(x, y + 0.2, s * 1.9), V(x + span / 12, y + 2.6, s * 1.9), 0.07, iron, 1, 4);
    }
  }
  for (const s of [-1, 1]) {
    k.box(3, y, 4, s * (span / 2 + 1.5), y / 2, 0, '#e2d6c2', 1, SURF.stone);
    for (let i = 0; i < 8; i++) k.box(1.6, 0.3, 4, s * (span / 2 + 3.5 + i * 0.6), y - 0.8 * i - 0.4, 0, '#cfc2a8', 1, SURF.stone);
  }
  if (k.night) for (let i = 0; i < 9; i++) k.add(new THREE.SphereGeometry(0.15, 6, 4).translate(-span / 2 + 2 + i * 3.75, y - 0.35, 0), '#ffe9a8', 5);
}

/** Вход в парк: два столба в бирюзовой плитке и арка с золотым кругом */
function parkgate(k: Kit) {
  const tile = '#1fa7b8', sand = '#e8d3a8', gold = '#e5b53a';
  for (const s of [-1, 1]) {
    k.box(2.4, 12, 2.4, s * 8.4, 6, 0, sand, 1, SURF.stone);
    for (const y of [2, 6, 10]) k.box(2.5, 0.6, 2.5, s * 8.4, y, 0, tile, 1, SURF.glaze);
    k.box(3, 0.6, 3, s * 8.4, 12.3, 0, gold, glow(k, 1.1, 2), SURF.metal);
  }
  k.add(new THREE.TorusGeometry(8.4, 0.8, 10, 28, Math.PI).translate(0, 12, 0), tile, glow(k, 1, 1.6), SURF.glaze);
  k.add(new THREE.TorusGeometry(8.4, 0.3, 6, 28, Math.PI).translate(0, 12, 0.85), gold, glow(k, 1.1, 2.4), SURF.metal);
  k.add(new THREE.TorusGeometry(1.6, 0.25, 8, 24).translate(0, 21, 0), gold, glow(k, 1.2, 2.6), SURF.metal);
  for (let i = 0; i < 4; i++) k.add(new THREE.BoxGeometry(3.2, 0.12, 0.12).rotateZ((i * Math.PI) / 4).translate(0, 21, 0), gold, glow(k, 1.2, 2.6), SURF.metal);
}

/** Золотой шанырак — венец юрты — на наклонных опорах */
function shanyrak(k: Kit) {
  const gold = '#e5b53a', y = 12, r = 4;
  k.add(new THREE.CylinderGeometry(8, 8.4, 1, 32).translate(0, 0.5, 0), '#e2d6c2', 1, SURF.stone);
  k.s = SURF.metal;
  const g = glow(k, 1.2, 2.6);
  k.add(new THREE.TorusGeometry(r, 0.35, 10, 40).rotateX(Math.PI / 2).translate(0, y, 0), gold, g);
  for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    for (const d of [-1.1, 0, 1.1]) {
      const c = Math.cos(a), s = Math.sin(a), px = -s * d, pz = c * d, half = Math.sqrt(r * r - d * d);
      beam(k, V(px - c * half, y, pz - s * half), V(px, y + 1.2, pz), 0.12, gold, g, 5);
      beam(k, V(px, y + 1.2, pz), V(px + c * half, y, pz + s * half), 0.12, gold, g, 5);
    }
  }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; beam(k, V(Math.cos(a) * 7, 1, Math.sin(a) * 7), V(Math.cos(a) * r, y, Math.sin(a) * r), 0.22, gold, g, 6); }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; beam(k, V(Math.cos(a) * r, y, Math.sin(a) * r), V(Math.cos(a) * (r + 1.4), y - 0.5, Math.sin(a) * (r + 1.4)), 0.07, gold, g, 4); }
}

/** Флагшток 50 м с флагом Казахстана: солнце с лучами, парящий орёл и орнамент у древка */
function flagpole(k: Kit) {
  const h = 50, blue = '#00afca', gold = '#fec50c', fw = 14, fh = 7, fy = h - 4.5, x0 = 0.25, g = glow(k, 1.15, 2.2);
  k.add(new THREE.CylinderGeometry(0.22, 0.4, h, 10).translate(0, h / 2, 0), '#dfe4e8', 1, SURF.metal);
  k.add(new THREE.SphereGeometry(0.5, 10, 8).translate(0, h + 0.4, 0), gold, glow(k, 1.2, 2.4), SURF.metal);
  k.add(new THREE.CylinderGeometry(3, 3.4, 1, 20).translate(0, 0.5, 0), '#e2d6c2', 1, SURF.stone);
  // обе стороны полотна: рисунок на обороте на тех же местах, просто смотрит назад
  for (const f of [1, -1]) {
    const face = (geo: THREE.BufferGeometry, x: number, y: number, dz: number) => (f < 0 ? geo.rotateY(Math.PI) : geo).translate(x, y, dz * f);
    k.add(face(new THREE.PlaneGeometry(fw, fh), x0 + fw / 2, fy, 0.01), blue, glow(k, 1, 1.6));
    const cx = x0 + fw * 0.5, cy = fy + 0.7;
    k.add(face(new THREE.CircleGeometry(1.1, 20), cx, cy, 0.04), gold, g);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      k.add(face(new THREE.CircleGeometry(0.22, 3).rotateZ(a), cx + Math.cos(a) * 1.65, cy + Math.sin(a) * 1.65, 0.04), gold, g);
    }
    for (const s of [-1, 1]) k.add(face(new THREE.BoxGeometry(4.2, 0.35, 0.01).rotateZ(s * 0.14), cx + s * 2.05, fy - 1.5, 0.04), gold, g);
    for (let i = 0; i < 6; i++) k.add(face(new THREE.CircleGeometry(0.4, 4), x0 + 0.8, fy - fh / 2 + 0.6 + i * 1.15, 0.04), gold, g);
  }
}

const BUILDERS: Record<string, (k: Kit) => void> = {
  flatiron, empire, library, rockefeller, stpatrick, park,
  concorde, petitpalais, grandpalais, grove, fountain: (k) => fountainAt(k, 0, 0, 4), arc,
  hachiko, screens, sqtower, miyashita, zelkova, takeshita, torii,
  goldtower, lighter, archive, nlights, kmgarch,
  stele, bridge, parkgate, shanyrak, flagpole,
};
export const landmarkBuilder = (kind: string) => BUILDERS[kind];
/** Через эти постройки пробегаешь насквозь: у них есть тень на дороге */
export const PASS_UNDER = new Set(['arc', 'torii', 'kmgarch', 'bridge', 'parkgate']);
