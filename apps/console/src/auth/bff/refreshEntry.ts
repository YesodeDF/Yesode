import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleOidcRefresh } from './authBffHandlers.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleOidcRefresh(req, res);
}
