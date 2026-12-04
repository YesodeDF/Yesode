import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createSurfaceHealthPayload } from '@yesode/shared/app-surface';

export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json(createSurfaceHealthPayload('portal', process.env.VERCEL_GIT_COMMIT_SHA));
}
