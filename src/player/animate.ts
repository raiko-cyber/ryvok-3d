import * as THREE from 'three';
import { damp } from '../util';
import { charById } from './characters';
import { buildRig, type Rig } from './rig';

export type Pose = 'run' | 'jump' | 'duck' | 'idle';

/** Персонаж в сцене: смена модели и процедурная анимация. */
export class Player {
  private rigs = new Map<string, Rig>();
  private rig: Rig | null = null;
  private phase = 0;
  id = '';
  readonly root = new THREE.Group();

  constructor(scene: THREE.Scene) { scene.add(this.root); }

  setCharacter(id: string) {
    if (id === this.id) return;
    if (this.rig) this.root.remove(this.rig.root);
    let r = this.rigs.get(id);
    if (!r) this.rigs.set(id, (r = buildRig(charById(id))));
    this.rig = r; this.id = id;
    this.root.add(r.root);
  }

  /** pose = null — замереть (пауза). armsUp — прыжок в тихом режиме. */
  update(dt: number, time: number, pose: Pose | null, speed: number, armsUp = false) {
    const r = this.rig;
    if (!r || !pose) return;
    if (speed) this.phase += dt * (5 + speed * 0.42);
    const ph = this.phase, s = Math.sin(ph);
    // высота таза, наклон и поворот груди; бёдра, колени, плечи, локти (левые и правые)
    let hy = 0.95, cx = -0.18, cy = 0, tilt = 0;
    let tl = 0, tr = 0, kl = 0, kr = 0, al = 0, ar = 0, el = 0.3, er = 0.3, spread = 0.08;
    if (pose === 'run') {
      tl = s * 0.95; tr = -s * 0.95;
      kl = -(0.25 + 1.45 * Math.max(0, -Math.sin(ph + 0.6))); kr = -(0.25 + 1.45 * Math.max(0, Math.sin(ph + 0.6)));
      al = -s * 0.9; ar = s * 0.9; el = er = 1.5;
      hy = 0.95 + Math.abs(Math.cos(ph)) * 0.07; cy = s * 0.14;
    } else if (pose === 'jump') {
      tl = 1.2; tr = -0.25; kl = -1; kr = -1.5; cx = -0.1;
      al = armsUp ? 2.9 : 2.3; ar = armsUp ? 2.9 : -0.6; el = 0.3; er = armsUp ? 0.3 : 1;
    } else if (pose === 'duck') {
      hy = 0.52; tl = tr = 1.55; kl = kr = -2.35; al = ar = 1.1; el = er = 0.9; cx = -0.55;
    } else {
      const b = Math.sin(time * 2.2);
      cx = -0.02 + b * 0.02; al = 0.08; ar = -0.08; el = er = 0.25; kl = kr = -0.05; hy = 0.95 + b * 0.006;
      tilt = Math.sin(time * 0.9) * 0.03; spread = 0.14;
    }
    const a = damp(16, dt), go = (o: THREE.Vector3 | THREE.Euler, k: 'x' | 'y' | 'z', v: number) => { o[k] += (v - o[k]) * a; };
    const [L, R] = r.legs as [Rig['legs'][0], Rig['legs'][0]], [AL, AR] = r.arms as [Rig['arms'][0], Rig['arms'][0]];
    go(r.hips.position, 'y', hy); go(r.hips.rotation, 'z', tilt);
    go(r.chest.rotation, 'x', cx); go(r.chest.rotation, 'y', cy);
    go(r.head.rotation, 'x', -cx * 0.7);
    go(L.thigh.rotation, 'x', tl); go(R.thigh.rotation, 'x', tr); go(L.knee.rotation, 'x', kl); go(R.knee.rotation, 'x', kr);
    go(AL.shoulder.rotation, 'x', al); go(AR.shoulder.rotation, 'x', ar); go(AL.elbow.rotation, 'x', el); go(AR.elbow.rotation, 'x', er);
    go(AL.shoulder.rotation, 'z', -spread); go(AR.shoulder.rotation, 'z', spread);
    if (r.tail) r.tail.rotation.x = -0.5 + (pose === 'idle' ? Math.sin(time * 2) * 0.05 : Math.sin(ph * 2) * 0.28);
  }
}
