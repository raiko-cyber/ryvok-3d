import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANE, ROAD_W } from '../game/balance';
import { mixHex, rnd, seeded } from '../util';
import { LANDMARKS } from './cities';
import { Decor, landmark, routeMesh } from './decor';
import { Life } from './life';
import { ROUTES, RouteTracker, type Stop } from './routes';
import { cityClock, tileTexture } from './surfaces';
import { canvasTex, glowTex } from './materials';
import type { WorldDef } from './worlds';

function speckle(x: CanvasRenderingContext2D, w: number, h: number, base: string, cols: string[], n: number, size: number) {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    x.fillStyle = cols[i % cols.length]!; x.globalAlpha = rnd(0.15, 0.6);
    const s = rnd(1, size); x.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
  x.globalAlpha = 1;
}

/** Камера стоит на z ≈ 6.6: дальние здания уменьшаем относительно неё, чтобы перспектива не ломалась */
const CAM_Z = 6.6;
/** Дальше этого здание не уносим вглубь сцены (там кончается земля), а уменьшаем — выглядит так же */
const NEAR_D = 140;

interface Placed { stop: Stop; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; last: number; ghost: number; gz: number }

/**
 * Знаменитые здания маршрута: каждое стоит на своём метре улицы и подъезжает, пока бежишь.
 * Издалека они растворяются в дымке, а большие (Байтерек, арка) видны за километр.
 */
class RouteView {
  readonly group = new THREE.Group();
  private items: Placed[] = [];
  private fog: THREE.Color;

  constructor(readonly tracker: RouteTracker, night: boolean, fog: string) {
    this.fog = new THREE.Color(fog);
    for (const stop of tracker.route.stops) {
      if (!stop.kind) continue;
      const mesh = routeMesh(stop.kind, night), mat = mesh.material as THREE.MeshStandardMaterial;
      mesh.rotation.y = stop.ry ?? 0;
      this.group.add(mesh);
      this.items.push({ stop, mesh, mat, last: Infinity, ghost: 0, gz: 0 });
    }
  }

  update(dt: number, dz: number) {
    const { pos, route } = this.tracker, len = route.length;
    for (const it of this.items) {
      const { stop, mesh, mat } = it;
      let d = stop.at - pos;
      if (d < -70) d += len; // уже позади: это здание следующего круга
      // После финиша маршрут начинается заново, и здание прыгает далеко вперёд.
      // Чтобы оно не исчезло рывком, ещё секунду показываем его на прежнем месте, растворяя в дымке.
      if (d > it.last + len / 2 && it.last < 300) { it.ghost = 1; it.gz = -it.last; }
      it.last = d;
      const far = stop.far ?? 420, s0 = stop.s ?? 1, x0 = stop.x ?? 0;
      let z: number, x: number, sc: number, haze: number;
      if (it.ghost > 0) {
        it.gz += dz; it.ghost = Math.max(0, it.ghost - dt * 0.9);
        z = it.gz; x = x0; sc = s0; haze = 1 - it.ghost * it.ghost;
      } else {
        if (d > far * 1.15 || d < -70) { mesh.visible = false; continue; }
        const k = 1.7 / far, fogNear = 1 - Math.exp(-((0.0125 * Math.min(d, NEAR_D)) ** 2));
        haze = Math.max(1 - Math.exp(-((k * Math.max(d, 0)) ** 2)), fogNear * 0.3);
        // памятник посреди бульвара: издалека прямо по курсу, вблизи дорога обходит его сбоку
        let side = x0;
        if (stop.axis) { const t = Math.min(1, Math.max(0, (stop.axis - d) / (stop.axis - 70))); side = x0 * t * t * (3 - 2 * t); }
        if (d <= NEAR_D) { z = -d; x = side; sc = s0; }
        else { const f = (NEAR_D + CAM_Z) / (d + CAM_Z); z = CAM_Z - (NEAR_D + CAM_Z); x = side * f; sc = s0 * f; }
      }
      mesh.visible = haze < 0.985;
      mesh.position.set(x, 0, z); mesh.scale.setScalar(sc);
      // дымка: цвет гасим, а цвет тумана добавляем свечением
      mat.color.setScalar(1 - haze);
      mat.emissive.copy(this.fog).multiplyScalar(haze);
    }
  }

  dispose() { for (const it of this.items) { it.mesh.geometry.dispose(); it.mat.dispose(); } }
}

