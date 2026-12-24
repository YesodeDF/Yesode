import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleOidcSession } from './authBffHandlers.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleOidcSession(req, res);
}
