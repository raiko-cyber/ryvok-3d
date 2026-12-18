import * as THREE from 'three';
import { ROAD_W } from '../game/balance';
import { mixHex, rnd, seeded } from '../util';
import { Decor } from './decor';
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

/** Небо, земля, дорога, горы, облака, декор и снег одного мира. */
export class Scenery {
  readonly group = new THREE.Group();
  private roadTex: THREE.Texture;
  private groundTex: THREE.Texture;
  private sky: THREE.Texture;
  private decor: Decor;
  private clouds: THREE.Sprite[] = [];
  private snow: THREE.Points | null = null;

  constructor(private scene: THREE.Scene, readonly def: WorldDef) {
    const W = def;
    this.sky = canvasTex(4, 256, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, W.skyTop); g.addColorStop(0.5, W.skyBot); g.addColorStop(1, W.fog);
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    scene.background = this.sky;
    scene.fog = new THREE.Fog(W.fog, 42, 125);

    this.groundTex = canvasTex(256, 256, (x, w, h) => speckle(x, w, h, W.ground, W.speck, 2400, 3), true);
    this.groundTex.repeat.set(60, 24);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 270), new THREE.MeshStandardMaterial({ map: this.groundTex, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.03, -115); ground.receiveShadow = true;

    this.roadTex = this.makeRoadTex(W.asphalt);
    this.roadTex.repeat.set(1, 25);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 200), new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: 0.85 }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -90); road.receiveShadow = true;
    this.group.add(ground, road);

    const snowy = W.decor === 'snow';
    this.hills(-232, mixHex(W.hills[0], W.fog, 0.45), 11, snowy, 14, 40);
    this.hills(-205, mixHex(W.hills[1], W.fog, 0.3), 37, snowy, 8, 26);
    this.skyObjects();
    if (snowy) this.makeSnow();
    this.decor = new Decor(W.decor);
    this.group.add(this.decor.group);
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

  private hills(z: number, color: string, seed: number, peaky: boolean, hmin: number, hmax: number) {
    const R = seeded(seed), sh = new THREE.Shape(), caps: [number, number, number][] = [];
    sh.moveTo(-340, -2);
    for (let x = -340; x < 340;) {
      const w = 14 + R() * 28;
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
      const c = new THREE.Shape(), k = Math.min(1, (top / w) * 0.5) * 6 + 1, half = (w * 0.5 * k) / (top - hmin * 0.4) * 0.92;
      c.moveTo(cx - half, top - k); c.lineTo(cx, top); c.lineTo(cx + half, top - k);
      c.lineTo(cx + half * 0.45, top - k * 0.72); c.lineTo(cx + half * 0.05, top - k * 1.12); c.lineTo(cx - half * 0.4, top - k * 0.7);
      flat(c, '#ffffff', z + 0.1);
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
    const m = new THREE.SpriteMaterial({ map: tex, fog: false, opacity: 0.92, depthWrite: false });
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Sprite(m);
      c.scale.set(rnd(34, 56), rnd(12, 18), 1);
      c.position.set(-200 + i * 62 + rnd(-18, 18), rnd(42, 78), rnd(-250, -240));
      this.group.add(c); this.clouds.push(c);
    }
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
    this.roadTex.offset.y = (this.roadTex.offset.y + dz / 8) % 1;
    this.groundTex.offset.y = (this.groundTex.offset.y + dz / 11.25) % 1;
    if (dz) this.decor.update(dz);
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
