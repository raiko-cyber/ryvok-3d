import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import { createLandmarker, type LandmarkerFiles } from './landmarker';

export type ToWorker = { type: 'init'; files: LandmarkerFiles } | { type: 'frame'; bitmap: ImageBitmap; t: number };
export type FromWorker = { type: 'ready' } | { type: 'error'; message: string } | { type: 'pose'; landmarks: { x: number; y: number; visibility: number }[] | null };

let pose: PoseLandmarker | null = null;
const send = (m: FromWorker) => (self as unknown as Worker).postMessage(m);

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const d = e.data;
  if (d.type === 'init') {
    try { pose = await createLandmarker(d.files); send({ type: 'ready' }); }
    catch (err) { send({ type: 'error', message: String(err) }); }
    return;
  }
  let landmarks: (FromWorker & { type: 'pose' })['landmarks'] = null;
  try {
    const lm = pose?.detectForVideo(d.bitmap, d.t).landmarks[0];
    if (lm) landmarks = lm.map((p) => ({ x: p.x, y: p.y, visibility: p.visibility }));
  } catch (err) { console.warn('[поза]', err); }
  d.bitmap.close();
  send({ type: 'pose', landmarks });
};
