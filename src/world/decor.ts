import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_W } from '../game/balance';
import { pick, rnd } from '../util';
import { paint } from './materials';
import type { WorldDef } from './worlds';

type Kind = 'cactus' | 'rock' | 'bush' | 'mesa' | 'pine' | 'srock' | 'drift';
interface KindDef { kind: Kind; count: number; variants: number; near: number; far: number; scale: [number, number] }

const KINDS: Record<WorldDef['decor'], KindDef[]> = {
  desert: [
    { kind: 'cactus', count: 30, variants: 3, near: 1.4, far: 24, scale: [0.75, 1.3] },
    { kind: 'rock', count: 22, variants: 3, near: 1.5, far: 26, scale: [0.6, 1.5] },
    { kind: 'bush', count: 20, variants: 2, near: 1.1, far: 16, scale: [0.8, 1.4] },
    { kind: 'mesa', count: 9, variants: 2, near: 17, far: 42, scale: [0.8, 1.6] },
  ],
  snow: [
    { kind: 'pine', count: 58, variants: 3, near: 1.8, far: 30, scale: [0.75, 1.45] },
    { kind: 'srock', count: 16, variants: 2, near: 1.5, far: 24, scale: [0.6, 1.4] },
    { kind: 'drift', count: 20, variants: 1, near: 1.6, far: 20, scale: [0.7, 1.6] },
  ],
};
const NEAR_Z = 12, FAR_Z = -135;

const at = (g: THREE.BufferGeometry, x: number, y: number, z = 0) => g.translate(x, y, z);

function buildKind(kind: Kind): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: string) => parts.push(paint(g, color));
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
      add(at(new THREE.ConeGeometry(r, h * 0.36, 8), 0, y + h * 0.18), c);
      add(at(new THREE.ConeGeometry(r * 0.58, h * 0.21, 8), 0, y + h * 0.262), '#f8fbff');
    }
  } else {
    add(at(new THREE.SphereGeometry(1, 10, 6).scale(1.5, 0.32, 1), 0, 0.02), '#ffffff');
    add(at(new THREE.SphereGeometry(0.7, 9, 5).scale(1.3, 0.3, 1), 1.1, 0, 0.3), '#eef4fb');
  }
  const merged = mergeGeometries(parts)!;
  merged.computeVertexNormals();
  return merged;
}

interface Item { mesh: THREE.InstancedMesh; i: number; def: KindDef; x: number; z: number; r: number; s: number }

/** Декор вдоль трассы: каждый вариант — один InstancedMesh, предметы переезжают вперёд по кругу. */
export class Decor {
  readonly group = new THREE.Group();
  private items: Item[] = [];
  private meshes: THREE.InstancedMesh[] = [];
  private material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 });
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private sv = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(type: WorldDef['decor']) {
    for (const def of KINDS[type]) {
      const per = Math.ceil(def.count / def.variants);
      for (let v = 0; v < def.variants; v++) {
        const mesh = new THREE.InstancedMesh(buildKind(def.kind), this.material, per);
        mesh.castShadow = def.kind !== 'mesa' && def.kind !== 'drift';
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(mesh); this.meshes.push(mesh);
        for (let i = 0; i < per; i++) {
          const it: Item = { mesh, i, def, x: 0, z: rnd(FAR_Z, NEAR_Z), r: 0, s: 1 };
          this.place(it); this.items.push(it);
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

  update(dz: number) {
    for (const it of this.items) {
      it.z += dz;
      if (it.z > NEAR_Z) { it.z += FAR_Z - NEAR_Z; this.place(it); }
      this.m.compose(this.p.set(it.x, 0, it.z), this.q.setFromAxisAngle(this.up, it.r), this.sv.setScalar(it.s));
      it.mesh.setMatrixAt(it.i, this.m);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const m of this.meshes) { m.geometry.dispose(); m.dispose(); }
    this.material.dispose();
  }
}
