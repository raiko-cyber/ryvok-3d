interface InstallPromptEvent extends Event { prompt(): Promise<unknown> }
let deferred: InstallPromptEvent | null = null;

/** Service worker и предложение установить игру. */
export function setupPwa(onInstallable: (can: boolean) => void) {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallPromptEvent; onInstallable(true); });
  window.addEventListener('appinstalled', () => { deferred = null; onInstallable(false); });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    // модель и wasm (~20 МБ) докачиваются в фоне, не мешая первому запуску
    .then((r) => setTimeout(() => r.active?.postMessage('warm'), 3000))
    .catch((e) => console.info('[pwa] офлайн-режим недоступен:', e));
}
export async function install() { await deferred?.prompt(); deferred = null; }
