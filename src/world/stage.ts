import * as THREE from 'three';
import { damp } from '../util';
import { autoTier, Post, skyEnvironment, SUN_DIR, type Gfx, type Tier } from './look';
import { setMaxAnisotropy } from './materials';
import { Scenery } from './scenery';
import { nightOf, worldById } from './worlds';

/** Время суток: «Авто» берёт ночь с 20:00 до 6:00 по часам устройства */
export type TimeOfDay = 'auto' | 'day' | 'night';
export const isNightNow = (d = new Date()) => d.getHours() >= 20 || d.getHours() < 6;

export interface CamTarget {
  /** Положение игрока по X */
  px: number;
  ducking: boolean;
  /** Витрина магазина: камера стоит прямо перед персонажем */
  shop: boolean;
  /** Главный экран: камера перед персонажем, за ним видна улица */
  lobby: boolean;
  /** Насколько скорость выше начальной, м/с */
  boost: number;
}

const MAX_DPR = 1.75;
/** Больше пикселей не рисуем: на досках 4K со слабой видеокартой это главный тормоз */
const MAX_PIXELS = 2_600_000;

/** Рендерер, свет и камера. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 420);
  private hemi = new THREE.HemisphereLight('#ffffff', '#886644', 0.78 * Math.PI);
  private sun = new THREE.DirectionalLight('#fff1d6', Math.PI);
  private scenery!: Scenery;
  private pos = new THREE.Vector3(0, 3, 6.5);
  private look = new THREE.Vector3(0, 1, -9);
  private shakeT = 0;
  private insetGoal = { x: 0, y: 0 };
  private inset = { x: 0, y: 0 };
  /** Множитель качества: снижается, если кадры долгие */
  private quality = 1;
  private slow = 0;
  private avg = 1 / 60;
  private avgBefore = 0;
  private capped = false;
  private frames = 0;
  /** Постобработка создаётся только когда нужна: на «Быстрой» графике её нет совсем */
  private post: Post | null = null;
  private gfx: Gfx = 'auto';
  private tier: Tier = 2;
  private env: THREE.WebGLRenderTarget | null = null;
  private night = false;
  private tod: TimeOfDay = 'auto';
  private shownNight = false;

  constructor(canvas: HTMLCanvasElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    // Плёночная тональная компрессия: яркое солнце и тёмные углы помещаются в кадр без пересвета
    r.toneMapping = THREE.ACESFilmicToneMapping;
    setMaxAnisotropy(r.capabilities.getMaxAnisotropy());
    const s = this.sun;
    // Карта теней накрывает только участок рядом с игроком
    s.castShadow = true; s.shadow.mapSize.set(1024, 1024);
    Object.assign(s.shadow.camera, { left: -9, right: 9, top: 12, bottom: -14, near: 1, far: 50 });
    s.shadow.bias = -0.0008; s.shadow.normalBias = 0.02;
    s.shadow.radius = 3.5; // мягкий край тени
    this.scene.add(this.hemi, s, s.target);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  get rails() { return this.scenery.def.decor === 'city'; }
  /** Маршрут по настоящей улице, если у мира он есть */
  get route() { return this.scenery.route; }
  get worldId() { return this.scenery.def.id; }

  /** Сменить время суток; мир перестраивается, только если день и ночь действительно поменялись */
  setTimeOfDay(t: TimeOfDay) {
    this.tod = t;
    if (this.scenery && this.wantsNight() !== this.shownNight) this.setWorld(this.scenery.def.id);
  }
  private wantsNight() { return this.tod === 'night' || (this.tod === 'auto' && isNightNow()); }

  setWorld(id: string) {
    const base = worldById(id);
    this.shownNight = this.wantsNight();
    const W = this.shownNight ? nightOf(base) : base;
    // тот же город, только сменилось время суток — продолжаем с того же метра улицы
    const r = this.scenery?.def.id === id ? this.scenery.route : null;
    this.scenery?.dispose();
    this.scenery = new Scenery(this.scene, W, r ? { pos: r.pos, lap: r.lap } : undefined);
    this.hemi.color.set(W.hemi[0]); this.hemi.groundColor.set(W.hemi[1]);
    // Часть рассеянного света теперь даёт небо (карта окружения), поэтому заливка слабее, а солнце контрастнее
    this.hemi.intensity = W.ambient * Math.PI * 0.4;
    this.sun.intensity = W.sun * Math.PI * 1.1;
    this.env?.dispose();
    this.env = skyEnvironment(this.renderer, W);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = W.night ? 0.45 : 0.55;
    this.renderer.toneMappingExposure = W.night ? 1.2 : 1;
    this.night = !!W.night;
    this.post?.mood(this.night);
  }

  /** Качество графики из настроек */
  setGfx(g: Gfx) {
    this.gfx = g;
    this.tier = g === 'low' ? 0 : g === 'high' ? 2 : autoTier();
    this.quality = 1; this.capped = false; this.slow = 0; this.frames = 0; this.avgBefore = 0;
    this.sun.castShadow = true;
    this.applyTier();
  }

  private applyTier() {
    if (this.tier > 0 && !this.post) { this.post = new Post(this.renderer, this.scene, this.camera); this.post.mood(this.night); }
    if (this.post) this.post.ao = this.tier >= 2;
    const size = this.tier >= 2 ? 2048 : 1024, sh = this.sun.shadow;
    if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); sh.map?.dispose(); sh.map = null; }
    this.resize();
  }

  private get baseFov() { return this.camera.aspect < 0.8 ? 72 : 60; }

  private resize() {
    const cap = Math.sqrt(MAX_PIXELS / (window.innerWidth * window.innerHeight));
    this.renderer.setPixelRatio(Math.min(MAX_DPR, window.devicePixelRatio || 1, cap) * this.quality);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.post?.setSize(window.innerWidth, window.innerHeight, this.renderer.getPixelRatio());
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  /** Сдвигает центр картинки, чтобы карточка меню не закрывала персонажа (в пикселях). */
  setInset(x: number, y: number) { this.insetGoal.x = x; this.insetGoal.y = y; }
  shake() { this.shakeT = 0.45; }

  /** Если кадры стабильно долгие: на «Авто» сначала убираем эффекты, потом снижаем разрешение, в крайнем случае отключаем тени. */
  private adapt(dt: number) {
    if (++this.frames < 120 || dt >= 0.25) return; // первые секунды компилируются шейдеры; длинный кадр — вкладка была скрыта
    if (this.capped) return;
    this.avg += (dt - this.avg) * 0.03;
    this.slow = dt > 0.0215 ? this.slow + dt : Math.max(0, this.slow - dt * 1.5);
    if (this.slow < 2.5) return;
    this.slow = 0; this.frames = 0;
    if (this.gfx === 'auto' && this.tier > 0) { this.tier = (this.tier - 1) as Tier; this.applyTier(); return; }
    // Снизили чёткость, а быстрее не стало: кадры ограничивает браузер (например, ноутбук от батареи)
    if (this.avgBefore && this.avg > this.avgBefore * 0.92) { this.capped = true; this.quality = 1; this.resize(); return; }
    this.avgBefore = this.avg;
    if (this.quality > 0.7) { this.quality *= 0.8; this.resize(); }
    else this.sun.castShadow = false;
  }

  render(dt: number, dz: number, time: number, t: CamTarget) {
    this.adapt(dt);
    const a = damp(5, dt), b = damp(7, dt);
    const { pos, look, camera } = this;
    if (t.shop) {
      pos.lerp(v.set(0, 1.35, camera.aspect < 0.8 ? 5.9 : 4.3), a); look.lerp(v.set(0, 0.95, 0), b);
    } else if (t.lobby) {
      pos.lerp(v.set(0, 1.5, camera.aspect < 0.8 ? 6.6 : 5.2), a); look.lerp(v.set(0, 1.12, 0), b);
    } else {
      pos.lerp(v.set(t.px * 0.55, 3.1 - (t.ducking ? 0.35 : 0), 6.6), a);
      look.lerp(v.set(t.px * 0.8, 1.05, -9), b);
    }
    this.scenery.update(dt, dz, time, pos.x);

    this.shakeT = Math.max(0, this.shakeT - dt);
    const j = this.shakeT, r = () => Math.random() * 2 - 1;
    camera.position.set(pos.x + r() * j * 0.3, pos.y + r() * j * 0.2, pos.z);
    camera.lookAt(look);

    const fov = t.shop ? 42 : t.lobby ? 46 : this.baseFov + t.boost * 0.6;
    camera.fov += (fov - camera.fov) * a;
    this.inset.x += (this.insetGoal.x - this.inset.x) * a;
    this.inset.y += (this.insetGoal.y - this.inset.y) * a;
    const w = window.innerWidth, h = window.innerHeight;
    if (Math.abs(this.inset.x) + Math.abs(this.inset.y) > 0.5) camera.setViewOffset(w, h, -this.inset.x, -this.inset.y, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();

    this.sun.target.position.set(pos.x, 0, -3);
    this.sun.position.copy(SUN_DIR).multiplyScalar(16).add(this.sun.target.position);
    if (this.post && this.tier > 0) this.post.render();
    else this.renderer.render(this.scene, camera);
  }
}
const v = new THREE.Vector3();
