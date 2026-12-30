import { getContent } from './_lib.js';
export default async function handler(req, res) {
  try {
    // Bật Vercel Edge CDN cache 30s + stale-while-revalidate 60s để giảm tải tối đa cho Supabase
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=60');
    const data = await getContent();
    const reveal = Date.parse(data.revealAt || '2027-01-05T20:00:00+07:00');
    if (!(Date.now() >= reveal)) delete data.guests; // giữ bí mật khách mời ở máy chủ
    res.json(data);
  } catch (e) { console.error(e); res.status(500).json({ error: 'SERVER' }); }
}
