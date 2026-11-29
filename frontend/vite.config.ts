import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Grava um identificador de build no Service Worker para versionar e descartar caches antigos a cada publicação.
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

// A API é servida pela mesma origem via proxy (cookies de sessão e CSRF sem CORS).
// CODECK_PORT define a porta do backend local (padrão 8080; o guia usa 18085).
const apiPort = process.env.CODECK_PORT || '8080';
const target = `http://127.0.0.1:${apiPort}`;

export default defineConfig({
  plugins: [react(), swVersion()],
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
