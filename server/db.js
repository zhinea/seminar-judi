import { Database } from 'bun:sqlite';

export const db = new Database('judol-demo.sqlite', { create: true });
db.exec('PRAGMA journal_mode = WAL;');

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      balance REAL NOT NULL DEFAULT 1000,
      is_targeted INTEGER NOT NULL DEFAULT 0,
      target_mode TEXT NOT NULL DEFAULT 'none',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS rounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT,
      ended_at TEXT,
      crash_multiplier REAL,
      was_forced INTEGER NOT NULL DEFAULT 0,
      admin_note TEXT
    );
    CREATE TABLE IF NOT EXISTS bets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      round_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      cashout_multiplier REAL,
      payout REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(round_id) REFERENCES rounds(id),
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS admin_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  seedSetting('rtp_percent', '75');
  seedSetting('min_crash_multiplier', '1.05');
  seedSetting('max_crash_multiplier', '1000');
  seedSetting('next_crash_multiplier', '');
  seedSetting('slot_rtp_percent', '30');
  seedSetting('slot_next_outcome', '');
  db.query("UPDATE admin_settings SET value='1000' WHERE key='max_crash_multiplier' AND value='10'").run();
}

function seedSetting(key, value) {
  db.query('INSERT OR IGNORE INTO admin_settings (key, value) VALUES (?, ?)').run(key, value);
}

export function getSettings() {
  const rows = db.query('SELECT key, value FROM admin_settings').all();
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export function setSetting(key, value) {
  db.query('INSERT INTO admin_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value));
}

export function logAudit(action, payload = {}) {
  db.query('INSERT INTO audit_logs (action, payload_json) VALUES (?, ?)').run(action, JSON.stringify(payload));
}
