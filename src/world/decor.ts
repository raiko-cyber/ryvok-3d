import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_W } from '../game/balance';
import { pick, rnd } from '../util';
import { BIG, CITY_KINDS, cityBuilder, type Theme } from './cities';
import { landmarkBuilder, PASS_UNDER } from './landmarks';
import { leafy, paint } from './materials';
import { cityMaterial, SURF } from './surfaces';
import type { WorldDef } from './worlds';

/** Свои предметы есть у каждого мира; у городов мира — ещё и в cities.ts */
type Kind = string;
export interface KindDef { kind: Kind; count: number; variants: number; near: number; far: number; scale: [number, number];
  /** Стоит ровным рядом вдоль улицы лицом к дороге на расстоянии near */
  row?: boolean }

const KINDS: Record<WorldDef['decor'], KindDef[]> = {
  desert: [
    { kind: 'cactus', count: 30, variants: 3, near: 1.4, far: 24, scale: [0.75, 1.3] },
    { kind: 'rock', count: 22, variants: 3, near: 1.5, far: 26, scale: [0.6, 1.5] },
    { kind: 'bush', count: 20, variants: 2, near: 1.1, far: 16, scale: [0.8, 1.4] },
    { kind: 'mesa', count: 9, variants: 2, near: 17, far: 42, scale: [0.8, 1.6] },
  ],
  city: [
    { kind: 'house', count: 24, variants: 6, near: 8.4, far: 8.4, scale: [1, 1], row: true },
    { kind: 'tower', count: 12, variants: 3, near: 21, far: 21, scale: [1, 1], row: true },
    { kind: 'lamp', count: 14, variants: 1, near: 0.75, far: 0.75, scale: [1, 1], row: true },
    { kind: 'tree', count: 28, variants: 2, near: 2.5, far: 2.5, scale: [0.85, 1.15], row: true },
    { kind: 'bench', count: 12, variants: 1, near: 1.5, far: 1.5, scale: [1, 1], row: true },
    { kind: 'tulips', count: 26, variants: 2, near: 1.1, far: 3.4, scale: [0.8, 1.2] },
    { kind: 'yurt', count: 4, variants: 1, near: 3.1, far: 3.1, scale: [1, 1], row: true },
  ],
  snow: [
    { kind: 'pine', count: 58, variants: 3, near: 1.8, far: 30, scale: [0.75, 1.45] },
    { kind: 'srock', count: 16, variants: 2, near: 1.5, far: 24, scale: [0.6, 1.4] },
    { kind: 'drift', count: 20, variants: 1, near: 1.6, far: 20, scale: [0.7, 1.6] },
  ],
};
const NEAR_Z = 12, FAR_Z = -135;

const at = (g: THREE.BufferGeometry, x: number, y: number, z = 0) => g.translate(x, y, z);

const HOUSE_COLORS = ['#ff8a5c', '#ffd166', '#4fc3c7', '#f78fb3', '#8ecb6b', '#7fa8f5'];
let houseNo = 0;

