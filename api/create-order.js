import { db, payos, rpc } from './_lib.js';

const TYPE_NAMES = { pre: 'Vé Preorder', official: 'Vé Chính thức' };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getOrigin(req) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return `${proto}://${host}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { requestId, type, qty, name, phone, email, facebook } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanPhone = String(phone || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanFb = String(facebook || '').trim();
  const numQty = Number(qty);

  if (
    !UUID_RE.test(String(requestId || '')) ||
    !TYPE_NAMES[type] ||
    !Number.isInteger(numQty) || numQty < 1 || numQty > 5 ||
    cleanName.length < 2 || cleanName.length > 100 ||
    !/^0\d{9}$/.test(cleanPhone) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
    !cleanFb
  ) {
    return res.status(400).json({ error: 'INVALID' });
  }

  let order;
  try {
    order = await rpc('create_order', {
      p: { requestId, type, qty: numQty, name: cleanName, phone: cleanPhone, email: cleanEmail, facebook: cleanFb }
    });
  } catch (e) {
    const msg = String(e.message || '');
    if (msg.includes('SOLD_OUT')) return res.status(409).json({ error: 'SOLD_OUT' });
    if (msg.includes('CLOSED')) return res.status(409).json({ error: 'CLOSED' });
    if (msg.includes('INVALID')) return res.status(400).json({ error: 'INVALID' });
    console.error(e);
    return res.status(500).json({ error: 'SERVER' });
  }

  if (order.checkout_url) {
    return res.json({ id: order.id, checkoutUrl: order.checkout_url });
  }

  try {
    const origin = getOrigin(req);
    const idParam = encodeURIComponent(order.id);
    const unitPrice = Math.round(Number(order.amount) / Number(order.qty));
    const link = await payos.paymentRequests.create({
      orderCode: Number(order.order_code),
      amount: Number(order.amount),
      description: `DT${order.order_code}`.slice(0, 25),
      items: [{ name: TYPE_NAMES[order.type] || order.type, quantity: Number(order.qty), price: unitPrice }],
      returnUrl: `${origin}/?order=${idParam}`,
      cancelUrl: `${origin}/?order=${idParam}&cancel=true`
    });
    const checkoutUrl = link.checkoutUrl;
    await db.from('orders').update({ checkout_url: checkoutUrl }).eq('id', order.id);
    return res.json({ id: order.id, checkoutUrl });
  } catch (e) {
    console.error(e);
    await db.from('orders').update({ status: 'expired' }).eq('id', order.id).eq('status', 'pending');
    return res.status(502).json({ error: 'PAYOS' });
  }
}
