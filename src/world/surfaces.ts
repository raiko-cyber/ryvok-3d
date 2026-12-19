import * as THREE from 'three';

/**
 * Поверхности зданий. У каждой вершины есть метка surf (см. paint в materials.ts),
 * а шейдер по ней накладывает рельеф и задаёт шероховатость:
 * кирпичная кладка, каменные блоки, штукатурка, черепица — текстурой с рельефом,
 * стекло и металл — гладкими, чтобы в них отражалось небо (карта окружения из look.ts).
 * Текстуры рисуются кодом при запуске, скачивать ничего не нужно.
 */
export const SURF = { paint: 0, brick: 1, stone: 2, plaster: 3, glass: 4, roof: 5, leaves: 6, metal: 7, glaze: 8 } as const;

const SIZE = 256;

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/** Плавный шум, повторяющийся с периодом p (чтобы текстура тайлилась без шва) */
function noise(x: number, y: number, p: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (a: number, b: number) => hash(((a % p) + p) % p, ((b % p) + p) % p);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}
const fbm = (x: number, y: number, p: number) => noise(x, y, p) * 0.55 + noise(x * 2, y * 2, p * 2) * 0.3 + noise(x * 4, y * 4, p * 4) * 0.15;

/** Красный канал — яркость (0.5 = без изменений), зелёный — высота рельефа */
function bake(f: (u: number, v: number) => [number, number]): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const x = c.getContext('2d')!, img = x.createImageData(SIZE, SIZE);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const [a, h] = f(i / SIZE, j / SIZE), k = (j * SIZE + i) * 4;
    img.data[k] = Math.max(0, Math.min(255, a * 255)); img.data[k + 1] = Math.max(0, Math.min(255, h * 255)); img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Кладка: прямоугольники со смещением через ряд и швом между ними. Одна плитка текстуры = 1 м. */
function masonry(rows: number, cols: number, joint: number, tint: number, noiseAmt: number, jointTone: number) {
  return bake((u, v) => {
    const r = Math.floor(v * rows), off = (r % 2) * 0.5, cu = u * cols + off, c = Math.floor(cu);
    const fu = cu - c, fv = v * rows - r, ju = joint * cols, jv = joint * rows;
    const inJoint = fu < ju || fv < jv;
    const n = fbm(u * 16, v * 16, 16);
    if (inJoint) return [jointTone + n * 0.06, 0.15 + n * 0.1];
    const tone = 0.5 + (hash(c % cols, r) - 0.5) * tint + (n - 0.5) * noiseAmt;
    const edge = Math.min(fu - ju, 1 - fu, fv - jv, 1 - fv) * 6;
    return [tone, 0.75 + Math.min(edge, 1) * 0.2 + n * 0.05];
  });
}

let cache: Record<string, THREE.Texture> | null = null;
function textures() {
  return (cache ??= {
    brick: masonry(12, 4, 0.012, 0.22, 0.12, 0.78),
    stone: masonry(3, 1.4, 0.006, 0.08, 0.1, 0.42),
    plaster: bake((u, v) => { const n = fbm(u * 8, v * 8, 8), m = fbm(u * 32 + 5, v * 32, 32); return [0.47 + n * 0.08 + m * 0.03, n * 0.6 + m * 0.4]; }),
    roof: bake((u, v) => {
      const rows = 5, cols = 4, r = Math.floor(v * rows), fv = v * rows - r, cu = u * cols + (r % 2) * 0.5, fu = cu - Math.floor(cu);
      const n = fbm(u * 20, v * 20, 20);
      return [0.42 + fv * 0.16 + (hash(Math.floor(cu) % cols, r) - 0.5) * 0.12 + n * 0.05, fv * 0.9 + (fu < 0.03 ? -0.3 : 0)];
    }),
  });
}

