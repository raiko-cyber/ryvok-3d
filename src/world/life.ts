import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_W } from '../game/balance';
import { pick, rnd } from '../util';
import { paint } from './materials';
import { cityClock } from './surfaces';

/**
 * Живой город: прохожие идут по тротуарам в обе стороны и машут руками на ходу,
 * над улицей кружит стая птиц. Шаг и взмахи крыльев считает видеокарта,
 * поэтому сотня движущихся частей почти ничего не стоит.
 */
const NEAR = 12, FAR = -135;

/** Деталь с подписью для шейдера: swing.x — размах (знак — фаза), swing.y — высота шарнира */
function part(g: THREE.BufferGeometry, color: string, amount = 0, pivot = 0) {
  const p = paint(g, color), n = p.attributes.position!.count, a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { a[i * 2] = amount; a[i * 2 + 1] = pivot; }
  p.setAttribute('swing', new THREE.BufferAttribute(a, 2));
  return p;
}

const SKIN = ['#f1c9a5', '#e0a77f', '#c98b62', '#8d5a3b', '#f3d6bd'];
const TOPS = ['#2f6fd8', '#e63946', '#13877f', '#ffc83d', '#f4f1ea', '#3b2448', '#7a8a99', '#ff7a59'];
const BOTTOMS = ['#2a2a33', '#3d4a66', '#5a4a3a', '#1b2a33', '#6b6f78'];
const HAIR = ['#1a1414', '#3a2418', '#7a4a2a', '#d9a441', '#2b1b17'];

function person(): THREE.BufferGeometry {
  const skin = pick(SKIN), top = pick(TOPS), bottom = pick(BOTTOMS), parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  for (const s of [-1, 1]) {
    parts.push(part(box(0.14, 0.8, 0.16).translate(s * 0.09, 0.44, 0), bottom, s, 0.86));
    parts.push(part(box(0.15, 0.08, 0.27).translate(s * 0.09, 0.04, -0.04), pick(['#f4f4f4', '#151515', '#7a4a2a']), s, 0.86));
    parts.push(part(box(0.1, 0.52, 0.12).translate(s * 0.25, 1.1, 0), top, -s * 0.8, 1.36));
    parts.push(part(new THREE.SphereGeometry(0.055, 8, 6).translate(s * 0.25, 0.82, 0), skin, -s * 0.8, 1.36));
  }
  parts.push(part(box(0.4, 0.58, 0.22).translate(0, 1.13, 0), top));
  parts.push(part(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8).translate(0, 1.45, 0), skin));
  parts.push(part(new THREE.SphereGeometry(0.12, 12, 10).translate(0, 1.58, 0), skin));
  parts.push(part(new THREE.SphereGeometry(0.128, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(0.35).translate(0, 1.6, 0.01), pick(HAIR)));
  if (Math.random() < 0.4) parts.push(part(box(0.09, 0.32, 0.26).translate(0.3, 1.0, 0), pick(['#7a4a2a', '#151515', '#ff5a36']), -0.8, 1.36));
  return mergeGeometries(parts)!;
}

function bird(): THREE.BufferGeometry {
  const c = '#2a2a33';
  const wing = (s: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.08, s * 0.45, 0, 0.02, 0, 0, 0.12], 3));
    g.computeVertexNormals();
    return part(g, c, 1, 0);
  };
  return mergeGeometries([part(new THREE.SphereGeometry(0.07, 6, 4).scale(1, 0.8, 2.2), c), wing(-1), wing(1)])!;
}

const WALK = `
float ph = uTime * 7.5;
#ifdef USE_INSTANCING
  ph += float(gl_InstanceID) * 1.7;
#endif
if (swing.x != 0.0) transformed.z += sin(ph) * swing.x * max(swing.y - position.y, 0.0) * 0.5;
transformed.y += abs(cos(ph)) * 0.035;
`;
const FLAP = `
float ph = uTime * 13.0;
#ifdef USE_INSTANCING
  ph += float(gl_InstanceID) * 2.3;
#endif
transformed.y += sin(ph) * swing.x * abs(position.x) * 0.9;
`;
function animated(code: string, key: string, o: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...o });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: cityClock.uTime });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 swing;\nuniform float uTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + code);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

interface Walker { mesh: THREE.InstancedMesh; i: number; x: number; z: number; dir: number; speed: number }

export class Life {
  readonly group = new THREE.Group();
  private walkers: Walker[] = [];
  private birds: THREE.InstancedMesh | null = null;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3(1, 1, 1);
  private flock = { x: 0, z: -60 };

  constructor(night: boolean) {
    const walkMat = animated(WALK, 'ryvok-walk');
    for (let v = 0; v < 6; v++) {
      const per = 6, mesh = new THREE.InstancedMesh(person(), walkMat, per);
      mesh.castShadow = true; mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      for (let i = 0; i < per; i++) {
        const side = (v + i) % 2 ? 1 : -1;
        this.walkers.push({ mesh, i, x: side * (ROAD_W / 2 + 1.95 + rnd(-0.12, 0.12)), z: rnd(FAR, NEAR), dir: Math.random() < 0.5 ? -1 : 1, speed: rnd(1.1, 1.6) });
      }
    }
    if (!night) {
      this.birds = new THREE.InstancedMesh(bird(), animated(FLAP, 'ryvok-flap', { side: THREE.DoubleSide, roughness: 0.9 }), 14);
      this.birds.frustumCulled = false;
      this.birds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(this.birds);
    }
    this.update(0, 0, 0);
  }

  update(dt: number, dz: number, time: number) {
    for (const w of this.walkers) {
      w.z += dz + w.dir * w.speed * dt;
      if (w.z > NEAR) w.z += FAR - NEAR;
      else if (w.z < FAR) w.z += NEAR - FAR;
      // модель смотрит в −z: идущим к камере разворот на 180°
      this.q.setFromEuler(this.e.set(0, w.dir > 0 ? Math.PI : 0, 0));
      this.m.compose(this.p.set(w.x, 0, w.z), this.q, this.s.set(1, 1, 1));
      w.mesh.setMatrixAt(w.i, this.m);
    }
    for (const c of this.group.children) if (c instanceof THREE.InstancedMesh && c !== this.birds) c.instanceMatrix.needsUpdate = true;
    if (this.birds) {
      // стая медленно кружит над улицей, каждая птица чуть отстаёт по-своему
      const f = this.flock, fx = Math.sin(time * 0.11) * 26, fz = -55 + Math.sin(time * 0.07) * 18;
      const vx = fx - f.x, vz = fz - f.z; f.x = fx; f.z = fz;
      const heading = Math.atan2(vx, vz);
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4, r = 1.5 + (i % 5) * 1.1;
        this.p.set(fx + Math.cos(a + time * 0.6) * r, 19 + Math.sin(time * 1.3 + i) * 1.2 + (i % 3), fz + Math.sin(a + time * 0.6) * r);
        this.q.setFromEuler(this.e.set(0, heading, Math.sin(time * 2 + i) * 0.2));
        this.m.compose(this.p, this.q, this.s.set(2.4, 2.4, 2.4));
        this.birds.setMatrixAt(i, this.m);
      }
      this.birds.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const c of this.group.children) if (c instanceof THREE.InstancedMesh) { c.geometry.dispose(); c.dispose(); }
  }
}
