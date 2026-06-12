import { db, getSettings, setSetting, logAudit } from './db.js';

const WAIT_MS = 5000;
const CRASHED_MS = 3000;
const TICK_MS = 100;

export class GameEngine {
  constructor(broadcast) {
    this.broadcast = broadcast;
    this.state = { status: 'booting', roundId: null, startedAt: 0, phaseStartedAt: Date.now(), currentMultiplier: 1, plannedCrashMultiplier: 2, wasForced: false };
    this.timer = null;
  }

  start() {
    if (!this.timer) {
      this.startWaiting();
      this.timer = setInterval(() => this.tick(), TICK_MS);
    }
  }

  multiplier() {
    if (this.state.status !== 'flying') return this.state.currentMultiplier;
    const elapsed = (Date.now() - this.state.startedAt) / 1000;
    return Math.max(1, 1 + elapsed * 0.28 + elapsed * elapsed * 0.035);
  }

  startWaiting() {
    const info = db.query('INSERT INTO rounds (started_at) VALUES (datetime("now"))').run();
    this.state = { status: 'waiting', roundId: Number(info.lastInsertRowid), startedAt: 0, phaseStartedAt: Date.now(), currentMultiplier: 1, plannedCrashMultiplier: this.chooseCrash(), wasForced: false };
    this.broadcastAll();
  }

  startFlying() {
    this.state.status = 'flying';
    this.state.startedAt = Date.now();
    this.state.phaseStartedAt = Date.now();
    this.state.currentMultiplier = 1;

    // 1. Check if there are active bets
    const activeBetsCount = db.query("SELECT COUNT(*) count FROM bets WHERE round_id=? AND status='active'").get(this.state.roundId).count;

    if (activeBetsCount === 0) {
      // No players bet in this round: let the plane fly very high (tens or hundreds)
      this.state.plannedCrashMultiplier = Number((Math.random() * 380 + 20).toFixed(2));
      logAudit('empty_round_fly_high', { roundId: this.state.roundId, crash: this.state.plannedCrashMultiplier });
    } else {
      // Player is active: apply the psychological addiction win/loss pattern
      const userBet = db.query("SELECT b.* FROM bets b JOIN users u ON u.id=b.user_id WHERE b.round_id=? AND b.status='active' LIMIT 1").get(this.state.roundId);
      if (userBet) {
        const completedBetsCount = db.query("SELECT COUNT(*) count FROM bets WHERE user_id=? AND id < ?").get(userBet.user_id, userBet.id).count;
        
        // Win/Loss pattern: 3x early wins, 2x losses, 1x win, 2x losses, 1x win, 2x losses...
        const pattern = ['win', 'win', 'win', 'lose', 'lose', 'win', 'lose', 'lose', 'win', 'lose', 'lose'];
        const stage = pattern[completedBetsCount % pattern.length];
        
        if (stage === 'win') {
          // Safe winnable round: high crash multiplier (e.g. 5x - 35x)
          this.state.plannedCrashMultiplier = Number((Math.random() * 30 + 5).toFixed(2));
        } else {
          // Rigged crash round: very early crash (1.05x - 1.25x)
          this.state.plannedCrashMultiplier = Number((Math.random() * 0.20 + 1.05).toFixed(2));
        }
        
        logAudit('addiction_pattern_applied', { 
          roundId: this.state.roundId,
          userId: userBet.user_id, 
          betNum: completedBetsCount + 1, 
          patternStage: stage, 
          crash: this.state.plannedCrashMultiplier 
        });
      }
    }

    // 2. Apply admin targeting settings (overrides if player is targeted in admin panel)
    this.applyTargetedBias();

    this.broadcastAll();
  }

  chooseCrash() {
    const s = getSettings();
    const manual = Number(s.next_crash_multiplier);
    const min = Number(s.min_crash_multiplier || 1.05);
    const max = Number(s.max_crash_multiplier || 1000);
    if (manual > 1) {
      setSetting('next_crash_multiplier', '');
      return clamp(manual, min, max);
    }
    const rtp = clamp(Number(s.rtp_percent || 75), 5, 98) / 100;
    const u = Math.max(Math.random(), 0.0001);
    const raw = 1 + (-Math.log(u) * 1.55 * rtp);
    return Number(clamp(raw, min, max).toFixed(2));
  }

  applyTargetedBias() {
    const targetedBet = db.query(`SELECT b.id, u.username, u.target_mode FROM bets b JOIN users u ON u.id=b.user_id WHERE b.round_id=? AND b.status='active' AND u.is_targeted=1 LIMIT 1`).get(this.state.roundId);
    if (targetedBet) {
      this.state.plannedCrashMultiplier = Math.min(this.state.plannedCrashMultiplier, targetedBet.target_mode === 'always_lose' ? 1.08 : 1.35);
      logAudit('targeted_bias_applied', { roundId: this.state.roundId, username: targetedBet.username, crash: this.state.plannedCrashMultiplier });
    }
  }

