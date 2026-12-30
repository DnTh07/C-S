import { rpc } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  try {
    // Bật Vercel Edge CDN cache 5s + stale-while-revalidate 15s để chịu hàng nghìn người mở cùng lúc giờ G
    res.setHeader('Cache-Control', 'public, max-age=3, s-maxage=5, stale-while-revalidate=15');
    res.json(await rpc('get_stock'));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'SERVER' });
  }
}
