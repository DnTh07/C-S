import { getContent } from './_lib.js';
export default async function handler(req, res) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const data = await getContent();
    const reveal = Date.parse(data.revealAt || '2027-01-05T20:00:00+07:00');
    if (!(Date.now() >= reveal)) delete data.guests; // giữ bí mật khách mời ở máy chủ
    res.json(data);
  } catch (e) { console.error(e); res.status(500).json({ error: 'SERVER' }); }
}
