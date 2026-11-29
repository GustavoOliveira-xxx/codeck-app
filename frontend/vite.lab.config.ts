import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Build independente do laboratório de design: caminhos relativos para abrir em qualquer pasta ou hospedagem estática.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist-lab',
    emptyOutDir: true,
    rollupOptions: { input: { index: resolve(__dirname, 'design-lab.html') } },
  },
});
