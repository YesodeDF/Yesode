import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

function gscVerificationPlugin(): Plugin {
  return {
    name: 'yesode-site-gsc-verification',
    transformIndexHtml(html) {
      const token = process.env.VITE_GSC_VERIFICATION?.trim();
      if (!token) return html;
      return {
        html,
        tags: [
          {
            tag: 'meta',
            attrs: {
              name: 'google-site-verification',
              content: token,
            },
            injectTo: 'head',
          },
        ],
      };
    },
  };
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    gscVerificationPlugin(),
    react({
      babel: {
        plugins: [['babel-plugin-react-compiler']],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '../../src'),
      '@modules': path.resolve(__dirname, '../../src/modules'),
      '@shared': path.resolve(__dirname, '../../src/shared'),
    },
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
  build: {
    outDir: 'dist',
  },
});
