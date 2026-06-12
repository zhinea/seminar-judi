import { db, getSettings, setSetting, logAudit } from './db.js';

export async function handleAdmin(req, url, game, json) {
  if (req.method === 'GET' && url.pathname === '/api/admin/state') return json({ state: game.adminState() });
  if (req.method === 'PUT' && url.pathname === '/api/admin/settings') {
    const body = await req.json();
    const map = { 
      rtpPercent: 'rtp_percent', 
      minCrashMultiplier: 'min_crash_multiplier', 
      maxCrashMultiplier: 'max_crash_multiplier',
      slotRtpPercent: 'slot_rtp_percent',
      slotNextOutcome: 'slot_next_outcome'
    };
    for (const [input, key] of Object.entries(map)) if (body[input] !== undefined) setSetting(key, body[input]);
    logAudit('settings_updated', body);
    game.broadcastAll();
    return json({ settings: getSettings() });
  }
  if (req.method === 'POST' && url.pathname === '/api/admin/force-crash') {
    game.forceCrash();
    return json({ ok: true });
  }
  if (req.method === 'POST' && url.pathname === '/api/admin/next-crash') {
    const body = await req.json();
    const multiplier = Number(body.multiplier);
    if (!Number.isFinite(multiplier) || multiplier <= 1) throw new Error('Multiplier harus lebih dari 1.00x');
    setSetting('next_crash_multiplier', multiplier);
    logAudit('next_crash_set', { multiplier });
    game.broadcastAll();
    return json({ ok: true, settings: getSettings() });
  }
  const balanceMatch = url.pathname.match(/^\/api\/admin\/users\/(\d+)\/balance$/);
  if (req.method === 'POST' && balanceMatch) {
    const body = await req.json();
    const id = Number(balanceMatch[1]);
    if (body.delta !== undefined) db.query('UPDATE users SET balance = MAX(0, balance + ?) WHERE id=?').run(Number(body.delta), id);
    else db.query('UPDATE users SET balance = MAX(0, ?) WHERE id=?').run(Number(body.balance), id);
    logAudit('balance_adjusted', { userId: id, ...body });
    game.broadcastAll();
    return json({ ok: true });
  }
  const targetMatch = url.pathname.match(/^\/api\/admin\/users\/(\d+)\/target$/);
  if (req.method === 'POST' && targetMatch) {
    const body = await req.json();
    const id = Number(targetMatch[1]);
    const mode = body.targetMode || (body.isTargeted ? 'early_crash' : 'none');
    db.query('UPDATE users SET is_targeted=?, target_mode=? WHERE id=?').run(body.isTargeted ? 1 : 0, mode, id);
    logAudit('target_updated', { userId: id, isTargeted: !!body.isTargeted, targetMode: mode });
    game.broadcastAll();
    return json({ ok: true });
  }
  return null;
}
