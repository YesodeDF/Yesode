import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createMailDevProxyPlugin } from '../../scripts/dev-vm/mail-dev-proxy.mjs';

export default defineConfig(({ command }) => {
  const devStackEnabled = command === 'serve' && process.env.YESODE_DEV_STACK === '1';
  const certPath = process.env.MAIL_DEV_TLS_CERT;
  const keyPath = process.env.MAIL_DEV_TLS_KEY;
  const devHttps =
    devStackEnabled && certPath && keyPath && fs.existsSync(certPath) && fs.existsSync(keyPath)
      ? { cert: fs.readFileSync(certPath), key: fs.readFileSync(keyPath) }
      : undefined;

  return {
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
      ...(devStackEnabled ? [createMailDevProxyPlugin()] : []),
    ],
    server: {
      host: '127.0.0.1',
      port: 5177,
      strictPort: true,
      https: devHttps,
      allowedHosts: devStackEnabled ? ['mail.yesode.test', 'localhost', '127.0.0.1'] : ['localhost', '127.0.0.1'],
    },
  };
});