const VERT_HEAD = `
attribute float surf;
varying float vSurf;
varying vec3 vObjPos;
varying vec3 vObjNormal;
uniform float uTime;
uniform float uWind;
`;
const VERT_BODY = `
vSurf = surf;
vObjPos = position;
vObjNormal = normal;
if (surf > 5.5 && surf < 6.5) {
  // листва качается на ветру; у каждого дерева своя фаза
  float ph = 0.0;
  #ifdef USE_INSTANCING
    ph = dot(instanceMatrix[3].xz, vec2(0.37, 0.21));
  #endif
  float sway = sin(uTime * 1.7 + ph + position.y * 0.9) + 0.5 * sin(uTime * 3.1 + ph * 1.7);
  float k = uWind * clamp(position.y - 0.8, 0.0, 3.0) * 0.045;
  transformed.x += sway * k;
  transformed.z += cos(uTime * 1.3 + ph) * k * 0.6;
}
`;
const FRAG_HEAD = `
uniform sampler2D tBrick, tStone, tPlaster, tRoof;
varying float vSurf;
varying vec3 vObjPos;
varying vec3 vObjNormal;
vec2 ryUV(vec3 p, vec3 n) {
  vec3 a = abs(n);
  return a.x > a.y && a.x > a.z ? p.zy : (a.y > a.z ? p.xz : p.xy);
}
vec3 ryBump(vec3 pos, vec3 nrm, vec2 dH, float fd) {
  vec3 sx = normalize(dFdx(pos)), sy = normalize(dFdy(pos));
  vec3 r1 = cross(sy, nrm), r2 = cross(nrm, sx);
  float det = dot(sx, r1) * fd;
  vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * nrm - grad);
}
`;
const FRAG_COLOR = `
int ryS = int(vSurf + 0.5);
float ryH = 0.0, ryBumpK = 0.0;
if (ryS == 1 || ryS == 2 || ryS == 3 || ryS == 5) {
  vec2 uv = ryUV(vObjPos, vObjNormal);
  vec4 t = ryS == 1 ? texture2D(tBrick, uv) : ryS == 2 ? texture2D(tStone, uv) : ryS == 3 ? texture2D(tPlaster, uv * 0.5) : texture2D(tRoof, uv * 1.5);
  diffuseColor.rgb *= clamp(t.r * 2.0, 0.0, 1.6);
  ryH = t.g;
  ryBumpK = ryS == 1 ? 2.4 : ryS == 2 ? 1.6 : ryS == 5 ? 2.6 : 0.8;
}
`;
const FRAG_ROUGH = `
if (ryS == 4) roughnessFactor = 0.06;
else if (ryS == 7) roughnessFactor = 0.32;
else if (ryS == 8) roughnessFactor = 0.28;
else if (ryS == 6) roughnessFactor = 0.75;
else if (ryS == 5) roughnessFactor = 0.55;
`;
const FRAG_METAL = `
if (ryS == 4) metalnessFactor = 0.75;
else if (ryS == 7) metalnessFactor = 0.65;
`;
const FRAG_NORMAL = `
if (ryBumpK > 0.0) normal = ryBump(-vViewPosition, normal, vec2(dFdx(ryH), dFdy(ryH)) * ryBumpK, faceDirection);
`;

/** Общие часы и ветер для всех городских материалов */
export const cityClock = { uTime: { value: 0 }, uWind: { value: 1 } };

/** Материал зданий и декора: цвет по вершинам, рельеф и блеск по метке поверхности */
export function cityMaterial(o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, ...o });
  const t = textures();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, cityClock, { tBrick: { value: t.brick }, tStone: { value: t.stone }, tPlaster: { value: t.plaster }, tRoof: { value: t.roof } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>' + VERT_HEAD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT_BODY);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>' + FRAG_HEAD)
      .replace('#include <color_fragment>', '#include <color_fragment>' + FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + FRAG_ROUGH)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>' + FRAG_METAL)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + FRAG_NORMAL);
  };
  m.customProgramCacheKey = () => 'ryvok-city';
  return m;
}

/** Плитка тротуара: цвет и рельеф для полос вдоль улицы */
export function tileTexture(base: string, joint: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.06})`; x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  x.fillStyle = joint; x.fillRect(0, 0, 128, 4); x.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
