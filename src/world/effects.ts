import * as THREE from 'three';
import { rnd } from '../util';
import { glowTex } from './materials';

interface Spark { s: THREE.Sprite; life: number; v: THREE.Vector3 }

/** Искры (пул спрайтов) и пузырь щита. */
export class Effects {
  private sparks: Spark[] = [];
  private shield: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < 40; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), blending: THREE.AdditiveBlending, depthWrite: false }));
      s.visible = false; scene.add(s);
      this.sparks.push({ s, life: 0, v: new THREE.Vector3() });
    }
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), new THREE.MeshStandardMaterial({ color: '#5ab0ff', emissive: '#2a7be0', emissiveIntensity: 0.7, transparent: true, opacity: 0.28, depthWrite: false }));
    this.shield.visible = false; scene.add(this.shield);
  }

  burst(x: number, y: number, z: number, n = 5, color = '#ffd34d') {
    for (const p of this.sparks) {
      if (p.life > 0) continue;
      p.life = rnd(0.3, 0.5); p.s.visible = true; p.s.position.set(x, y, z);
      p.s.material.color.set(color); p.v.set(rnd(-2, 2), rnd(1.5, 4), rnd(-1, 2));
      if (--n <= 0) break;
    }
  }

  update(dt: number, shieldOn: boolean, x: number, y: number) {
    for (const p of this.sparks) {
      if (p.life <= 0) continue;
      p.life -= dt; p.v.y -= 9 * dt;
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.setScalar(Math.max(0.001, p.life * 0.9));
      if (p.life <= 0) p.s.visible = false;
    }
    this.shield.visible = shieldOn;
    this.shield.position.set(x, y + 0.95, 0);
  }
}
