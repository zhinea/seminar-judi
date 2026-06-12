import { db } from './db.js';

const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const token = () => crypto.randomUUID() + '-' + crypto.randomUUID();

async function sha256(text) {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

export async function hashPassword(password, salt = crypto.randomUUID()) {
  return `${salt}:${await sha256(`${salt}:${password}`)}`;
}

export async function verifyPassword(password, stored) {
  const [salt, digest] = stored.split(':');
  return (await hashPassword(password, salt)) === `${salt}:${digest}`;
}

export function publicUser(user) {
  if (!user) return null;
  return { id: user.id, username: user.username, balance: Number(user.balance), isTargeted: !!user.is_targeted, targetMode: user.target_mode };
}

export async function register(username, password) {
  const clean = String(username || '').trim().toLowerCase();
  if (clean.length < 3 || String(password || '').length < 4) throw new Error('Username minimal 3 karakter dan password minimal 4 karakter.');
  const hash = await hashPassword(password);
  try {
    db.query('INSERT INTO users (username, password_hash, balance) VALUES (?, ?, 1000)').run(clean, hash);
  } catch {
    throw new Error('Username sudah dipakai.');
  }
  return login(clean, password);
}

export async function login(username, password) {
  const clean = String(username || '').trim().toLowerCase();
  const user = db.query('SELECT * FROM users WHERE username = ?').get(clean);
  if (!user || !(await verifyPassword(password, user.password_hash))) throw new Error('Login gagal.');
  const t = token();
  db.query('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(t, user.id);
  return { token: t, user: publicUser(user) };
}

export function userFromRequest(req) {
  const auth = req.headers.get('authorization') || '';
  const t = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!t) return null;
  return db.query('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').get(t) || null;
}
