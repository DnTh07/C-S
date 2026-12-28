import { db, payos } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  let data;
  try {
    data = await payos.webhooks.verify(req.body);
  } catch (e) {
    console.error('Webhook verify failed:', e);
    return res.status(400).json({ error: 'INVALID_SIGNATURE' });
  }

  try {
    const orderCode = Number(data?.orderCode);
    if (!orderCode) return res.json({ ok: true });

    const { data: order, error: findErr } = await db
      .from('orders')
      .select('*')
      .eq('order_code', orderCode)
      .maybeSingle();
    if (findErr) throw findErr;
    // Bỏ qua webhook kiểm tra mẫu từ payOS nếu không khớp đơn hàng nào
    if (!order) return res.json({ ok: true });

    if (Number(data.amount) !== Number(order.amount)) {
      if (order.status !== 'paid') {
        await db.from('orders').update({ status: 'needs_review' }).eq('id', order.id);
      }
      return res.json({ ok: true });
    }

    if (order.status !== 'paid') {
      const { error: updErr } = await db
        .from('orders')
        .update({ status: 'paid', paid_at: new Date().toISOString() })
        .eq('id', order.id);
      if (updErr) throw updErr;
    }

    const { count, error: cntErr } = await db
      .from('tickets')
      .select('code', { count: 'exact', head: true })
      .eq('order_id', order.id);
    if (cntErr) throw cntErr;

    const missing = Number(order.qty) - (count || 0);
    if (missing > 0) {
      const rows = Array.from({ length: missing }, () => ({
        order_id: order.id,
        type: order.type,
        name: order.name
      }));
      const { error: insErr } = await db.from('tickets').insert(rows);
      if (insErr) throw insErr;
    }

    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'SERVER' });
  }
}