export function buildKind(kind: Kind, night: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  /** glow > 1 — деталь светится ночью */
  const add = (g: THREE.BufferGeometry, color: string, glow = 1, surf = 0) => {
    const p = paint(g, color, surf);
    if (glow !== 1) { const a = p.attributes.color!.array as Float32Array; for (let i = 0; i < a.length; i++) a[i]! *= glow; }
    parts.push(p);
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, glow = 1, surf = 0) => add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, glow, surf);
  const city = cityBuilder(kind) ?? landmarkBuilder(kind);
  if (city) {
    // s — поверхность по умолчанию: строитель может переключить её перед серией деталей
    const kit = { night, n: houseNo++, s: 0 as number,
      add: (g: THREE.BufferGeometry, c: string, glow = 1, surf?: number) => add(g, c, glow, surf ?? kit.s),
      box: (w: number, h: number, d: number, x: number, y: number, z: number, c: string, glow = 1, surf?: number) => box(w, h, d, x, y, z, c, glow, surf ?? kit.s) };
    city(kit); return finish(parts);
  }
  if (kind === 'house' || kind === 'tower') { building(kind === 'tower', night, houseNo++, box, add); return finish(parts); }
  if (kind === 'lamp') {
    box(0.24, 0.3, 0.24, 0, 0.15, 0, '#2c5f7c', 1, SURF.metal); box(0.1, 3.4, 0.1, 0, 1.8, 0, '#2c5f7c', 1, SURF.metal); box(0.95, 0.08, 0.08, 0.42, 3.5, 0, '#2c5f7c', 1, SURF.metal);
    add(new THREE.SphereGeometry(0.17, 8, 6).scale(1.5, 0.7, 1).translate(0.82, 3.42, 0), '#ffe9a8', night ? 6 : 1.2);
    return finish(parts);
  }
  if (kind === 'tree') {
    const c = pick(['#3fae5a', '#57bd4f']), h = rnd(1.1, 1.5);
    add(new THREE.CylinderGeometry(0.1, 0.15, h, 6).translate(0, h / 2, 0), '#8a5a3a');
    box(0.8, 0.22, 0.8, 0, 0.11, 0, '#e9dfd0');
    for (const [x, y, z, r] of [[0, 0.75, 0, 0.82], [0.45, 0.35, 0.2, 0.58], [-0.42, 0.4, -0.2, 0.6], [0.05, 1.3, -0.1, 0.5]] as const) add(leafy(r, x * 7 + z * 3).translate(x, h + y, z), c, 1, SURF.leaves);
    return finish(parts);
  }
  if (kind === 'bench') {
    for (const z of [-0.6, 0.6]) box(0.4, 0.4, 0.08, 0, 0.2, z, '#2c5f7c');
    box(0.46, 0.07, 1.5, 0, 0.44, 0, '#d9894f'); box(0.07, 0.4, 1.5, -0.24, 0.72, 0, '#d9894f');
    return finish(parts);
  }
  if (kind === 'tulips') {
    add(new THREE.CylinderGeometry(0.6, 0.66, 0.16, 8).translate(0, 0.08, 0), '#7a5136');
    const c = pick(['#ff3f4f', '#ffc83d', '#ff6fa5']);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.15 * Math.sqrt(i) + 0.03, x = Math.cos(a) * r, z = Math.sin(a) * r;
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 4).translate(x, 0.3, z), '#3fae5a');
      add(new THREE.ConeGeometry(0.085, 0.17, 5).rotateX(Math.PI).translate(x, 0.52, z), c);
    }
    return finish(parts);
  }
  if (kind === 'yurt') {
    add(new THREE.CylinderGeometry(1.25, 1.3, 1.15, 16).translate(0, 0.57, 0), '#fff4e2');
    add(new THREE.CylinderGeometry(1.31, 1.31, 0.2, 16).translate(0, 1.05, 0), '#e63946');
    add(new THREE.CylinderGeometry(0.32, 1.36, 0.75, 16).translate(0, 1.5, 0), '#ffffff');
    add(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 12).translate(0, 1.92, 0), '#13877f');
    box(0.12, 0.85, 0.62, 1.24, 0.43, 0, '#13877f', night ? 2 : 1);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; add(new THREE.CircleGeometry(0.1, 4).rotateY(Math.PI / 2).translate(1.325, 1.05, 0).rotateY(a), '#ffc83d'); }
    return finish(parts);
  }
  if (kind === 'cactus') {
    const c = pick(['#3f8f5a', '#4a9a5c', '#378353']), h = rnd(1.7, 3);
    add(at(new THREE.CylinderGeometry(0.22, 0.26, h, 8), 0, h / 2), c);
    add(at(new THREE.SphereGeometry(0.22, 8, 6), 0, h), c);
    for (const s of [-1, 1]) {
      const ay = rnd(h * 0.35, h * 0.62), ah = rnd(0.5, 0.9);
      add(at(new THREE.CylinderGeometry(0.13, 0.13, 0.42, 7).rotateZ(Math.PI / 2), s * 0.3, ay), c);
      add(at(new THREE.CylinderGeometry(0.13, 0.14, ah, 7), s * 0.5, ay + ah / 2), c);
      add(at(new THREE.SphereGeometry(0.135, 7, 5), s * 0.5, ay + ah), c);
    }
    add(at(new THREE.SphereGeometry(0.08, 6, 4), 0.06, h + 0.2), '#ff7aa2');
  } else if (kind === 'rock' || kind === 'srock') {
    const r = rnd(0.5, 1), sy = rnd(0.55, 0.9);
    add(at(new THREE.DodecahedronGeometry(r, 0).scale(1, sy, 1), 0, r * 0.5), kind === 'rock' ? pick(['#c98c5a', '#b5794f', '#d9a06a']) : '#8d97a3');
    add(at(new THREE.DodecahedronGeometry(r * 0.5, 0), r * 0.95, r * 0.22, 0.2), kind === 'rock' ? '#bd8354' : '#7f8a97');
    if (kind === 'srock') add(at(new THREE.DodecahedronGeometry(r * 0.82, 0).scale(1, 0.45, 1), 0, r * 0.5 + r * sy * 0.62), '#f8fbff');
  } else if (kind === 'bush') {
    const c = pick(['#8a9a4b', '#a08a4f']);
    for (let i = 0; i < 4; i++) add(at(new THREE.IcosahedronGeometry(rnd(0.2, 0.38), 0), rnd(-0.35, 0.35), 0.22, rnd(-0.3, 0.3)), c);
  } else if (kind === 'mesa') {
    let y = 0, r = rnd(4, 5.5);
    for (const c of ['#c4744f', '#d98e63', '#b9653f', '#e0a070']) {
      const h = rnd(1.4, 2.8);
      add(at(new THREE.CylinderGeometry(r * 0.94, r, h, 9), 0, y + h / 2), c);
      y += h; r *= rnd(0.8, 0.93);
    }
  } else if (kind === 'pine') {
    const h = rnd(2.6, 4.2), c = pick(['#1f6b4a', '#245c43', '#2d7a52']);
    add(at(new THREE.CylinderGeometry(0.12, 0.17, h * 0.28, 6), 0, h * 0.13), '#6b4a32');
    for (let i = 0; i < 3; i++) {
      const r = (1 - i * 0.25) * h * 0.28, y = h * (0.25 + i * 0.22);
      add(at(new THREE.ConeGeometry(r, h * 0.36, 8), 0, y + h * 0.18), c, 1, SURF.leaves);
      add(at(new THREE.ConeGeometry(r * 0.58, h * 0.21, 8), 0, y + h * 0.262), '#f8fbff', 1, SURF.leaves);
    }
  } else {
    add(at(new THREE.SphereGeometry(1, 10, 6).scale(1.5, 0.32, 1), 0, 0.02), '#ffffff');
    add(at(new THREE.SphereGeometry(0.7, 9, 5).scale(1.3, 0.3, 1), 1.1, 0, 0.3), '#eef4fb');
  }
  return finish(parts);
}
/** Знаменитое здание для горизонта: чуть растворено в дымке и не зависит от тумана сцены */
export function landmark(kind: string, night: boolean, fog: string, haze: number): THREE.Mesh {
  houseNo = 0;
  const g = buildKind(kind, night), a = g.attributes.color!.array as Float32Array, f = new THREE.Color(fog);
  for (let i = 0; i < a.length; i += 3) { a[i] = a[i]! * (1 - haze) + f.r * haze; a[i + 1] = a[i + 1]! * (1 - haze) + f.g * haze; a[i + 2] = a[i + 2]! * (1 - haze) + f.b * haze; }
  return new THREE.Mesh(g, cityMaterial({ fog: false }));
}
/** Здание с маршрута: свой материал, чтобы растворять его в дымке по расстоянию (см. RouteView в scenery.ts) */
export function routeMesh(kind: string, night: boolean): THREE.Mesh {
  houseNo = 0;
  const m = new THREE.Mesh(buildKind(kind, night), cityMaterial({ fog: false }));
  m.castShadow = PASS_UNDER.has(kind);
  m.frustumCulled = false;
  return m;
}
function finish(parts: THREE.BufferGeometry[]) {
  // нормали берём у самих деталей: шары и цилиндры остаются гладкими, а коробки — с чёткими гранями
  return mergeGeometries(parts)!;
}

