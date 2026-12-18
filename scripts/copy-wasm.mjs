// Копирует wasm-файлы MediaPipe из node_modules в public/, чтобы игра не зависела от CDN.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const to = join(root, 'public/wasm');
if (!existsSync(from)) {
  console.warn('[assets] пакет @mediapipe/tasks-vision не установлен, wasm не скопирован');
  process.exit(0);
}
mkdirSync(to, { recursive: true });
// internal — для основного потока, module_internal — для Web Worker
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  copyFileSync(join(from, f), join(to, f));
}
console.log('[assets] wasm скопирован в public/wasm');
