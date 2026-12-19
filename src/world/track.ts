import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_W } from '../game/balance';
import type { PowerKind, TrackObject } from '../game/spawner';
import { canvasTex, glowTex, mat, paint } from './materials';

const MAX_COINS = 160;
const POWER_GLOW: Record<PowerKind, string> = { magnet: '#ff7a7a', shield: '#7ab8ff', x2: '#7dffb0' };
export const powerColor = (k: PowerKind) => POWER_GLOW[k];

/** Показывает объекты забега. Препятствия берутся из пулов, монеты — один InstancedMesh. */
export class TrackView {
  /** Городские миры: вместо контейнеров на рельсах стоят трамваи */
  trams = false;
  private live = new Map<number, { key: string; obj: THREE.Object3D }>();
  private pools = new Map<string, THREE.Object3D[]>();
  private coins: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private seen = new Set<number>();
  private make: Record<string, () => THREE.Object3D>;

  constructor(private scene: THREE.Scene) {
    const coin = mergeGeometries([
      paint(new THREE.CylinderGeometry(0.25, 0.25, 0.06, 24).rotateX(Math.PI / 2), '#ffd23f'),
      paint(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 20).rotateX(Math.PI / 2), '#f0a91a'),
    ])!;
    this.coins = new THREE.InstancedMesh(coin, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.85, emissive: '#ffb000', emissiveIntensity: 0.15 }), MAX_COINS);
    this.coins.castShadow = true; this.coins.frustumCulled = false; this.coins.count = 0;
    this.coins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.coins);
    this.make = { ...this.barriers(), ...this.containers(), ...this.tramCars(), ...this.powers() };
    // прогреваем пулы, чтобы не создавать объекты посреди забега
    for (const [k, f] of Object.entries(this.make)) this.pools.set(k, Array.from({ length: 2 }, f));
  }

  private barriers() {
    const stripes = (a: string, b: string, repeat: number) => {
      const t = canvasTex(128, 32, (x, w, h) => {
        x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b;
        for (let i = -2; i < 6; i++) { x.beginPath(); x.moveTo(i * 32, h); x.lineTo(i * 32 + 16, h); x.lineTo(i * 32 + 32, 0); x.lineTo(i * 32 + 16, 0); x.fill(); }
      }, true);
      t.repeat.set(repeat, 1);
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
    };
    const sign = new THREE.MeshStandardMaterial({ roughness: 0.5, transparent: true, map: canvasTex(128, 128, (x) => {
      const disc = (c: string, r: number) => { x.fillStyle = c; x.beginPath(); x.arc(64, 64, r, 0, 7); x.fill(); };
      disc('#ffc83d', 60); disc('#2a1e2e', 50);
      x.fillStyle = '#ffc83d'; x.beginPath(); x.moveTo(34, 50); x.lineTo(94, 50); x.lineTo(64, 92); x.fill(); x.fillRect(56, 26, 16, 26);
    }) });
    const signGeo = new THREE.CircleGeometry(0.26, 24);
    const white = mat('#f4efe6', { roughness: 0.5 }), dark = mat('#2a1e2e', { roughness: 0.45 });
    const both = (f: (s: number) => THREE.BufferGeometry[]) => mergeGeometries([-1, 1].flatMap(f))!;
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, y = 0) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = true; return o; };

    const hurdle = (w: number, rep: number) => {
      const legs = both((s) => [new THREE.BoxGeometry(0.08, 0.62, 0.08).translate(s * (w / 2 - 0.05), 0.31, 0), new THREE.BoxGeometry(0.1, 0.05, 0.5).translate(s * (w / 2 - 0.05), 0.025, 0)]);
      const plank = new THREE.BoxGeometry(w, 0.26, 0.06), m = stripes('#e63946', '#fff8ef', rep);
      return () => new THREE.Group().add(mesh(legs, white), mesh(plank, m, 0.5));
    };
    const bar = (w: number, rep: number) => {
      const posts = both((s) => [new THREE.BoxGeometry(0.14, 1.55, 0.14).translate(s * (w / 2 - 0.07), 0.775, 0)]);
      const beam = new THREE.BoxGeometry(w, 0.3, 0.14), m = stripes('#ffc83d', '#2a1e2e', rep);
      return () => { const sg = mesh(signGeo, sign, 1.64); sg.position.z = 0.08; return new THREE.Group().add(mesh(posts, dark), mesh(beam, m, 1.2), sg); };
    };
    return { hurdle: hurdle(1.15, 2), hurdleW: hurdle(ROAD_W - 0.3, 7), bar: bar(1.25, 2), barW: bar(ROAD_W - 0.2, 7) };
  }

  private containers() {
    const ribs = canvasTex(64, 64, (x, w, h) => {
      for (let i = 0; i < w; i++) { const v = 200 + Math.round(45 * Math.cos((i / w) * Math.PI * 2)); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, 0, 1, h); }
      x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 0, w, 3); x.fillRect(0, h - 3, w, 3);
    }, true);
    // Рёбра разной частоты зашиты в UV: весь контейнер рисуется одним вызовом
    const geo = new THREE.BoxGeometry(1.15, 2.1, 5.6).translate(0, 1.05, -2.8), uv = geo.attributes.uv!;
    for (let i = 0; i < uv.count; i++) {
      const face = Math.floor(i / 4); // 0–1 бока, 2–3 верх и низ, 4–5 торцы
      if (face < 2) uv.setX(i, uv.getX(i) * 12);
      else if (face < 4) uv.setXY(i, 0, 0.5);
      else uv.setX(i, uv.getX(i) * 3);
    }
    const out: Record<string, () => THREE.Object3D> = {};
    ['#13877f', '#ff7a59', '#e0a92b', '#3d6fd8'].forEach((c, i) => {
      const m = new THREE.MeshStandardMaterial({ color: c, map: ribs, roughness: 0.55, metalness: 0.1 });
      out['block' + i] = () => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; return o; };
    });
    return out;
  }

  /** Трамвай того же размера, что контейнер: столкновения не меняются */
  private tramCars() {
    const body = new THREE.BoxGeometry(1.15, 1.95, 5.6).translate(0, 1.09, -2.8), top = new THREE.BoxGeometry(0.7, 0.2, 2.6).translate(0, 2.14, -2.8);
    const under = new THREE.BoxGeometry(0.95, 0.2, 5.3).translate(0, 0.1, -2.8), uvB = body.attributes.uv!;
    for (let i = 0; i < uvB.count; i++) {
      const face = Math.floor(i / 4), u = uvB.getX(i), w = uvB.getY(i);
      if (face < 2) uvB.setXY(i, u, 0.5 + w * 0.5);
      else if (face < 4) uvB.setXY(i, 0.375, 0.25);
      else uvB.setXY(i, u * 0.25, w * 0.5);
    }
    const solid = (g: THREE.BufferGeometry, u: number) => { const a = g.attributes.uv!; for (let i = 0; i < a.count; i++) a.setXY(i, u, 0.25); return g; };
    const geo = mergeGeometries([body, solid(top, 0.625), solid(under, 0.875)])!;
    const out: Record<string, () => THREE.Object3D> = {};
    ([['#ff5a36', '#ffd166'], ['#13a89e', '#fff4e2'], ['#ffb52e', '#e63946'], ['#4a6cf0', '#7ff0d8']] as const).forEach(([main, line], i) => {
      const tex = canvasTex(1024, 512, (x) => {
        const rr = (c: string, a: number, b: number, w: number, h: number, r: number) => { x.fillStyle = c; x.beginPath(); x.roundRect(a, b, w, h, r); x.fill(); };
        // борт
        x.fillStyle = main; x.fillRect(0, 0, 1024, 256);
        x.fillStyle = '#fff4e2'; x.fillRect(0, 0, 1024, 26);
        x.fillStyle = line; x.fillRect(0, 168, 1024, 22);
        for (let k = 0; k < 6; k++) { const a = 30 + k * 166; if (k === 1 || k === 4) { rr('#fff4e2', a + 6, 40, 122, 204, 12); rr('#24425e', a + 16, 50, 48, 182, 8); rr('#24425e', a + 70, 50, 48, 182, 8); } else { rr('#24425e', a, 46, 136, 104, 16); rr('#5fa8cf', a + 10, 56, 60, 84, 10); } }
        for (let k = 0; k < 26; k++) { const a = 20 + k * 40; x.fillStyle = '#fff4e2'; x.beginPath(); x.moveTo(a, 213); x.lineTo(a + 11, 202); x.lineTo(a + 22, 213); x.lineTo(a + 11, 224); x.fill(); }
        // кабина
        x.fillStyle = main; x.fillRect(0, 256, 256, 256);
        rr('#2a1e2e', 56, 264, 144, 34, 8); x.fillStyle = '#ffc83d'; x.font = '900 28px "Rubik Variable", system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('№ ' + [3, 7, 12, 15][i], 128, 291);
        rr('#24425e', 22, 306, 212, 92, 20); x.fillStyle = '#5fa8cf'; x.beginPath(); x.moveTo(44, 388); x.lineTo(84, 316); x.lineTo(130, 316); x.lineTo(90, 388); x.fill();
        x.fillStyle = line; x.fillRect(0, 410, 256, 16);
        for (const a of [50, 206]) { x.fillStyle = '#fff4e2'; x.beginPath(); x.arc(a, 456, 24, 0, 7); x.fill(); x.fillStyle = '#ffe27a'; x.beginPath(); x.arc(a, 456, 16, 0, 7); x.fill(); }
        rr('#2a1e2e', 92, 446, 72, 22, 8);
        x.fillStyle = '#fff4e2'; x.fillRect(256, 256, 256, 256); x.fillStyle = '#b9c4cf'; x.fillRect(512, 256, 256, 256); x.fillStyle = '#2d2a33'; x.fillRect(768, 256, 256, 256);
      });
      const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.05, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.12 });
      out['tram' + i] = () => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; return o; };
    });
    return out;
  }

  private powers() {
    const glow = (k: PowerKind, ...parts: THREE.Mesh[]) => {
      const g = new THREE.Group(), inner = new THREE.Group(); inner.add(...parts);
      for (const p of parts) p.castShadow = true;
      const s = new THREE.Sprite(glowMats[k]); s.scale.setScalar(1.3);
      return g.add(inner, s);
    };
    const gm = (k: PowerKind) => new THREE.SpriteMaterial({ map: glowTex(), color: POWER_GLOW[k], blending: THREE.AdditiveBlending, depthWrite: false });
    const glowMats = { magnet: gm('magnet'), shield: gm('shield'), x2: gm('x2') };
    const arc = new THREE.TorusGeometry(0.2, 0.075, 10, 20, Math.PI).rotateZ(Math.PI);
    const tips = mergeGeometries([-1, 1].map((s) => new THREE.CylinderGeometry(0.077, 0.077, 0.12, 12).translate(s * 0.2, 0.06, 0)))!;
    const gem = new THREE.IcosahedronGeometry(0.26, 1), cube = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const gemM = mat('#3d8bfd', { emissive: '#1d5fd1', emissiveIntensity: 0.6, roughness: 0.25, flatShading: true });
    const x2M = new THREE.MeshStandardMaterial({ roughness: 0.35, emissive: '#0c4a27', emissiveIntensity: 0.5, map: canvasTex(128, 128, (x) => {
      x.fillStyle = '#1f9d55'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#fff'; x.font = '900 70px "Rubik Variable", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('×2', 64, 70);
    }) });
    return {
      powermagnet: () => glow('magnet', new THREE.Mesh(arc, mat('#e63946', { roughness: 0.35 })), new THREE.Mesh(tips, mat('#d9dee3', { roughness: 0.3 }))),
      powershield: () => glow('shield', new THREE.Mesh(gem, gemM)),
      powerx2: () => glow('x2', new THREE.Mesh(cube, x2M)),
    };
  }

  sync(objects: readonly TrackObject[], time: number) {
    this.seen.clear();
    let n = 0;
    for (const o of objects) {
      if (o.type === 'coin') {
        if (n >= MAX_COINS) continue;
        this.m.makeRotationY(time * 3.2 + o.id * 0.6).setPosition(o.x, o.y, o.z);
        this.coins.setMatrixAt(n++, this.m);
        continue;
      }
      this.seen.add(o.id);
      let v = this.live.get(o.id);
      if (!v) {
        const key = o.type === 'block' ? (this.trams ? 'tram' : 'block') + o.variant : o.type === 'power' ? 'power' + o.power : o.type + (o.wide ? 'W' : '');
        const obj = this.pools.get(key)?.pop() ?? this.make[key]!();
        this.live.set(o.id, (v = { key, obj }));
        this.scene.add(obj);
      }
      v.obj.position.set(o.x, o.type === 'power' ? o.y + Math.sin(time * 3) * 0.12 : 0, o.z);
      if (o.type === 'power') v.obj.children[0]!.rotation.y = time * 2;
    }
    this.coins.count = n;
    this.coins.instanceMatrix.needsUpdate = true;
    for (const [id, v] of this.live) if (!this.seen.has(id)) {
      this.scene.remove(v.obj); this.live.delete(id);
      this.pools.get(v.key)!.push(v.obj);
    }
  }
}
