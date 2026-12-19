import './style.css';
import { App } from './game/app';
import { setLang, tr } from './i18n';
import { openStore } from './save/store';

async function boot() {
  const store = openStore();
  setLang(store.data.lang);
  // Шрифт нужен до создания текстур с текстом («×2», номер на майке)
  await Promise.race([document.fonts.load('900 70px "Rubik Variable"', '×2 7 Рывок'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  let app: App;
  try { app = new App(store); } catch (e) {
    console.error(e);
    document.querySelector('#boot .spin')?.remove();
    document.getElementById('bootTxt')!.textContent = tr('Браузер не поддерживает 3D-графику (WebGL 2). Обнови браузер или попробуй Chrome, Edge или Safari.');
    return;
  }
  app.start();
  // Для отладки и автотестов: ?debug открывает доступ к состоянию игры
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) Object.assign(window, { __ryvok: app });
}
void boot();
