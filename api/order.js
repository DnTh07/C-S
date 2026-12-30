import { db, rpc } from './_lib.js';

export default async function handler(req, res) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const isPost = req.method === 'POST';
    const rawCode = isPost ? req.body?.code : req.query.code;
    const rawVerify = isPost ? req.body?.verify : req.query.verify;

    const code = String(rawCode || '').trim().toUpperCase();
    const verify = String(rawVerify || '').trim().toLowerCase();

    if (!code) return res.status(400).json({ error: 'INVALID' });
    // Đã bỏ tra cứu chỉ bằng số điện thoại để bảo mật thông tin khách hàng
    if (/^0\d{9}$/.test(code)) return res.status(400).json({ error: 'USE_CODE' });

    // Tìm đơn hàng bằng mã đơn hoặc mã vé
    let orderId = null;
    const { data: byOrder, error: err1 } = await db
      .from('orders')
      .select('id, phone, email')
      .eq('id', code)
      .maybeSingle();
    if (err1) throw err1;

    let match = byOrder;
    if (!match) {
      const { data: ticket, error: err2 } = await db
        .from('tickets')
        .select('order_id')
        .eq('code', code)
        .maybeSingle();
      if (err2) throw err2;
      if (ticket?.order_id) {
        const { data: byTicket, error: err3 } = await db
          .from('orders')
          .select('id, phone, email')
          .eq('id', ticket.order_id)
          .maybeSingle();
        if (err3) throw err3;
        match = byTicket;
      }
    }

    if (!match) return res.status(404).json({ error: 'NOT_FOUND' });
    orderId = match.id;

    // Bắt buộc xác thực khớp SĐT hoặc Email người đặt vé trước khi trả mã vé / QR
    const verifyDigits = verify.replace(/\s+/g, '');
    const phoneOk = match.phone && verifyDigits === String(match.phone).trim().toLowerCase();
    const emailOk = match.email && verify === String(match.email).trim().toLowerCase();

    if (!verify || (!phoneOk && !emailOk)) {
      return res.status(403).json({ error: 'VERIFY_REQUIRED' });
    }

    const data = await rpc('get_order', { p_code: orderId });
    data ? res.json(data) : res.status(404).json({ error: 'NOT_FOUND' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'SERVER' });
  }
}
