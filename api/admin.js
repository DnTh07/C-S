import { randomUUID } from 'node:crypto';
import { db, rpc, isAdmin, getContent } from './_lib.js';

const MAX_IMAGE_BYTES = 1024 * 1024; // 1MB sau khi giải mã base64

async function getOrdersList() {
  const { data: orders, error } = await db
    .from('orders')
    .select('id, order_code, name, phone, email, facebook, type, qty, amount, status, paid_at, created_at')
    .in('status', ['paid', 'needs_review'])
    .order('paid_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw error;
  if (!orders || orders.length === 0) return [];

  const orderIds = orders.map(o => o.id);
  const { data: types } = await db.from('ticket_types').select('code, name');
  const typeMap = Object.fromEntries((types || []).map(t => [t.code, t.name]));

  const { data: tickets } = await db
    .from('tickets')
    .select('order_id, code, used_count, used_at')
    .in('order_id', orderIds);

  const ticketMap = {};
  for (const t of tickets || []) {
    if (!ticketMap[t.order_id]) ticketMap[t.order_id] = { codes: [], checked: 0 };
    ticketMap[t.order_id].codes.push(t.code);
    ticketMap[t.order_id].checked += Number(t.used_count ?? (t.used_at ? 1 : 0));
  }

  return orders.map(o => ({
    id: o.id,
    orderCode: o.order_code,
    name: o.name,
    phone: o.phone,
    email: o.email,
    facebook: o.facebook,
    typeCode: o.type,
    type: typeMap[o.type] || o.type,
    qty: o.qty,
    amount: o.amount,
    status: o.status,
    paidAt: o.paid_at,
    checked: ticketMap[o.id]?.checked || 0,
    ticketCodes: ticketMap[o.id]?.codes || []
  }));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { password, action, content, settings, image } = req.body || {};
  if (!(await isAdmin(password))) return res.status(401).json({ error: 'PASSWORD' });
  try {
    res.setHeader('Cache-Control', 'no-store');
    if (action === 'save') {
      const { error } = await db.from('content').update({ data: content }).eq('id', 1);
      if (error) throw error;
    } else if (action === 'settings') {
      await rpc('admin_settings', { p: settings });
    } else if (action === 'upload') {
      const m = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(image || '');
      if (!m) return res.status(400).json({ error: 'INVALID' });
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > MAX_IMAGE_BYTES) return res.status(413).json({ error: 'TOO_LARGE' });
      const ext = m[1] === 'webp' ? 'webp' : 'jpg';
      const mime = m[1] === 'webp' ? 'image/webp' : 'image/jpeg';
      const name = `${randomUUID()}.${ext}`;
      const { error } = await db.storage.from('media').upload(name, buf, {
        contentType: mime,
        cacheControl: '31536000'
      });
      if (error) throw error;
      return res.json({ url: db.storage.from('media').getPublicUrl(name).data.publicUrl });
    }
    const [contentData, stats, orders] = await Promise.all([
      getContent(),
      rpc('admin_stats'),
      getOrdersList()
    ]);
    res.json({ content: contentData, stats, orders });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'SERVER' });
  }
}
