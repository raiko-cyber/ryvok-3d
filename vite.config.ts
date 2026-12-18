import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig, type Plugin } from 'vite';

/** Собирает dist/sw.js: подставляет в шаблон список файлов сборки и их хеши. */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'ryvok-service-worker',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? walk(p) : [p];
      });
      const files = walk(outDir).map((p) => ({ p, url: './' + relative(outDir, p).replaceAll('\\', '/') }))
        .filter(({ url }) => url !== './sw.js' && !url.endsWith('.map'));
      // Тяжёлые файлы распознавания живут в отдельном кеше: обновление игры их не перекачивает.
      const isHeavy = (u: string) => u.startsWith('./wasm/') || u.startsWith('./models/');
      const heavy = files.filter(({ url }) => isHeavy(url));
      const shell = files.filter(({ url }) => !isHeavy(url));
      const hash = (list: typeof files) => {
        const h = createHash('sha256');
        for (const { p, url } of list) h.update(url).update(readFileSync(p));
        return h.digest('hex').slice(0, 12);
      };
      // Версия для основного потока (запасная) кешируется, только если понадобилась.
      const warm = heavy.filter(({ url }) => !url.includes('vision_wasm_internal'));
      const sw = readFileSync('src/pwa/sw.template.js', 'utf8')
        .replace('__SHELL_VERSION__', hash(shell))
        .replace('__HEAVY_VERSION__', hash(heavy))
        .replace('__SHELL_FILES__', JSON.stringify(shell.map((f) => f.url)))
        .replace('__HEAVY_FILES__', JSON.stringify(warm.map((f) => f.url)));
      writeFileSync(join(outDir, 'sw.js'), sw);
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './', // относительные пути: сборка работает и в подпапке GitHub Pages
  plugins: [serviceWorker(), ...(mode === 'phone' ? [basicSsl()] : [])],
  worker: { format: 'es' as const },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
}) as never);
