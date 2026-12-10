import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { createYesodeDevApiPlugin } from '../../scripts/vite-dev-api-plugin';

const repoRoot = path.resolve(__dirname, '../..');

export default defineConfig({
  plugins: [
    createYesodeDevApiPlugin(
      {
        '/api/portal/auth': path.resolve(__dirname, 'src/http/portalAuthHandler.ts'),
        '/api/portal': path.resolve(__dirname, 'src/http/portalApiHandler.ts'),
        '/api/health': path.resolve(repoRoot, 'packages/shared/src/health/livenessHandler.ts'),
      },
      repoRoot,
    ),
    tailwindcss(),
    react(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        loadPaths: [path.resolve(__dirname, '../../packages/shared/src/theme/styles')],
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
