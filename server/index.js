import { initDb, db, getSettings, setSetting, logAudit } from './db.js';
import { register, login, userFromRequest, publicUser } from './auth.js';
import { GameEngine } from './game.js';
import { handleAdmin } from './admin.js';

initDb();
const sockets = new Set();
const broadcast = (msg) => {
  const text = JSON.stringify(msg);
  for (const ws of sockets) if (ws.readyState === 1) ws.send(text);
};
const game = new GameEngine(broadcast);
game.start();

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET,POST,PUT,OPTIONS' } });
const error = (e, status = 400) => json({ error: e?.message || String(e) }, status);

Bun.serve({
  port: process.env.PORT || 3000,
  async fetch(req, server) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') return server.upgrade(req) ? undefined : new Response('Upgrade failed', { status: 400 });
    if (req.method === 'OPTIONS') return json({ ok: true });
    try {
      if (url.pathname === '/api/auth/register' && req.method === 'POST') {
        const body = await req.json();
        return json(await register(body.username, body.password));
      }
      if (url.pathname === '/api/auth/login' && req.method === 'POST') {
        const body = await req.json();
        return json(await login(body.username, body.password));
      }
      const admin = await handleAdmin(req, url, game, json);
      if (admin) return admin;
      if (url.pathname.startsWith('/api/')) {
        const user = userFromRequest(req);
        if (!user) return error(new Error('Perlu login player.'), 401);
        if (url.pathname === '/api/me' && req.method === 'GET') return json({ user: publicUser(db.query('SELECT * FROM users WHERE id=?').get(user.id)) });
        if (url.pathname === '/api/bet' && req.method === 'POST') {
          const body = await req.json();
          return json({ user: publicUser(game.placeBet(user, body.amount)) });
        }
        if (url.pathname === '/api/cashout' && req.method === 'POST') {
          const result = game.cashout(user);
          return json({ multiplier: result.multiplier, payout: result.payout, user: publicUser(result.user) });
        }
        if (url.pathname === '/api/history' && req.method === 'GET') {
          const bets = db.query(`SELECT b.*, r.crash_multiplier, r.was_forced FROM bets b JOIN rounds r ON r.id=b.round_id WHERE b.user_id=? ORDER BY b.id DESC LIMIT 20`).all(user.id);
          const rounds = db.query('SELECT * FROM rounds WHERE ended_at IS NOT NULL ORDER BY id DESC LIMIT 12').all();
          return json({ bets, rounds });
        }
        if (url.pathname === '/api/slot/spin' && req.method === 'POST') {
          const body = await req.json();
          const betSize = Number(body.betSize);
          if (!betSize || betSize <= 0) return error('Taruhan tidak valid.');
          
          const fresh = db.query('SELECT * FROM users WHERE id=?').get(user.id);
          if (fresh.balance < betSize) return error('Saldo tidak cukup.');
          
          const s = getSettings();
          const nextOutcome = s.slot_next_outcome; // 'win' or 'lose' or ''
          
          let outcome = 'lose';
          
          // Apply rigging or sequence
          if (fresh.is_targeted === 1) {
            outcome = 'lose'; // Rig targeted user to always lose
          } else if (nextOutcome === 'win' || nextOutcome === 'lose') {
            outcome = nextOutcome;
            setSetting('slot_next_outcome', ''); // Clear override
          } else {
            // Sequence: win, lose, win, lose, lose, lose, lose, win, lose, lose, lose, lose...
            const spinCountRow = db.query("SELECT COUNT(*) count FROM audit_logs WHERE action='slot_spin' AND payload_json LIKE ?").get(`%"userId":${user.id}%`);
            const spinCount = spinCountRow ? spinCountRow.count : 0;
            const pattern = ['win', 'lose', 'win', 'lose', 'lose', 'lose', 'lose', 'win', 'lose', 'lose', 'lose', 'lose'];
            outcome = pattern[spinCount % pattern.length];
          }
          
          let multiplier = 0;
          let payout = 0;
          
          if (outcome === 'win') {
            const rand = Math.random();
            if (rand < 0.1) {
              multiplier = Number((Math.random() * 25 + 15).toFixed(1)); // Sensasional
            } else if (rand < 0.35) {
              multiplier = Number((Math.random() * 7 + 5).toFixed(1)); // Mega Win
            } else {
              multiplier = Number((Math.random() * 2.8 + 1.2).toFixed(1)); // Normal Win
            }
            payout = Math.floor(betSize * multiplier);
          }
          
          const delta = payout - betSize;
          db.query('UPDATE users SET balance = MAX(0, balance + ?) WHERE id=?').run(delta, user.id);
          
          logAudit('slot_spin', { userId: user.id, username: fresh.username, betSize, outcome, multiplier, payout, balanceAfter: fresh.balance + delta });
          
          game.broadcastAll();
          
          const updatedUser = db.query('SELECT * FROM users WHERE id=?').get(user.id);
          return json({
            outcome,
            multiplier,
            payout,
            user: publicUser(updatedUser)
          });
        }
      }
      if (url.pathname === '/api/health') return json({ ok: true });
      return new Response('Judol Demo API aktif. Buka Vite client di https://judjud.flowless.my.id/player atau /admin', { headers: { 'content-type': 'text/plain' } });
    } catch (e) { return error(e); }
  },
  websocket: {
    open(ws) { sockets.add(ws); ws.send(JSON.stringify({ type: 'round_state', round: game.publicRound() })); ws.send(JSON.stringify({ type: 'admin_state', state: game.adminState() })); },
    close(ws) { sockets.delete(ws); },
    message() {}
  }
});

console.log('Server demo judol edukatif berjalan di http://localhost:3000 (Tunnel: https://judbe.flowless.my.id)');
