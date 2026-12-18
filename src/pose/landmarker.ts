import { PoseLandmarker } from '@mediapipe/tasks-vision';

export interface LandmarkerFiles { loader: string; binary: string; model: string }

/** Создаёт распознаватель на видеокарте, а если не вышло — на процессоре. Работает и в воркере, и на странице. */
export async function createLandmarker(f: LandmarkerFiles): Promise<PoseLandmarker> {
  const make = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(
    { wasmLoaderPath: f.loader, wasmBinaryPath: f.binary },
    {
      baseOptions: { modelAssetPath: f.model, delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      ...(typeof document === 'undefined' ? { canvas: new OffscreenCanvas(1, 1) } : {}),
    },
  );
  try { return await make('GPU'); } catch (e) {
    console.info('[поза] GPU недоступен, считаю на процессоре', e);
    return make('CPU');
  }
}