/** Небо, земля, дорога, горы, облака, декор и снег одного мира. */
export class Scenery {
  /** Маршрут по настоящей улице (только у городов мира) */
  readonly route: RouteTracker | null;
  private routeView: RouteView | null = null;
  readonly group = new THREE.Group();
  private roadTex: THREE.Texture;
  private groundTex: THREE.Texture;
  private sky: THREE.Texture;
  private decor: Decor;
  private clouds: THREE.Sprite[] = [];
  private snow: THREE.Points | null = null;
  private rain: THREE.LineSegments | null = null;
  private life: Life | null = null;
  private walkTex: THREE.Texture | null = null;

  /** keep — откуда продолжить маршрут, если мир перестраивается посреди забега (сменилось время суток) */
  constructor(private scene: THREE.Scene, readonly def: WorldDef, keep?: { pos: number; lap: number }) {
    const W = def;
    this.route = W.theme ? new RouteTracker(ROUTES[W.theme]) : null;
    if (this.route && keep) { this.route.pos = keep.pos; this.route.lap = keep.lap; }
    this.sky = canvasTex(4, 256, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, W.skyTop); g.addColorStop(0.5, W.skyBot); g.addColorStop(1, W.fog);
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    scene.background = this.sky;
    // Воздушная дымка: чем дальше, тем сильнее, без резкой границы
    scene.fog = new THREE.FogExp2(W.fog, 0.0125);

    this.groundTex = canvasTex(256, 256, (x, w, h) => speckle(x, w, h, W.ground, W.speck, 2400, 3), true);
    this.groundTex.repeat.set(60, 24);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 270), new THREE.MeshStandardMaterial({ map: this.groundTex, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.03, -115); ground.receiveShadow = true;

    const city = W.decor === 'city';
    this.roadTex = city ? this.makeRailTex(W.asphalt) : this.makeRoadTex(W.asphalt);
    this.roadTex.repeat.set(1, 25);
    const wet = W.weather === 'rain';
    // мокрый асфальт гладкий: в нём отражается небо и огни
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 200), new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: wet ? 0.28 : 0.85, metalness: wet ? 0.15 : 0 }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -90); road.receiveShadow = true;
    this.group.add(ground, road);

    if (city) this.street(!!W.night, wet);
    const snowy = W.decor === 'snow', peaky = W.decor !== 'desert';
    this.hills(-232, mixHex(W.hills[0], W.fog, 0.45), 11, peaky, city ? 26 : 14, city ? 58 : 40);
    this.hills(-205, mixHex(W.hills[1], W.fog, 0.3), 37, peaky, city ? 12 : 8, city ? 34 : 26);
    this.skyObjects();
    if (snowy) this.makeSnow();
    this.decor = new Decor(W.decor, W.night, W.theme);
    this.group.add(this.decor.group);
    if (city) { this.life = new Life(!!W.night); this.group.add(this.life.group); }
    if (wet) this.makeRain();
    if (this.route) { this.routeView = new RouteView(this.route, !!W.night, W.fog); this.group.add(this.routeView.group); this.routeView.update(0, 0); }
    if (W.theme) for (const L of LANDMARKS[W.theme]) {
      const m = landmark(L.kind, !!W.night, W.fog, 0.28);
      m.position.set(L.x, 0, L.z); m.scale.setScalar(L.s); m.rotation.y = L.ry;
      this.group.add(m);
    }
    scene.add(this.group);
  }

  private makeRoadTex(asphalt: string) {
    return canvasTex(256, 512, (x, w, h) => {
      speckle(x, w, h, asphalt, ['#2d2a33', '#5a5563', '#4a4553'], 3200, 2.5);
      const cb = w * 0.06, inner = w - 2 * cb;
      for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#f4efe6' : '#e63946'; x.fillRect(0, (i * h) / 4, cb, h / 4); x.fillRect(w - cb, (i * h) / 4, cb, h / 4); }
      x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(cb, 0, 3, h); x.fillRect(w - cb - 3, 0, 3, h);
      x.fillStyle = 'rgba(0,0,0,.1)';
      for (let l = 0; l < 3; l++) { const cx = cb + (inner * (l + 0.5)) / 3; x.fillRect(cx - 24, 0, 11, h); x.fillRect(cx + 13, 0, 11, h); }
      x.fillStyle = '#f4efe6';
      for (const f of [1 / 3, 2 / 3]) { const cx = cb + inner * f; x.fillRect(cx - 4, h * 0.08, 8, h * 0.42); }
    }, true);
  }

  /** Насыпь со шпалами под три колеи */
  private makeRailTex(gravel: string) {
    return canvasTex(512, 1024, (x, w, h) => {
      speckle(x, w, h, gravel, ['#ffffff', '#3a2f2a', '#d8c7b4', '#5b4c43'], 5200, 4);
      const m = w / ROAD_W, n = 12;
      for (let l = 0; l < 3; l++) for (let i = 0; i < n; i++) {
        const cx = w / 2 + (l - 1) * LANE * m, y = ((i + 0.5) * h) / n, sw = 1.08 * m, sh = h / n * 0.42;
        x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(cx - sw / 2, y - sh / 2 + 5, sw, sh);
        x.fillStyle = i % 2 ? '#8a5f41' : '#946847'; x.fillRect(cx - sw / 2, y - sh / 2, sw, sh);
      }
    }, true);
  }

  /** Рельсы, бордюры и тротуары: неподвижные полосы, движение видно по шпалам и домам */
  private street(night: boolean, wet: boolean) {
    const strip = (w: number, h: number, xs: number[], y: number, color: string, shiny = false, m?: THREE.Material) => {
      const g = mergeGeometries(xs.map((x) => new THREE.BoxGeometry(w, h, 200).translate(x, y, -90)))!;
      const o = new THREE.Mesh(g, m ?? new THREE.MeshStandardMaterial({ color, roughness: shiny ? 0.28 : wet ? 0.35 : 0.9, metalness: shiny ? 0.9 : 0 }));
      o.receiveShadow = true; this.group.add(o);
    };
    strip(0.07, 0.1, [-1, 0, 1].flatMap((l) => [l * LANE - 0.36, l * LANE + 0.36]), 0.05, night ? '#b9b6e6' : '#dfe6ee', true);
    const e = ROAD_W / 2;
    strip(0.22, 0.24, [-e - 0.05, e + 0.05], 0.1, '#ffc83d');
    // тротуар из плитки 60 см: рельеф швов и движение плитки при беге
    const walk = night ? '#6d6590' : '#efe2cd';
    this.walkTex = tileTexture(walk, mixHex(walk, '#000000', 0.25));
    this.walkTex.repeat.set(6, 200 / 0.6);
    strip(3.6, 0.12, [-e - 1.95, e + 1.95], 0.02, walk, false, new THREE.MeshStandardMaterial({ map: this.walkTex, bumpMap: this.walkTex, bumpScale: 1.2, roughness: wet ? 0.3 : 0.88 }));
  }

  private hills(z: number, color: string, seed: number, peaky: boolean, hmin: number, hmax: number) {
    const R = seeded(seed), sh = new THREE.Shape(), caps: [number, number, number][] = [];
    sh.moveTo(-340, -2);
    // Силуэт города вместо гор: прямоугольники разной высоты, кое-где шпили
    if (this.def.horizon === 'skyline') {
      for (let x = -340; x < 340;) {
        const w = 5 + R() * 12, top = hmin * 0.45 + R() * (hmax - hmin) * 0.7;
        sh.lineTo(x, top);
        if (R() > 0.8) { sh.lineTo(x + w * 0.45, top); sh.lineTo(x + w * 0.5, top + 6 + R() * 8); sh.lineTo(x + w * 0.55, top); }
        sh.lineTo(x + w, top); x += w;
      }
      sh.lineTo(340, -2);
      const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color, fog: false }));
      m.position.z = z; this.group.add(m);
      return;
    }
    for (let x = -340; x < 340;) {
      const w = (14 + R() * 28) * (this.def.decor === 'city' ? 3 : 1);
      if (peaky) {
        const top = hmin + R() * (hmax - hmin);
        sh.lineTo(x + w * 0.5, top); sh.lineTo(x + w, hmin * 0.4 + R() * 4);
        if (top > hmin + (hmax - hmin) * 0.4) caps.push([x + w * 0.5, top, w]);
      } else {
        const top = R() > 0.35 ? hmin + R() * (hmax - hmin) : hmin * 0.5;
        sh.lineTo(x + w * 0.12, top); sh.lineTo(x + w * 0.88, top); sh.lineTo(x + w, hmin * 0.4);
      }
      x += w;
    }
    sh.lineTo(340, -2);
    const flat = (s: THREE.Shape, c: string, dz: number) => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: c, fog: false }));
      m.position.z = dz; this.group.add(m);
    };
    flat(sh, color, z);
    for (const [cx, top, w] of caps) {
      const c = new THREE.Shape(), k = this.def.decor === 'city' ? top * 0.3 : Math.min(1, (top / w) * 0.5) * 6 + 1, half = (w * 0.5 * k) / (top - hmin * 0.4) * 0.92;
      c.moveTo(cx - half, top - k); c.lineTo(cx, top); c.lineTo(cx + half, top - k);
      c.lineTo(cx + half * 0.45, top - k * 0.72); c.lineTo(cx + half * 0.05, top - k * 1.12); c.lineTo(cx - half * 0.4, top - k * 0.7);
      flat(c, this.def.night ? '#b3b0dd' : '#ffffff', z + 0.1);
    }
  }

  private skyObjects() {
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#fff3c4', fog: false, depthWrite: false }));
    sun.scale.set(70, 70, 1); sun.position.set(70, 52, -260);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: '#fff8dc', fog: false }));
    disc.position.set(70, 52, -255);
    this.group.add(sun, disc);
    const tex = canvasTex(256, 96, (x) => {
      x.fillStyle = '#fff';
      for (const [a, b, rx, ry] of [[60, 60, 46, 26], [110, 44, 48, 34], [160, 56, 52, 28], [200, 64, 40, 20], [128, 70, 100, 22]] as const) { x.beginPath(); x.ellipse(a, b, rx, ry, 0, 0, 7); x.fill(); }
    });
    const m = new THREE.SpriteMaterial({ map: tex, color: this.def.night ? '#8d78bb' : '#ffffff', fog: false, opacity: this.def.night ? 0.5 : 0.92, depthWrite: false });
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Sprite(m);
      c.scale.set(rnd(34, 56), rnd(12, 18), 1);
      c.position.set(-200 + i * 62 + rnd(-18, 18), rnd(42, 78), rnd(-250, -240));
      this.group.add(c); this.clouds.push(c);
    }
  }

  /** Дождь: косые струи вокруг камеры */
  private makeRain() {
    const n = 900, pos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = rnd(-18, 18), y = rnd(0, 16), z = rnd(-52, 8);
      pos.set([x, y, z, x + 0.04, y + 0.55, z - 0.12], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#cfd8ff', transparent: true, opacity: 0.35, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.group.add(this.rain);
  }

  private makeSnow() {
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = rnd(-22, 22); pos[i * 3 + 1] = rnd(0, 14); pos[i * 3 + 2] = rnd(-60, 8); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snow = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), color: '#ffffff', size: 0.16, transparent: true, depthWrite: false }));
    this.snow.frustumCulled = false;
    this.group.add(this.snow);
  }

  /** dz — на сколько метров трасса проехала за кадр */
  update(dt: number, dz: number, time: number, camX: number) {
    cityClock.uTime.value = time;
    this.life?.update(dt, dz, time);
    if (this.walkTex) this.walkTex.offset.y = (this.walkTex.offset.y + dz / 0.6) % 1;
    if (this.rain) {
      const p = this.rain.geometry.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array;
      for (let i = 0; i < a.length; i += 6) {
        const fall = dt * 22;
        a[i + 1]! -= fall; a[i + 4]! -= fall; a[i + 2]! += dz; a[i + 5]! += dz;
        if (a[i + 1]! < 0) { a[i + 1]! += 16; a[i + 4]! += 16; }
        if (a[i + 2]! > 8) { a[i + 2]! -= 60; a[i + 5]! -= 60; }
      }
      p.needsUpdate = true;
      this.rain.position.x = camX;
    }
    this.roadTex.offset.y = (this.roadTex.offset.y + dz / 8) % 1;
    this.groundTex.offset.y = (this.groundTex.offset.y + dz / 11.25) % 1;
    if (this.route) {
      this.route.advance(dz);
      this.routeView!.update(dt, dz);
      const r = this.route;
      // дом в точке z стоит на метре маршрута pos − z
      this.decor.update(dz, (z, half, side) => r.isOpen(r.pos - z - half, r.pos - z + half, side));
    } else if (dz) this.decor.update(dz);
    for (const c of this.clouds) { c.position.x += dt * 1.2; if (c.position.x > 230) c.position.x = -230; }
    if (this.snow) {
      const p = this.snow.geometry.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array;
      for (let i = 0; i < a.length; i += 3) {
        a[i]! += Math.sin(time + i) * dt * 0.3;
        a[i + 1]! -= dt * (1.2 + (i % 7) * 0.1);
        a[i + 2]! += dz;
        if (a[i + 1]! < 0) a[i + 1]! += 14;
        if (a[i + 2]! > 8) a[i + 2]! -= 68;
      }
      p.needsUpdate = true;
      this.snow.position.x = camX;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.decor.dispose();
    this.routeView?.dispose();
    this.life?.dispose();
    if (this.rain) { this.rain.geometry.dispose(); (this.rain.material as THREE.Material).dispose(); }
    this.sky.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (o instanceof THREE.InstancedMesh || o instanceof THREE.Sprite || !m.isMesh) {
        if (o instanceof THREE.Points) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
        return;
      }
      m.geometry.dispose();
      const mm = m.material as THREE.MeshStandardMaterial;
      mm.map?.dispose(); mm.dispose();
    });
    const cm = this.clouds[0]?.material;
    cm?.map?.dispose(); cm?.dispose();
  }
}
