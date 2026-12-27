import type { VercelRequest, VercelResponse } from '@vercel/node';

// Vercel serverless function — map an Express/API route to this file.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  res.status(200).json({
    ok: true,
    message: 'API is alive',
    timestamp: new Date().toISOString(),
  });
}
