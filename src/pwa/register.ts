interface InstallPromptEvent extends Event { prompt(): Promise<unknown> }
let deferred: InstallPromptEvent | null = null;

/** Service worker и предложение установить игру.
 *  onUpdate — вышла новая версия и уже включилась: страницу пора перезагрузить. */
export function setupPwa(onInstallable: (can: boolean) => void, onUpdate: () => void = () => location.reload()) {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallPromptEvent; onInstallable(true); });
  window.addEventListener('appinstalled', () => { deferred = null; onInstallable(false); });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // при самой первой установке перезагружать незачем: страница и так свежая
  const hadController = !!navigator.serviceWorker.controller;
  let told = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !told) { told = true; onUpdate(); } });
  navigator.serviceWorker.register('./sw.js')
    .then((reg) => {
      // сразу спрашиваем, не вышла ли новая версия (сам браузер делает это с задержкой)
      void reg.update().catch(() => {});
      // игра часами открыта на доске или в установленном приложении — проверяем обновления, когда к ней возвращаются
      document.addEventListener('visibilitychange', () => { if (!document.hidden) void reg.update().catch(() => {}); });
      return navigator.serviceWorker.ready;
    })
    // модель и wasm (~20 МБ) докачиваются в фоне, не мешая первому запуску
    .then((r) => setTimeout(() => r.active?.postMessage('warm'), 3000))
    .catch((e) => console.info('[pwa] офлайн-режим недоступен:', e));
}
export async function install() { await deferred?.prompt(); deferred = null; }
