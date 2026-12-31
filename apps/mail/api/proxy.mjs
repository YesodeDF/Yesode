import { allowsRequest } from '../server/routes.mjs';

const ROUTE_PARAM = '__yesode_route';
const FORBIDDEN_ROUTING_PARAMS = new Set(['kind', 'segments', 'path']);
const FORWARDED_HEADERS = ['cookie', 'origin', 'x-csrf-token', 'content-type'];
const MAX_BODY_BYTES = 1024 * 1024;

function resolveExplicitRoute(req) {
  const query = req.query && typeof req.query === 'object' ? req.query : {};

  // Reject legacy/ambiguous routing parameter names injected by callers.
  for (const key of Object.keys(query)) {
    if (FORBIDDEN_ROUTING_PARAMS.has(key)) return { error: 400 };
  }

  // Extract raw query parameters from req.url when available to detect duplicates.
  let urlRoute = null;
  const forwardParams = [];
  if (typeof req.url === 'string' && req.url.includes('?')) {
    const rawSearch = req.url.slice(req.url.indexOf('?') + 1).split('#')[0];
    const parsed = new URLSearchParams(rawSearch);
    const routeValues = parsed.getAll(ROUTE_PARAM);
    if (routeValues.length > 1) return { error: 400 };
    if (routeValues.length === 1) urlRoute = routeValues[0];
    for (const key of parsed.keys()) {
      if (FORBIDDEN_ROUTING_PARAMS.has(key)) return { error: 400 };
    }
    for (const [key, value] of parsed.entries()) {
      if (key !== ROUTE_PARAM) forwardParams.push([key, value]);
    }
  } else {
    for (const [key, values] of Object.entries(query)) {
      if (key === ROUTE_PARAM) continue;
      for (const value of [values].flat()) {
        if (value !== undefined) forwardParams.push([key, String(value)]);
      }
    }
  }

  const queryRouteRaw = query[ROUTE_PARAM];
  if (Array.isArray(queryRouteRaw)) return { error: 400 };
  const queryRoute = typeof queryRouteRaw === 'string' ? queryRouteRaw : null;

  // Reject mismatch if both req.url and req.query provide the internal route key.
  if (urlRoute !== null && queryRoute !== null && urlRoute !== queryRoute) {
    return { error: 400 };
  }

  const route = queryRoute ?? urlRoute;
  if (typeof route !== 'string' || !route.startsWith('/api/')) return { error: 400 };

  // Reject traversal, backslashes, encoded slashes, query strings, or fragments inside the route.
  if (
    route.includes('..') ||
    route.includes('\\') ||
    route.includes('?') ||
    route.includes('#') ||
    /%2f|%5c/i.test(route)
  ) {
    return { error: 400 };
  }

  return { route, forwardParams };
}

export default async function proxy(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');

  if (req.headers?.host !== 'mail.yesode.com') {
    res.status(404).end();
    return;
  }

  const resolved = resolveExplicitRoute(req);
  if (resolved.error) {
    res.status(resolved.error).json({ error: 'invalid_routing_parameters' });
    return;
  }

  const { route, forwardParams } = resolved;
  if (!allowsRequest(route, req.method)) {
    res.status(404).end();
    return;
  }

  try {
    const origin = new URL(process.env.MAIL_BFF_ORIGIN);
    const bridge = process.env.MAIL_BRIDGE_SECRET;
    if (
      origin.protocol !== 'https:' ||
      origin.pathname !== '/' ||
      origin.username ||
      origin.password ||
      origin.search ||
      origin.hash ||
      origin.hostname === req.headers.host ||
      !bridge ||
      bridge.length < 32
    ) {
      throw new Error('invalid origin');
    }

    const endpoint = new URL(route, origin);
    for (const [key, value] of forwardParams) {
      endpoint.searchParams.append(key, value);
    }

    const headers = { 'X-Yesode-Mail-Bridge': bridge };
    for (const name of FORWARDED_HEADERS) {
      if (typeof req.headers[name] === 'string') headers[name] = req.headers[name];
    }

    const mutation = req.method !== 'GET' && req.method !== 'HEAD';
    const body =
      !mutation || req.body === undefined
        ? undefined
        : Buffer.isBuffer(req.body) || typeof req.body === 'string'
          ? req.body
          : JSON.stringify(req.body);
    if (body && Buffer.byteLength(body) > MAX_BODY_BYTES) {
      res.status(413).end();
      return;
    }

    const upstream = await fetch(endpoint, {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(24000),
    });

    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter) res.setHeader("Retry-After", retryAfter);
    const cookies = upstream.headers.getSetCookie();
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    for (const name of ['content-type', 'location', 'retry-after']) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }
    res.status(upstream.status).end(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    res.status(502).json({ error: 'mail_upstream_unavailable' });
  }
}
