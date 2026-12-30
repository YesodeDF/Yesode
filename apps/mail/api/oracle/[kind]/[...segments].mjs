import { allowsRequest } from '../../../server/routes.mjs';

export default async function proxy(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  const { kind, segments, ...params } = req.query;
  const path = '/api/' + kind + '/' + (Array.isArray(segments) ? segments.join('/') : segments);
  if (req.headers.host !== 'mail.yesode.com' || !allowsRequest(path, req.method)) {
    res.status(404).end();
    return;
  }
  try {
    const origin = new URL(process.env.MAIL_BFF_ORIGIN);
    const bridge = process.env.MAIL_BRIDGE_SECRET;
    if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.username || origin.password ||
        origin.search || origin.hash || origin.hostname === req.headers.host || !bridge || bridge.length < 32) {
      throw new Error('invalid origin');
    }
    const endpoint = new URL(path, origin);
    for (const [key, values] of Object.entries(params)) {
      for (const value of [values].flat()) endpoint.searchParams.append(key, value);
    }
    const headers = { 'X-Yesode-Mail-Bridge': bridge };
    for (const name of ['cookie', 'origin', 'x-csrf-token', 'content-type']) {
      if (typeof req.headers[name] === 'string') headers[name] = req.headers[name];
    }
    const mutation = req.method !== 'GET';
    const body = !mutation || req.body === undefined ? undefined :
      Buffer.isBuffer(req.body) || typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (body && Buffer.byteLength(body) > 1024 * 1024) {
      res.status(413).end();
      return;
    }
    const upstream = await fetch(endpoint, {
      method: req.method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(24000),
    });
    const cookies = upstream.headers.getSetCookie();
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    for (const name of ['content-type', 'location']) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }
    res.status(upstream.status).end(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    res.status(502).json({ error: 'mail_upstream_unavailable' });
  }
}
