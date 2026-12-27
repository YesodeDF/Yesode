import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'mail-local-refresh',
      apply: 'serve',
      transformIndexHtml(html) {
        // The development server injects React refresh and CSS. Compiled output uses external files.
        return html
          .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
          .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'");
      },
    },
  ],
  server: { host: '127.0.0.1', strictPort: true },
});
