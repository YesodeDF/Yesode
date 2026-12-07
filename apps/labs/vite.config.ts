import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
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
  },
});