type Box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, glow?: number, surf?: number) => void;
/** Дом фасадом к +X: этажи, окна, балконы, на первом этаже лавка с навесом, на торце — узор из ромбов. */
function building(tower: boolean, night: boolean, n: number, box: Box, add: (g: THREE.BufferGeometry, c: string, glow?: number, surf?: number) => void) {
  const color = HOUSE_COLORS[n % HOUSE_COLORS.length]!, trim = '#fff4e2', accent = HOUSE_COLORS[(n + 2) % HOUSE_COLORS.length]!;
  const floors = tower ? 9 + (n % 3) * 2 : 3 + (n % 3), fh = 1.5, base = 1.9, w = 6, len = tower ? 10 : 10.6, h = base + floors * fh, cols = 6;
  box(w, h, len, 0, h / 2, 0, color, 1, SURF.plaster);
  box(w + 0.4, 0.3, len + 0.4, 0, h + 0.1, 0, trim);
  box(w + 0.16, 0.16, len + 0.16, 0, base, 0, trim);
  if (tower) box(2.4, 1.4, 3, 0, h + 0.8, 0, trim);
  else if (n % 2) { add(new THREE.SphereGeometry(1.25, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(w / 2 - 1.6, h + 0.2, 0), '#2aa7b8'); add(new THREE.ConeGeometry(0.1, 0.7, 6).translate(w / 2 - 1.6, h + 1.7, 0), '#ffc83d'); }
  const lit = () => night && Math.random() < 0.6;
  const pane = (g: THREE.BufferGeometry) => { const on = lit(); add(g, on ? pick(['#ffd98a', '#ffc46b', '#fff0c2']) : night ? '#39406f' : pick(['#5aa9d6', '#6fb9e0', '#4d9ac9']), on ? 3.2 : 1, on ? 0 : SURF.glass); };
  for (let f = 0; f < floors; f++) {
    const y = base + f * fh + fh * 0.52;
    for (let c = 0; c < cols; c++) {
      const z = (c - (cols - 1) / 2) * (len / cols);
      add(new THREE.PlaneGeometry(1.06, 1.04).rotateY(Math.PI / 2).translate(w / 2 + 0.02, y, z), trim);
      pane(new THREE.PlaneGeometry(0.86, 0.84).rotateY(Math.PI / 2).translate(w / 2 + 0.04, y, z));
      // подоконник и откосы: окно утоплено в стену
      box(0.24, 0.08, 1.2, w / 2 + 0.12, y - 0.57, z, trim);
      for (const s of [-1, 1]) box(0.14, 1.04, 0.08, w / 2 + 0.07, y, z + s * 0.57, trim);
      if (!tower && (c + f + n) % 3 === 0) { box(0.6, 0.45, 1.25, w / 2 + 0.3, y - 0.45, z, accent); }
    }
    for (const s of [-1, 1]) for (const x of [-1.9, 1.9]) pane(new THREE.PlaneGeometry(0.8, 0.84).rotateY(s < 0 ? Math.PI : 0).translate(x, y, s * (len / 2 + 0.02)));
    // узор между окнами торца
    for (const s of [-1, 1]) {
      const rh = (r: number, c: string, d: number) => add(new THREE.CircleGeometry(r, 4).rotateY(s < 0 ? Math.PI : 0).translate(0, y, s * (len / 2 + d)), c);
      rh(0.7, trim, 0.02); rh(0.45, accent, 0.04); rh(0.2, trim, 0.06);
    }
  }
  if (tower) return;
  for (let i = 0; i < 3; i++) {
    const z = (i - 1) * 3.4, c = ['#e63946', '#13877f', '#ffb52e', '#3d6fd8'][(n + i) % 4]!;
    add(new THREE.PlaneGeometry(2.7, 1.15).rotateY(Math.PI / 2).translate(w / 2 + 0.03, 0.72, z), night ? '#ffd98a' : '#bfe6f5', night ? 2.6 : 1);
    for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(1, 0.07, 0.5).rotateZ(-0.35).translate(w / 2 + 0.45, 1.55, z - 1.25 + k * 0.5), k % 2 ? trim : c);
  }
}

