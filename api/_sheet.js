import { db, rpc } from './_lib.js';

export async function getOrdersList() {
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

/**
 * Đẩy toàn bộ thống kê & danh sách đơn hàng sang Google Sheet (qua Apps Script Web App).
 * Nếu chưa cấu hình GOOGLE_SHEET_WEBHOOK_URL thì tự bỏ qua an toàn, không làm lỗi webhook/soát vé.
 */
export async function syncGoogleSheet({ stats, orders, strict = false } = {}) {
  const url = process.env.GOOGLE_SHEET_WEBHOOK_URL;
  if (!url) {
    if (strict) throw new Error('SHEET_NOT_CONFIGURED');
    return { skipped: true };
  }
  const secret = process.env.GOOGLE_SHEET_SECRET || '';
  const payloadStats = stats || (await rpc('admin_stats'));
  const payloadOrders = orders || (await getOrdersList());

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret,
        updatedAt: new Date().toISOString(),
        stats: payloadStats,
        orders: payloadOrders
      }),
      signal: controller.signal
    });
    if (!r.ok && strict) throw new Error('SHEET_FAILED');
    const data = await r.json().catch(() => ({ ok: r.ok }));
    if (strict && data.ok === false) throw new Error(data.error || 'SHEET_FAILED');
    return data;
  } catch (e) {
    console.error('Google Sheet sync error:', e);
    if (strict) throw e;
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}
