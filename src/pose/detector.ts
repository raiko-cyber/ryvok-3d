import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark } from './gestures';
import type { LandmarkerFiles } from './landmarker';
import { PlayerFocus } from './select';
import type { FromWorker, ToWorker } from './worker';

type Result = (lm: Landmark[] | null) => void;
type Frame = HTMLVideoElement | HTMLCanvasElement;
interface Backend { detect(video: Frame, t: number): Promise<Landmark[] | null> }

// Абсолютные адреса: воркер лежит в другой папке, относительные там сломались бы
const url = (p: string) => new URL(p, document.baseURI).href;
const files = (kind: 'internal' | 'module_internal'): LandmarkerFiles => ({
  loader: url(`wasm/vision_wasm_${kind}.js`), binary: url(`wasm/vision_wasm_${kind}.wasm`), model: url('models/pose_landmarker_lite.task'),
});

class WorkerBackend implements Backend {
  private resolve: Result | null = null;
  private constructor(private w: Worker) {
    w.onmessage = (e: MessageEvent<FromWorker>) => { if (e.data.type === 'pose') { this.resolve?.(e.data.landmarks); this.resolve = null; } };
  }
  static create(): Promise<WorkerBackend> {
    return new Promise((ok, fail) => {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      const bad = (m: string) => { w.terminate(); fail(new Error(m)); };
      w.onerror = (e) => bad(e.message || 'воркер не запустился');
      w.onmessage = (e: MessageEvent<FromWorker>) => {
        if (e.data.type === 'ready') { w.onerror = null; ok(new WorkerBackend(w)); }
        else if (e.data.type === 'error') bad(e.data.message);
      };
      w.postMessage({ type: 'init', files: files('module_internal') } satisfies ToWorker);
    });
  }
  async detect(video: Frame, t: number) {
    const bitmap = await createImageBitmap(video);
    return new Promise<Landmark[] | null>((res) => {
      const timer = setTimeout(() => { this.resolve = null; res(null); }, 4000); // воркер завис — не блокируем цикл навсегда
      this.resolve = (lm) => { clearTimeout(timer); res(lm); };
      this.w.postMessage({ type: 'frame', bitmap, t } satisfies ToWorker, [bitmap]);
    });
  }
}

/** Запасной вариант для браузеров, где MediaPipe не запускается в воркере. */
class PageBackend implements Backend {
  private constructor(private p: PoseLandmarker) {}
  static async create() {
    const { createLandmarker } = await import('./landmarker');
    return new PageBackend(await createLandmarker(files('internal')));
  }
  async detect(video: Frame, t: number): Promise<Landmark[] | null> {
    // Распознавание занимает поток целиком: между кадрами даём странице отрисоваться и обработать ввод
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
    if (video instanceof HTMLVideoElement && (video.readyState < 2 || !video.videoWidth)) return null; // камеру успели выключить
    return (this.p.detectForVideo(video, t).landmarks[0] as Landmark[] | undefined) ?? null;
  }
}

/** Цикл распознавания. Живёт отдельно от отрисовки: новый кадр берём, только когда готов прошлый. */
export class PoseDetector {
  onPose: Result = () => {};
  /** Распознанных кадров в секунду */
  fps = 0;
  readonly focus = new PlayerFocus();
  private mask: HTMLCanvasElement | null = null;
  private backend: Promise<Backend> | null = null;
  private loop = 0;

  load(): Promise<Backend> {
    this.backend ??= WorkerBackend.create()
      .catch((e): Promise<Backend> => { console.info('[поза] воркер недоступен, работаю на странице:', e); return PageBackend.create(); })
      .catch((e) => { this.backend = null; throw e; });
    return this.backend;
  }

  /** Кадр для распознавания: при зрителях всё, кроме окна вокруг игрока, закрашено */
  private frame(video: HTMLVideoElement, t: number): Frame {
    const win = this.focus.window(t);
    if (!win) return video;
    const c = (this.mask ??= document.createElement('canvas')), w = video.videoWidth, h = video.videoHeight;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d')!, x0 = Math.round(win[0] * w), dw = Math.round((win[1] - win[0]) * w);
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    g.drawImage(video, x0, 0, dw, h, x0, 0, dw, h);
    return c;
  }

  async start(video: HTMLVideoElement) {
    const id = ++this.loop, backend = await this.load();
    let count = 0, since = performance.now(), seen = -1;
    while (id === this.loop) {
      if (document.hidden || video.readyState < 2 || video.currentTime === seen) { await new Promise((r) => setTimeout(r, document.hidden ? 200 : 6)); continue; }
      seen = video.currentTime;
      let lm: Landmark[] | null = null;
      try { const t = performance.now(); lm = this.focus.accept(await backend.detect(this.frame(video, t), t), t); } catch (e) { console.warn('[поза]', e); await new Promise((r) => setTimeout(r, 100)); }
      if (id !== this.loop) return;
      count++;
      const now = performance.now();
      if (now - since > 1000) { this.fps = Math.round((count * 1000) / (now - since)); count = 0; since = now; }
      this.onPose(lm);
    }
  }
  stop() { this.loop++; this.fps = 0; }
}
