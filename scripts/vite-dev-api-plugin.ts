import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import dotenv from 'dotenv';
import type { Plugin, ViteDevServer } from 'vite';

export interface DevApiRouteMap {
  /** Exact path or prefix (when ending with /*) -> absolute path to TS handler module */
  [route: string]: string;
}

function readRequestBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      if (chunks.length === 0) return resolve(undefined);
      const raw = Buffer.concat(chunks).toString('utf8');
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      if (contentType.includes('application/json')) {
        try {
          return resolve(JSON.parse(raw));
        } catch {
          return resolve(raw);
        }
      }
      return resolve(raw);
    });
    req.on('error', reject);
  });
}

function createVercelResponseAdapter(res: ServerResponse) {
  const adapted = res as ServerResponse & {
    status: (code: number) => unknown;
    json: (payload: unknown) => unknown;
    send: (payload: unknown) => unknown;
  };
  adapted.status = (code: number) => {
    res.statusCode = code;
    return adapted;
  };
  adapted.json = (payload: unknown) => {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.end(JSON.stringify(payload));
    return adapted;
  };
  adapted.send = (payload: unknown) => {
    if (Buffer.isBuffer(payload) || typeof payload === 'string') {
      res.end(payload);
    } else if (payload === undefined || payload === null) {
      res.end();
    } else {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(payload));
    }
    return adapted;
  };
  return adapted;
}

function resolveHandlerPath(pathname: string, routes: DevApiRouteMap): string | null {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (routes[normalized]) return routes[normalized];
  for (const [pattern, target] of Object.entries(routes)) {
    if (pattern.endsWith('/*')) {
      const prefix = pattern.slice(0, -2);
      if (normalized === prefix || normalized.startsWith(`${prefix}/`)) {
        return target;
      }
    }
  }
  return null;
}

export function createYesodeDevApiPlugin(routes: DevApiRouteMap, repoRoot: string): Plugin {
  return {
    name: 'yesode-dev-api-middleware',
    configureServer(server: ViteDevServer) {
      dotenv.config({ path: path.join(repoRoot, '.env') });

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '';
        if (!rawUrl.startsWith('/api/') && rawUrl !== '/api') {
          return next();
        }

        const parsed = new URL(rawUrl, 'http://localhost');
        const handlerFile = resolveHandlerPath(parsed.pathname, routes);
        if (!handlerFile) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: `Dev API route not found: ${parsed.pathname}` }));
          return;
        }

        try {
          const mod = await server.ssrLoadModule(handlerFile);
          const handler = mod.default;
          if (typeof handler !== 'function') {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'API handler default export is not a function.' }));
            return;
          }

          const query: Record<string, string | string[]> = {};
          for (const [k, v] of parsed.searchParams.entries()) {
            const existing = query[k];
            if (existing === undefined) query[k] = v;
            else if (Array.isArray(existing)) existing.push(v);
            else query[k] = [existing, v];
          }

          const body =
            req.method && !['GET', 'HEAD'].includes(req.method.toUpperCase())
              ? await readRequestBody(req)
              : undefined;

          const vercelReq = Object.assign(req, { query, body });
          const vercelRes = createVercelResponseAdapter(res);

          await handler(vercelReq, vercelRes);
          if (!res.writableEnded) {
            res.end();
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Internal Dev API error.';
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
          }
          if (!res.writableEnded) {
            res.end(JSON.stringify({ error: message }));
          }
        }
      });
    },
  };
}
