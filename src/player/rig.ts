import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTex, mat } from '../world/materials';
import type { Character } from './characters';

export interface Rig {
  root: THREE.Group; hips: THREE.Group; chest: THREE.Group; head: THREE.Group;
  /** [левая, правая] */
  legs: { thigh: THREE.Group; knee: THREE.Group }[];
  arms: { shoulder: THREE.Group; elbow: THREE.Group }[];
  tail: THREE.Group | null;
}

// Одинаковые детали разных персонажей делят одну геометрию
const geos = new Map<string, THREE.BufferGeometry>();
function shared(key: string, make: () => THREE.BufferGeometry) {
  let g = geos.get(key);
  if (!g) geos.set(key, (g = make()));
  return g;
}
const cyl = (a: number, b: number, h: number, n = 12) => shared(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
const ball = (r: number, w = 12, h = 9) => shared(`s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
const box = (a: number, b: number, c: number) => shared(`b${a},${b},${c}`, () => new THREE.BoxGeometry(a, b, c));
/** Скруглённые части тела: руки и ноги без резких торцов */
const capsule = (r: number, len: number) => shared(`k${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 14));
const rounded = (a: number, b: number, c: number, r: number) => shared(`r${a},${b},${c},${r}`, () => new RoundedBoxGeometry(a, b, c, 3, r));
/** Торс с талией, грудью и покатыми плечами */
const torso = () => shared('torso', () => new THREE.LatheGeometry(
  [[0.17, -0.28], [0.185, -0.2], [0.175, -0.08], [0.195, 0.06], [0.222, 0.18], [0.218, 0.24], [0.17, 0.28], [0.08, 0.3], [0, 0.305]].map(([x, y]) => new THREE.Vector2(x, y)), 24));
const torus = (r: number, t: number, arc = Math.PI * 2) => shared(`t${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 8, 24, arc));
/** Часть сферы для волос; gap — вырез спереди под лицо */
const cap = (r: number, theta: number, gap = false) => shared(`h${r},${theta},${gap}`, () =>
  new THREE.SphereGeometry(r, 20, 14, gap ? (7 * Math.PI) / 4 : 0, gap ? 1.5 * Math.PI : Math.PI * 2, 0, theta));

/** Персонаж смотрит в -Z: в забеге мы видим его со спины. */
export function buildRig(c: Character): Rig {
  const root = new THREE.Group(), metal = !!c.robot;
  const skin = metal ? mat(c.skin, { metalness: 0.12, roughness: 0.4 }) : mat(c.skin, { roughness: 0.6 });
  const top = mat(c.top, metal ? { metalness: 0.12, roughness: 0.4 } : { roughness: 0.8 });
  const bottom = mat(c.bottom, metal ? { metalness: 0.12, roughness: 0.45 } : { roughness: 0.85 });
  const shoe = mat(c.shoes, { roughness: 0.5 }), hair = mat(c.hair, { roughness: 0.95 });
  const glow = metal ? mat(c.accCol, { emissive: c.accCol, emissiveIntensity: 1.1 }) : null;
  const acc = glow ?? mat(c.accCol, { roughness: 0.5 });
  const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.castShadow = true; p.add(me); return me;
  };
  const group = (p: THREE.Object3D, x: number, y: number, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

  const hips = group(root, 0, 0.95);
  add(hips, cyl(0.188, 0.192, 0.22, 16), bottom).scale.z = 0.72;
  if (c.outfit === 'skirt') add(hips, cyl(0.185, 0.3, 0.26, 16), bottom, 0, -0.1).scale.z = 0.85;

  const legSkin = c.shorts ? skin : bottom;
  const legs = [-1, 1].map((s) => {
    const thigh = group(hips, s * 0.1, -0.05);
    add(thigh, capsule(0.074, 0.3), c.outfit === 'skirt' ? skin : bottom, 0, -0.22);
    const knee = group(thigh, 0, -0.44);
    add(knee, ball(0.059, 10, 8), legSkin);
    add(knee, capsule(0.056, 0.29), legSkin, 0, -0.2);
    if (c.shorts) add(knee, cyl(0.054, 0.054, 0.08, 10), mat('#fff8ef'), 0, -0.36);
    const foot = add(knee, rounded(0.13, 0.1, 0.28, 0.04), shoe, 0, -0.43, -0.05);
    add(foot, box(0.135, 0.025, 0.28), mat(c.shoes === '#ff5a36' ? '#fff8ef' : '#ff5a36'), 0, -0.045);
    return { thigh, knee };
  });

  const chest = group(hips, 0, 0.08);
  add(chest, torso(), top, 0, 0.28).scale.z = 0.66;
  dress(c, chest, add, acc);

  const sleeve = c.outfit === 'tank' || c.outfit === 'jersey' ? skin : top;
  const forearm = c.outfit === 'hoodie' ? top : skin;
  const arms = [-1, 1].map((s) => {
    const shoulder = group(chest, s * 0.26, 0.5);
    add(shoulder, ball(0.075, 10, 8), c.outfit === 'tank' ? skin : top);
    add(shoulder, capsule(0.06, 0.19), sleeve, 0, -0.15);
    const elbow = group(shoulder, 0, -0.3);
    add(elbow, capsule(0.048, 0.18), forearm, 0, -0.135);
    add(elbow, ball(0.058, 10, 8), skin, 0, -0.3);
    return { shoulder, elbow };
  });

  const head = group(chest, 0, 0.66);
  add(head, cyl(0.055, 0.065, 0.12, 10), skin, 0, -0.04);
  let tail: THREE.Group | null = null;
  if (metal) {
    const dark = mat('#1b2a33');
    add(head, box(0.32, 0.28, 0.3), skin, 0, 0.14);
    add(head, box(0.26, 0.09, 0.02), dark, 0, 0.15, -0.152);
    add(head, cyl(0.012, 0.012, 0.2, 6), bottom, 0, 0.38);
    add(head, ball(0.04, 10, 8), acc, 0, 0.49);
    for (const s of [-1, 1]) {
      add(head, ball(0.028, 10, 8), acc, s * 0.06, 0.15, -0.16);
      add(head, cyl(0.06, 0.06, 0.04, 14), bottom, s * 0.17, 0.14).rotation.z = Math.PI / 2;
    }
  } else {
    add(head, ball(0.16, 32, 24), skin, 0, 0.12);
    add(head, ball(0.022, 8, 6), skin, 0, 0.09, -0.16);
    for (const s of [-1, 1]) {
      add(head, ball(0.021, 8, 6), mat('#1b141d', { roughness: 0.3 }), s * 0.055, 0.13, -0.148);
      add(head, ball(0.035, 8, 6), skin, s * 0.158, 0.11);
    }
    // улыбка
    const smile = add(head, torus(0.035, 0.006, Math.PI), mat('#7a2e2e'), 0, 0.065, -0.152); smile.rotation.z = Math.PI;
    tail = hairdo(c, head, add, group, hair);
    headgear(c, head, add, acc);
  }
  return { root, hips, chest, head, legs, arms, tail };
}

type Add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number) => THREE.Mesh;

function dress(c: Character, chest: THREE.Group, add: Add, acc: THREE.Material) {
  const cream = mat('#fff8ef');
  const ring = (y: number, m: THREE.Material) => { add(chest, cyl(0.222, 0.215, 0.06, 16), m, 0, y).scale.z = 0.67; };
  switch (c.outfit) {
    case 'tank': ring(0.36, cream); break;
    case 'skirt': ring(0.4, mat(c.bottom)); ring(0.28, mat(c.bottom)); break;
    case 'tee': ring(0.3, mat('#ffc83d')); break;
    case 'jersey': {
      const num = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.8, map: canvasTex(128, 128, (x) => {
        x.fillStyle = '#fff8ef'; x.font = '900 110px "Rubik Variable", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('7', 64, 70);
      }) });
      const plane = shared('num', () => new THREE.PlaneGeometry(0.26, 0.26));
      add(chest, plane, num, 0, 0.32, 0.151).castShadow = false;
      const front = add(chest, plane, num, 0, 0.32, -0.151); front.rotation.y = Math.PI; front.castShadow = false;
      ring(0.03, cream);
      break;
    }
    case 'hoodie': {
      const hood = add(chest, ball(0.15, 14, 10), mat(c.top, { roughness: 0.8 }), 0, 0.55, 0.12); hood.scale.set(1.15, 0.75, 0.7);
      add(chest, box(0.22, 0.12, 0.03), mat('#f0b52c', { roughness: 0.85 }), 0, 0.14, -0.13);
      break;
    }
    case 'metal': {
      add(chest, box(0.2, 0.14, 0.04), mat('#1b2a33', { emissive: c.accCol, emissiveIntensity: 0.25 }), 0, 0.34, -0.15);
      add(chest, box(0.24, 0.28, 0.1), mat(c.bottom, { metalness: 0.12, roughness: 0.45 }), 0, 0.32, 0.17);
      for (const s of [-1, 1]) add(chest, cyl(0.03, 0.03, 0.03, 10), acc, s * 0.06, 0.38, 0.22).rotation.x = Math.PI / 2;
      break;
    }
  }
  if (c.acc === 'backpack') {
    const b = mat(c.accCol, { roughness: 0.7 });
    add(chest, box(0.3, 0.36, 0.15), b, 0, 0.3, 0.2);
    add(chest, box(0.22, 0.14, 0.04), mat('#b82a36', { roughness: 0.7 }), 0, 0.22, 0.285);
    for (const s of [-1, 1]) add(chest, box(0.045, 0.4, 0.02), b, s * 0.12, 0.34, -0.148);
  }
}

function hairdo(c: Character, head: THREE.Group, add: Add, group: (p: THREE.Object3D, x: number, y: number, z?: number) => THREE.Group, hair: THREE.Material) {
  const scalp = (theta: number, tilt: number, gap = false) => { const m = add(head, cap(0.172, theta, gap), hair, 0, 0.12); m.rotation.x = tilt; return m; };
  if (c.style === 'pony') {
    scalp(Math.PI * 0.55, 0.45);
    const tail = group(head, 0, 0.2, 0.15); tail.rotation.x = -0.5;
    add(tail, ball(0.06, 10, 8), hair); add(tail, cyl(0.055, 0.02, 0.32, 10), hair, 0, -0.16, 0.02);
    return tail;
  }
  if (c.style === 'short') scalp(Math.PI * 0.5, 0.35);
  if (c.style === 'puffs') { scalp(Math.PI * 0.5, 0.3); for (const s of [-1, 1]) add(head, ball(0.1, 14, 10), hair, s * 0.13, 0.27, 0.02); }
  if (c.style === 'mohawk') {
    scalp(Math.PI * 0.42, 0.3).scale.set(0.98, 0.9, 0.98);
    for (let i = 0; i < 4; i++) { const s = add(head, box(0.05, 0.14, 0.1), hair, 0, 0.3 - Math.abs(i - 1) * 0.025, -0.09 + i * 0.075); s.rotation.x = 0.25 + i * 0.22; }
  }
  if (c.style === 'bob') { scalp(Math.PI * 0.72, 0.1, true); scalp(Math.PI * 0.42, 0.22).scale.setScalar(1.02); }
  return null;
}

function headgear(c: Character, head: THREE.Group, add: Add, acc: THREE.Material) {
  if (c.acc === 'band') add(head, torus(0.166, 0.024), acc, 0, 0.17).rotation.x = Math.PI / 2 + 0.25;
  if (c.acc === 'cap') { add(head, cap(0.178, Math.PI * 0.45), acc, 0, 0.13); add(head, box(0.22, 0.02, 0.16), acc, 0, 0.2, -0.2); }
  if (c.acc === 'phones') {
    add(head, torus(0.185, 0.018, Math.PI), acc, 0, 0.12);
    for (const s of [-1, 1]) add(head, cyl(0.065, 0.065, 0.05, 14), acc, s * 0.18, 0.1).rotation.z = Math.PI / 2;
  }
  if (c.acc === 'glasses') {
    for (const s of [-1, 1]) add(head, torus(0.042, 0.009), acc, s * 0.058, 0.13, -0.158);
    add(head, box(0.03, 0.01, 0.01), acc, 0, 0.135, -0.165);
  }
}
