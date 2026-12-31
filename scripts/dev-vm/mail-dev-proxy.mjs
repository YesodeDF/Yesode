// Development-only Mail proxy plugin for Vite (`apply: 'serve'`).
// NEVER imported by apps/mail/api/proxy.mjs, apps/mail/server/bff.mjs, or production builds.
import { allowsRequest } from '../../apps/mail/server/routes.mjs';

const FORWARDED_HEADERS = ['cookie', 'origin', 'x-csrf-token', 'content-type'];
const MAX_BODY_BYTES = 1024 * 1024;

function resolveRequestAuthority(headers) {
  const authority = headers[':authority'];
  const host = headers.host;
  if (typeof authority === 'string' && typeof host === 'string' && authority.toLowerCase() !== host.toLowerCase()) {
    return '';
  }
  const raw = typeof authority === 'string' ? authority : typeof host === 'string' ? host : '';
  if (!raw || /[\s@/\\,]/.test(raw)) return '';
  return raw;
}

export function createMailDevProxyPlugin() {
  const bffOriginRaw = process.env.MAIL_DEV_BFF_ORIGIN || 'http://127.0.0.1:18095';
  const bridgeSecret = process.env.MAIL_DEV_BRIDGE_SECRET || '';
  const allowedHost = (process.env.MAIL_DEV_ALLOWED_HOST || 'mail.yesode.test').toLowerCase();
  const publicPort = process.env.YESODE_DEV_HTTPS_PORT || '8443';
  const publicOrigin = `https://${allowedHost}${publicPort === '443' ? '' : `:${publicPort}`}`;

  return {
    name: 'yesode-mail-dev-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '/';
        const authority = resolveRequestAuthority(req.headers);
        const [hostHeader, portPart] = authority.toLowerCase().split(':');

        // Prevent accidental direct use of Vite's internal port (5177); route to the official SNI origin (8443).
        if (portPart === '5177' && rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
          if (req.method === 'GET' || req.method === 'HEAD') {
            res.statusCode = 302;
            res.setHeader('Location', `${publicOrigin}${rawUrl}`);
            res.setHeader('Cache-Control', 'no-store');
            res.end();
          } else {
            res.statusCode = 421;
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Cache-Control', 'no-store');
            res.end(JSON.stringify({ error: 'use_official_origin', origin: publicOrigin }));
          }
          return;
        }

        if (
          !rawUrl.startsWith('/api/auth/') &&
          !rawUrl.startsWith('/api/mail/') &&
          !rawUrl.startsWith('/api/public/')
        ) {
          next();
          return;
        }

        if (hostHeader !== allowedHost && hostHeader !== 'localhost' && hostHeader !== '127.0.0.1') {
          res.statusCode = 404;
          res.end();
          return;
        }

        const parsed = new URL(rawUrl, `https://${authority || allowedHost}`);
        if (!allowsRequest(parsed.pathname, req.method || 'GET')) {
          res.statusCode = 404;
          res.end();
          return;
        }

        if (bridgeSecret.length < 32) {
          res.statusCode = 503;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'dev_bridge_not_configured' }));
          return;
        }

        try {
          const target = new URL(`${parsed.pathname}${parsed.search}`, bffOriginRaw);
          if (target.hostname !== '127.0.0.1' && target.hostname !== 'localhost') {
            throw new Error('dev_proxy_must_target_loopback');
          }

          const headers = { 'X-Yesode-Mail-Bridge': bridgeSecret };
          for (const name of FORWARDED_HEADERS) {
            const val = req.headers[name];
            if (typeof val === 'string') headers[name] = val;
          }

          const isMutation = req.method !== 'GET' && req.method !== 'HEAD';
          let body;
          if (isMutation) {
            const chunks = [];
            let size = 0;
            for await (const chunk of req) {
              size += chunk.length;
              if (size > MAX_BODY_BYTES) {
                res.statusCode = 413;
                res.end();
                return;
              }
              chunks.push(chunk);
            }
            body = Buffer.concat(chunks);
          }

          const upstream = await fetch(target, {
            method: req.method,
            headers,
            body,
            redirect: 'manual',
            signal: AbortSignal.timeout(24000),
          });

          res.setHeader('Cache-Control', 'private, no-store');
          const cookies = upstream.headers.getSetCookie();
          if (cookies.length) res.setHeader('Set-Cookie', cookies);
          for (const h of ['content-type', 'location', 'retry-after']) {
            const v = upstream.headers.get(h);
            if (v) res.setHeader(h, v);
          }
          res.statusCode = upstream.status;
          res.end(Buffer.from(await upstream.arrayBuffer()));
        } catch {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'dev_bff_unavailable' }));
        }
      });
    },
  };
}