interface Item { mesh: THREE.InstancedMesh; i: number; def: KindDef; x: number; z: number; r: number; s: number }

/** Декор вдоль трассы: каждый вариант — один InstancedMesh, предметы переезжают вперёд по кругу. */
export class Decor {
  readonly group = new THREE.Group();
  private items: Item[] = [];
  private meshes: THREE.InstancedMesh[] = [];
  private material = cityMaterial();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private sv = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(type: WorldDef['decor'], night = false, theme?: Theme) {
    houseNo = 0;
    for (const def of theme ? CITY_KINDS[theme] : KINDS[type]) {
      const per = Math.ceil(def.count / def.variants), slots = (per * def.variants) / 2;
      for (let v = 0; v < def.variants; v++) {
        const mesh = new THREE.InstancedMesh(buildKind(def.kind, night), this.material, per);
        mesh.castShadow = !['mesa', 'drift', 'house', 'tower', 'tulips'].includes(def.kind) && !BIG.has(def.kind);
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(mesh); this.meshes.push(mesh);
        for (let i = 0; i < per; i++) {
          const it: Item = { mesh, i, def, x: 0, z: rnd(FAR_Z, NEAR_Z), r: 0, s: 1 };
          this.place(it);
          if (def.row) {
            const j = v + i * def.variants, left = j % 2 === 0;
            it.x = (left ? -1 : 1) * (ROAD_W / 2 + def.near); it.r = left ? 0 : Math.PI;
            it.z = NEAR_Z - ((Math.floor(j / 2) + (def.kind === 'bench' ? 0.5 : 0)) * (NEAR_Z - FAR_Z)) / slots;
          }
          this.items.push(it);
        }
      }
    }
    this.update(0);
  }

  private place(it: Item) {
    const { near, far, scale } = it.def;
    // ближе к дороге предметов больше, вдали — реже
    it.x = (Math.random() < 0.5 ? -1 : 1) * (ROAD_W / 2 + near + (far - near) * Math.random() ** 1.9);
    it.r = rnd(0, Math.PI * 2);
    it.s = rnd(scale[0], scale[1]);
  }

  /** open(z, полудлина, сторона) — стоит ли тут площадь: дома на ней прячем, чтобы открыть знаменитое здание */
  update(dz: number, open?: (z: number, half: number, side: -1 | 1) => boolean) {
    for (const it of this.items) {
      it.z += dz;
      if (it.z > NEAR_Z) { it.z += FAR_Z - NEAR_Z; if (!it.def.row) this.place(it); }
      const hide = !!open && it.def.row === true && it.def.near >= 5 && open(it.z, 5.3, it.x < 0 ? -1 : 1);
      this.m.compose(this.p.set(it.x, 0, it.z), this.q.setFromAxisAngle(this.up, it.r), this.sv.setScalar(hide ? 0 : it.s));
      it.mesh.setMatrixAt(it.i, this.m);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const m of this.meshes) { m.geometry.dispose(); m.dispose(); }
    this.material.dispose();
  }
}
