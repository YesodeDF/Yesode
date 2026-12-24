import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleOidcLogin } from './authBffHandlers.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleOidcLogin(req, res);
}
