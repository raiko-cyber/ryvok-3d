import { tr } from '../i18n';

export type CameraProblem = 'insecure' | 'denied' | 'missing' | 'busy' | 'other';
export class CameraError extends Error {
  constructor(readonly problem: CameraProblem, detail = '') { super(detail); }
}

const TEXT: Record<CameraProblem, string> = {
  insecure: 'Браузер не даёт камеру этой странице. Открой игру по адресу https:// или на localhost в Chrome, Edge или Safari.',
  denied: 'Доступ к камере запрещён. Нажми на значок камеры или замка в адресной строке, разреши доступ и попробуй снова.',
  missing: 'Камера не найдена. Подключи веб-камеру или играй без неё.',
  busy: 'Камера занята другой программой (Zoom, Telegram и т. п.). Закрой её и попробуй снова.',
  other: 'Камера не запустилась. Попробуй ещё раз или перезагрузи страницу.',
};
export const cameraErrorText = (e: unknown) => {
  const c = e instanceof CameraError ? e : new CameraError('other');
  return tr(TEXT[c.problem]) + (c.problem === 'other' && c.message ? ` (${c.message})` : '');
};

export function classify(e: unknown): CameraError {
  const name = (e as DOMException | null)?.name ?? '', msg = (e as Error | null)?.message ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return new CameraError('denied', msg);
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return new CameraError('missing', msg);
  if (name === 'NotReadableError' || name === 'AbortError') return new CameraError('busy', msg);
  return new CameraError('other', msg);
}

/** Фронтальная камера 640×480. Поток остаётся в этой вкладке: ни записи, ни отправки. */
export class Camera {
  private stream: MediaStream | null = null;
  /** Камеру отключили или её забрала другая программа */
  onLost: () => void = () => {};
  constructor(readonly video: HTMLVideoElement) {}

  get active() { return !!this.stream?.active; }
  get aspect() { return (this.video.videoWidth || 4) / (this.video.videoHeight || 3); }

  /** Камеры устройства. Названия и полный список браузер отдаёт только после разрешения. */
  async list() { try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch { return []; } }
  get deviceId() { return this.stream?.getVideoTracks()[0]?.getSettings().deviceId ?? ''; }

  /** deviceId — желаемая камера; если её нет, браузер возьмёт другую */
  async open(deviceId = '') {
    if (this.active) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new CameraError('insecure');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(deviceId ? { deviceId: { ideal: deviceId } } : { facingMode: 'user' }), width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
      this.stream = s;
      s.getVideoTracks()[0]?.addEventListener('ended', () => { if (this.stream === s) { this.close(); this.onLost(); } });
      this.video.srcObject = s;
      await this.video.play();
    } catch (e) { this.close(); throw classify(e); }
  }
  close() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null; this.video.srcObject = null;
  }
}
