import { randomUUID } from 'node:crypto';
import { db, rpc, isAdmin, getContent } from './_lib.js';
import { getOrdersList, syncGoogleSheet } from './_sheet.js';

const MAX_IMAGE_BYTES = 1024 * 1024; // 1MB sau khi giải mã base64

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

    if (action === 'sync_sheet') {
      try {
        await syncGoogleSheet({ stats, orders, strict: true });
        return res.json({ ok: true, synced: true, content: contentData, stats, orders });
      } catch (err) {
        const msg = String(err.message || '');
        if (msg === 'SHEET_NOT_CONFIGURED') return res.status(400).json({ error: 'SHEET_NOT_CONFIGURED' });
        return res.status(502).json({ error: 'SHEET_FAILED' });
      }
    }

    if (action === 'settings') {
      await syncGoogleSheet({ stats, orders });
    }

    res.json({ content: contentData, stats, orders });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'SERVER' });
  }
}
