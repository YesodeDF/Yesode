import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleOidcCallback } from './authBffHandlers.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleOidcCallback(req, res);
}
