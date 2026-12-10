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
        '/api/observatory/admin': path.resolve(__dirname, 'src/observatory/infrastructure/http/adminHandler.ts'),
        '/api/observatory/collect': path.resolve(__dirname, 'src/observatory/infrastructure/http/collectHandler.ts'),
        '/api/observatory/cron': path.resolve(__dirname, 'src/observatory/infrastructure/http/cronHandler.ts'),
        '/api/observatory/events': path.resolve(__dirname, 'src/observatory/infrastructure/http/eventsHandler.ts'),
        '/api/internal/os': path.resolve(__dirname, 'src/internal-os/internalOsHandler.ts'),
        '/api/crm/ingest-lead': path.resolve(__dirname, 'src/crm/leadIngestHandler.ts'),
        '/api/send-invite': path.resolve(__dirname, 'src/meetings/infrastructure/http/sendInviteHandler.ts'),
        '/api/seo/*': path.resolve(__dirname, 'src/seo/infrastructure/http/seoApiHandler.ts'),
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
