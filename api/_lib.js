import { PayOS } from '@payos/node';
import { createClient } from '@supabase/supabase-js';
const env = process.env;
export const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
export const payos = new PayOS({ clientId: env.PAYOS_CLIENT_ID, apiKey: env.PAYOS_API_KEY, checksumKey: env.PAYOS_CHECKSUM_KEY });
export async function rpc(name, args) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}
import { createHash, timingSafeEqual } from 'node:crypto';
const hash = s => createHash('sha256').update(String(s)).digest();
export async function isAdmin(password) {
  const ok = !!process.env.ADMIN_PASSWORD && timingSafeEqual(hash(password), hash(process.env.ADMIN_PASSWORD));
  if (!ok) await new Promise(r => setTimeout(r, 1000)); // làm chậm việc dò mật khẩu
  return ok;
}
export async function getContent() {
  const { data, error } = await db.from('content').select('data').eq('id', 1).single();
  if (error) throw new Error(error.message);
  return data.data;
}
