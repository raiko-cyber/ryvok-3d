import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { WorldDef } from './worlds';

/** Настройка графики: «Авто» сама выбирает и снижает качество, если кадры тормозят */
export type Gfx = 'auto' | 'high' | 'low';
/** 0 — без постобработки, 1 — со свечением, 2 — свечение и затенение углов */
export type Tier = 0 | 1 | 2;

/** Откуда светит солнце (совпадает с направленным светом сцены) */
export const SUN_DIR = new THREE.Vector3(6, 14, 9).normalize();

/**
 * Освещение от неба (IBL). Небо мира, яркое солнце и земля снизу собираются в маленькую сцену
 * и сворачиваются в карту окружения: от неё металлы и гладкие поверхности получают отражения,
 * а тени — цвет неба вместо серой заливки.
 */
export function skyEnvironment(renderer: THREE.WebGLRenderer, W: WorldDef): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 48, 24);
  const pos = geo.attributes.position!;
  const top = new THREE.Color(W.skyTop), horizon = new THREE.Color(W.skyBot), fog = new THREE.Color(W.fog);
  const ground = new THREE.Color(W.ground).lerp(fog, 0.25).multiplyScalar(0.75);
  const colors = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 10;
    if (y >= 0) c.copy(horizon).lerp(top, Math.pow(y, 0.55));
    else c.copy(fog).lerp(ground, Math.min(1, -y * 5));
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const parts: THREE.Mesh[] = [new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))];
  // Солнце (или луна) ярче неба в десятки раз: отсюда блики на металле и стекле
  const sun = new THREE.Mesh(new THREE.SphereGeometry(W.night ? 0.35 : 0.6, 16, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(W.night ? '#cfd6ff' : '#fff1d6').multiplyScalar(W.night ? 4 : 30) }));
  sun.position.copy(SUN_DIR).multiplyScalar(9);
  parts.push(sun);
  if (W.night) {
    // Тёплое зарево города у горизонта
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 1.4, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb36b').multiplyScalar(0.9), side: THREE.BackSide }));
    glow.position.y = 0.5;
    parts.push(glow);
  }
  scene.add(...parts);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.035);
  pmrem.dispose();
  for (const m of parts) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  return target;
}

/** Постобработка: сглаживание, затенение в углах (GTAO), свечение ярких мест и тональная компрессия. */
export class Post {
  private composer: EffectComposer;
  private gtao: GTAOPass;
  private bloom: UnrealBloomPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    // Свой буфер с полутоновой точностью и MSAA: без него края лесенкой, а свечение обрезается на 1.0
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.gtao = new GTAOPass(scene, camera, size.x, size.y);
    this.gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 2, thickness: 1.2, scale: 1, samples: 12, distanceFallOff: 1 });
    this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    this.gtao.blendIntensity = 0.9;
    // Облака, солнце и искры — плоские спрайты: в затенение они попали бы тёмными прямоугольниками
    const ao = this.gtao as unknown as { _overrideVisibility(): void };
    const hide = ao._overrideVisibility.bind(this.gtao);
    ao._overrideVisibility = () => { hide(); scene.traverse((o) => { if ((o as THREE.Sprite).isSprite) o.visible = false; }); };
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.3, 0.5, 0.92);
    this.composer.addPass(this.gtao);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(new ShaderPass(GRADE));
  }

  set ao(on: boolean) { this.gtao.enabled = on; }

  /** Ночью свечение сильнее: светятся окна, фонари и монеты */
  mood(night: boolean) {
    this.bloom.strength = night ? 0.75 : 0.22;
    this.bloom.threshold = night ? 0.8 : 1.4;
    this.bloom.radius = night ? 0.6 : 0.5;
  }

  setSize(w: number, h: number, dpr: number) {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
  }

  render() { this.composer.render(); }
}

/** Плёночная цветокоррекция: чуть больше контраста и насыщенности, мягкая виньетка по краям кадра */
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 x = c.rgb;
      float l = dot(x, vec3(0.299, 0.587, 0.114));
      x = mix(vec3(l), x, 1.08);
      x = (x - 0.5) * 1.06 + 0.5;
      vec2 d = vUv - 0.5;
      x *= 1.0 - smoothstep(0.42, 0.85, length(d * vec2(1.15, 1.0))) * 0.32;
      gl_FragColor = vec4(clamp(x, 0.0, 1.0), c.a);
    }`,
};

/** Что выбрать на «Авто»: телефоны и слабые ноутбуки начинают без затенения углов */
export function autoTier(): Tier {
  const cores = navigator.hardwareConcurrency || 4;
  const phone = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 900;
  return phone || cores <= 4 ? 1 : 2;
}
