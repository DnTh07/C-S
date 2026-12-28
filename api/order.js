import { rpc } from './_lib.js';
export default async function handler(req, res) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const q = String(req.query.code || '').trim().toUpperCase();
    // Tra bằng số điện thoại: chỉ trả trạng thái, không trả mã vé hay QR
    if (/^0\d{9}$/.test(q)) return res.json({ summary: await rpc('lookup_phone', { p_phone: q }) });
    const data = await rpc('get_order', { p_code: q });
    data ? res.json(data) : res.status(404).json({ error: 'NOT_FOUND' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'SERVER' }); }
}
