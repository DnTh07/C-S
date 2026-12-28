import { randomUUID } from 'node:crypto';
import { db, rpc, isAdmin, getContent } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { password, action, content, settings, image } = req.body || {};
  if (!(await isAdmin(password))) return res.status(401).json({ error: 'PASSWORD' });
  try {
    if (action === 'save') {
      const { error } = await db.from('content').update({ data: content }).eq('id', 1);
      if (error) throw error;
    } else if (action === 'settings') await rpc('admin_settings', { p: settings });
    else if (action === 'upload') {
      const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(image || '');
      if (!m) return res.status(400).json({ error: 'INVALID' });
      const name = `${randomUUID()}.jpg`;
      const { error } = await db.storage.from('media').upload(name, Buffer.from(m[1], 'base64'), { contentType: 'image/jpeg' });
      if (error) throw error;
      return res.json({ url: db.storage.from('media').getPublicUrl(name).data.publicUrl });
    }
    res.json({ content: await getContent(), stats: await rpc('admin_stats') });
  } catch (e) { console.error(e); res.status(500).json({ error: 'SERVER' }); }
}
