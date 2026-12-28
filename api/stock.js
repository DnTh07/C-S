import { rpc } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await rpc('get_stock'));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'SERVER' });
  }
}
