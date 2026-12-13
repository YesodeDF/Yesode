import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [tailwindcss(), react()],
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
  ssr: {
    noExternal: ['primereact', 'lucide-react', '@yesode/shared'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: isSsrBuild
      ? undefined
      : {
          output: {
            manualChunks(id) {
              if (id.includes('node_modules/primereact')) return 'vendor-primereact';
              if (id.includes('node_modules/qrcode')) return 'vendor-qrcode';
              if (id.includes('node_modules/i18next') || id.includes('node_modules/react-i18next')) return 'vendor-i18n';
              if (id.includes('node_modules/react-router')) return 'vendor-router';
              return undefined;
            },
          },
        },
  },
}));
