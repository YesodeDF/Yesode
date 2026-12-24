import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleOidcLogout } from './authBffHandlers.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleOidcLogout(req, res);
}
