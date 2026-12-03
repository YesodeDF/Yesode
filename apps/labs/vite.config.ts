import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

const rootSrc = path.resolve(__dirname, '../../src');

export default defineConfig({
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: {
      '@': rootSrc,
      '@modules': path.resolve(rootSrc, 'modules'),
      '@shared': path.resolve(rootSrc, 'shared'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
