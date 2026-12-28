import { rpc, isAdmin } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { password, code = '', confirm = false } = req.body || {};
  if (!(await isAdmin(password))) return res.status(401).json({ error: 'PASSWORD' });
  try { res.json(await rpc('check_in', { p_code: String(code).trim().toUpperCase(), p_confirm: confirm === true })); }
  catch (e) { console.error(e); res.status(500).json({ error: 'SERVER' }); }
}
