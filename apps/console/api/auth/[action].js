import login from '../../generated/auth/login.js';
import callback from '../../generated/auth/callback.js';
import session from '../../generated/auth/session.js';
import refresh from '../../generated/auth/refresh.js';
import logout from '../../generated/auth/logout.js';

// Dispatch by path only. A query parameter must never change the selected operation.
const routes = new Map([
  ['/api/auth/login', ['GET', login]],
  ['/api/auth/callback', ['GET', callback]],
  ['/api/auth/session', ['GET', session]],
  ['/api/auth/me', ['GET', session]],
  ['/api/auth/refresh', ['POST', refresh]],
  ['/api/auth/logout', ['POST', logout]],
]);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const route = routes.get((req.url ?? '').split('?')[0]);
  if (!route) return res.status(404).json({ error: 'unknown_auth_route' });
  const [method, handle] = route;
  if (req.method !== method) {
    res.setHeader('Allow', method);
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  return handle(req, res);
}
