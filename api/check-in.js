import { rpc, isAdmin } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { password, code = '', confirm = false, count = 1 } = req.body || {};
  if (!(await isAdmin(password))) return res.status(401).json({ error: 'PASSWORD' });
  const pCount = Math.max(1, Math.min(5, Math.floor(Number(count) || 1)));
  try { res.json(await rpc('check_in', { p_code: String(code).trim().toUpperCase(), p_confirm: confirm === true, p_count: pCount })); }
  catch (e) { console.error(e); res.status(500).json({ error: 'SERVER' }); }
}
