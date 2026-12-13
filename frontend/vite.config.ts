import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

function swVersion() {
  return {
    name: 'codeck-sw-version',
    apply: 'build' as const,
    closeBundle() {
      const file = resolve(__dirname, 'dist/sw.js');
      if (!existsSync(file)) return;
      const id = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
      writeFileSync(file, readFileSync(file, 'utf8').replace('__BUILD_ID__', id));
    },
  };
}

// A raiz mostra a página de apresentação estática (public/inicio), como no servidor da API (WebConfig).
function apresentacaoNaRaiz() {
  const reescrever = (req: { url?: string; method?: string }, _res: unknown, next: () => void) => {
    const u = req.url || '';
    if (req.method === 'GET' && (u === '/' || u.startsWith('/?'))) req.url = '/inicio/index.html' + u.slice(1);
    next();
  };
  return {
    name: 'codeck-apresentacao',
    configureServer(server: { middlewares: { use: (fn: typeof reescrever) => void } }) { server.middlewares.use(reescrever); },
    configurePreviewServer(server: { middlewares: { use: (fn: typeof reescrever) => void } }) { server.middlewares.use(reescrever); },
  };
}

const apiPort = process.env.CODECK_PORT || '8080';
const target = `http://127.0.0.1:${apiPort}`;

export default defineConfig({
  plugins: [react(), swVersion(), apresentacaoNaRaiz()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': { target, changeOrigin: false },
      '/v3': { target },
      '/swagger-ui': { target },
    },
  },
  preview: { host: '127.0.0.1', port: 4173, proxy: { '/api': { target } } },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