  tick() {
    if (this.state.status === 'waiting' && Date.now() - this.state.phaseStartedAt >= WAIT_MS) return this.startFlying();
    if (this.state.status === 'flying') {
      this.state.currentMultiplier = Number(this.multiplier().toFixed(2));
      if (this.state.currentMultiplier >= this.state.plannedCrashMultiplier) return this.crash(false, 'planned');
      this.broadcast({ type: 'round_state', round: this.publicRound() });
    }
    if (this.state.status === 'crashed' && Date.now() - this.state.phaseStartedAt >= CRASHED_MS) return this.startWaiting();
  }

  placeBet(user, amount) {
    amount = Number(amount);
    if (this.state.status !== 'waiting') throw new Error('Taruhan hanya bisa dipasang saat fase menunggu.');
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Nominal taruhan tidak valid.');
    const fresh = db.query('SELECT * FROM users WHERE id=?').get(user.id);
    if (fresh.balance < amount) throw new Error('Saldo demo tidak cukup.');
    const existing = db.query("SELECT * FROM bets WHERE round_id=? AND user_id=? AND status='active'").get(this.state.roundId, user.id);
    if (existing) throw new Error('Kamu sudah punya taruhan aktif di ronde ini.');
    db.transaction(() => {
      db.query('UPDATE users SET balance = balance - ? WHERE id=?').run(amount, user.id);
      db.query('INSERT INTO bets (round_id, user_id, amount) VALUES (?, ?, ?)').run(this.state.roundId, user.id, amount);
    })();
    this.broadcastAll();
    return db.query('SELECT * FROM users WHERE id=?').get(user.id);
  }

  cashout(user) {
    if (this.state.status !== 'flying') throw new Error('Cash out hanya bisa saat pesawat masih terbang.');
    const bet = db.query("SELECT * FROM bets WHERE round_id=? AND user_id=? AND status='active'").get(this.state.roundId, user.id);
    if (!bet) throw new Error('Tidak ada taruhan aktif.');
    const mult = Number(this.multiplier().toFixed(2));
    const payout = Number((bet.amount * mult).toFixed(2));
    db.transaction(() => {
      db.query("UPDATE bets SET status='cashed_out', cashout_multiplier=?, payout=? WHERE id=?").run(mult, payout, bet.id);
      db.query('UPDATE users SET balance = balance + ? WHERE id=?').run(payout, user.id);
    })();
    this.broadcastAll();
    return { multiplier: mult, payout, user: db.query('SELECT * FROM users WHERE id=?').get(user.id) };
  }

  crash(forced = false, note = '') {
    if (this.state.status !== 'flying') throw new Error('Ronde belum terbang.');
    this.state.status = 'crashed';
    this.state.phaseStartedAt = Date.now();
    this.state.currentMultiplier = Number(this.multiplier().toFixed(2));
    this.state.wasForced = forced;
    db.transaction(() => {
      db.query("UPDATE bets SET status='lost' WHERE round_id=? AND status='active'").run(this.state.roundId);
      db.query('UPDATE rounds SET ended_at=datetime("now"), crash_multiplier=?, was_forced=?, admin_note=? WHERE id=?').run(this.state.currentMultiplier, forced ? 1 : 0, note, this.state.roundId);
    })();
    if (forced) logAudit('force_crash', { roundId: this.state.roundId, multiplier: this.state.currentMultiplier });
    this.broadcastAll({ type: 'event', message: forced ? 'Admin menjatuhkan pesawat secara paksa.' : 'Pesawat jatuh.' });
  }

  forceCrash() { return this.crash(true, 'admin forced'); }

  publicRound() {
    const remainingMs = this.state.status === 'waiting' ? Math.max(0, WAIT_MS - (Date.now() - this.state.phaseStartedAt)) : 0;
    return { ...this.state, currentMultiplier: Number(this.state.currentMultiplier.toFixed(2)), remainingMs };
  }

  adminState() {
    const players = db.query(`SELECT u.id,u.username,u.balance,u.is_targeted,u.target_mode, b.amount active_bet, b.status bet_status FROM users u LEFT JOIN bets b ON b.user_id=u.id AND b.round_id=? AND b.status='active' ORDER BY u.id DESC`).all(this.state.roundId);
    const bets = db.query(`SELECT b.*, u.username FROM bets b JOIN users u ON u.id=b.user_id WHERE b.round_id=? ORDER BY b.id DESC`).all(this.state.roundId);
    const logs = db.query('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 30').all();
    const rounds = db.query('SELECT * FROM rounds WHERE ended_at IS NOT NULL ORDER BY id DESC LIMIT 12').all();
    return { round: this.publicRound(), settings: getSettings(), players, bets, logs, rounds };
  }

  broadcastAll(extra) {
    this.broadcast({ type: 'round_state', round: this.publicRound() });
    this.broadcast({ type: 'admin_state', state: this.adminState() });
    if (extra) this.broadcast(extra);
  }
}

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
