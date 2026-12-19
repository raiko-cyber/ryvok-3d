import * as THREE from 'three';

const cache = new Map<string, THREE.MeshStandardMaterial>();
/** Общий материал на каждую пару «цвет + параметры» */
export function mat(hex: string, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const k = hex + JSON.stringify(o);
  let m = cache.get(k);
  if (!m) cache.set(k, (m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72, metalness: 0, ...o })));
  return m;
}

type Draw = (x: CanvasRenderingContext2D, w: number, h: number) => void;
let maxAniso = 4;
export const setMaxAnisotropy = (v: number) => { maxAniso = v; };

export function canvasTex(w: number, h: number, draw: Draw, repeat = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

let glow: THREE.CanvasTexture | null = null;
export const glowTex = () => (glow ??= canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
}));

/** Пышная крона: сфера с бугристой поверхностью и плавными нормалями, а не гранёный многогранник */
export function leafy(r: number, seed = 0): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 18, 14), p = g.attributes.position!, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 9 + seed) * Math.cos(v.y * 8 - seed) * Math.sin(v.z * 10 + seed * 2) + 0.5 * Math.sin((v.x + v.z) * 17 + seed);
    v.multiplyScalar(1 + n * 0.09);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Красит геометрию в один цвет по вершинам — чтобы потом склеить детали в один меш.
 *  surf — вид поверхности для шейдера города (см. surfaces.ts): 0 — просто краска. */
export function paint(geo: THREE.BufferGeometry, hex: string, surf = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const c = new THREE.Color(hex), n = g.attributes.position!.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(n).fill(surf), 1));
  return g;
}
