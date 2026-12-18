import { isVisible, type GestureTracker, type Landmark } from './gestures';

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]] as const;
const DOTS = [0, 11, 12, 15, 16, 23, 24, 25, 26];

/** Рисует поверх видео скелет, зоны дорожек и линии прыжка и приседа. */
export class Preview {
  private x: CanvasRenderingContext2D;
  constructor(private canvas: HTMLCanvasElement) { this.x = canvas.getContext('2d')!; }

  draw(lm: Landmark[] | null, g: GestureTracker) {
    const { canvas: c, x } = this, w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    const W = Math.round(w * d), H = Math.round(h * d);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h);
    if (g.calibrated) this.guides(g, w, h);
    if (!lm) return;
    const pt = (i: number): [number, number] => [(1 - lm[i]!.x) * w, lm[i]!.y * h];
    x.lineCap = 'round'; x.lineWidth = Math.max(3, w / 90); x.strokeStyle = '#fff';
    x.beginPath();
    for (const [i, j] of BONES) if (isVisible(lm, i) && isVisible(lm, j)) { x.moveTo(...pt(i)); x.lineTo(...pt(j)); }
    x.stroke();
    x.fillStyle = '#ff5a36';
    for (const i of DOTS) if (isVisible(lm, i)) { x.beginPath(); x.arc(...pt(i), Math.max(4, w / 70), 0, 7); x.fill(); }
  }

  private guides(g: GestureTracker, w: number, h: number) {
    const { x } = this, a = (g.base.cx - g.laneThreshold) * w, b = (g.base.cx + g.laneThreshold) * w;
    const [from, to] = ([[0, a], [a, b], [b, w]] as const)[g.zone];
    x.fillStyle = 'rgba(255,200,61,.2)'; x.fillRect(from, 0, to - from, h);
    const line = (color: string, x1: number, y1: number, x2: number, y2: number) => { x.strokeStyle = color; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); };
    x.setLineDash([6, 6]); x.lineWidth = 2;
    for (const v of [a, b]) line('rgba(255,255,255,.7)', v, 0, v, h);
    x.font = '700 11px "Rubik Variable", system-ui, sans-serif';
    const label = (t: string, color: string, y: number) => { x.fillStyle = color; x.fillText(t, 6, y); };
    if (!g.quiet) { const y = g.jumpLine * h; line('#7dffb0', 0, y, w, y); label('прыжок', '#7dffb0', y - 4); }
    const y = g.squatLine * h; line('#ffb347', 0, y, w, y); label('присед', '#ffb347', y + 12);
    x.setLineDash([]);
  }
}
