import React, { useEffect, useMemo, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const WS = API.replace('http', 'ws') + '/ws';

async function request(path, options = {}) {
  const token = localStorage.getItem('token');
  const res = await fetch(API + path, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan');
  return data;
}

function useSocket() {
  const [round, setRound] = useState(null);
  const [admin, setAdmin] = useState(null);
  const [events, setEvents] = useState([]);
  useEffect(() => {
    const ws = new WebSocket(WS);
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'round_state') setRound(msg.round);
      if (msg.type === 'admin_state') setAdmin(msg.state);
      if (msg.type === 'event') setEvents((e) => [msg.message, ...e].slice(0, 5));
    };
    return () => ws.close();
  }, []);
  return { round, admin, events };
}

function App() {
  const path = location.pathname;
  if (path === '/admin') return <AdminPage />;
  return <PlayerPage />;
}

function AuthForm({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      const data = await request(`/api/auth/${mode}`, {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });
      localStorage.setItem('token', data.token);
      onAuth(data.user);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-header">
        <div className="auth-logo">⚡ GOLDEN AVIATOR VIP ⚡</div>
        <div className="auth-subtitle">Simulasi Edukasi Anti-Judi Online</div>
      </div>

      <div className="education-alert" style={{ marginBottom: '20px', background: 'rgba(245, 158, 11, 0.05)', borderColor: 'rgba(245, 158, 11, 0.2)', color: '#fed7aa' }}>
        ⚠️ <b>INFORMASI SIMULASI</b>
        <p style={{ marginTop: '4px', fontSize: '11px' }}>Permainan ini menggunakan saldo rupiah demo tanpa nilai riil untuk membongkar manipulasi sistem bandar.</p>
      </div>

      <form onSubmit={submit} className="auth-form-fields">
        <input
          placeholder="Username (min. 3 karakter)"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Password (min. 4 karakter)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button className="btn-auth-submit">
          {mode === 'login' ? 'Login VIP Account' : 'Buat Akun Demo Baru'}
        </button>
      </form>

      <div className="auth-switch">
        {mode === 'login' ? (
          <>Belum memiliki akun demo? <span onClick={() => setMode('register')}>Registrasi Gratis</span></>
        ) : (
          <>Sudah memiliki akun? <span onClick={() => setMode('login')}>Login di sini</span></>
        )}
      </div>

      {error && <p className="error" style={{ marginTop: '14px', fontSize: '12px' }}>⚠️ {error}</p>}
    </div>
  );
}

function PlayerPage() {
  const { round, events } = useSocket();
  const [user, setUser] = useState(null);
  const [amount, setAmount] = useState(100);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState([]);
  const [roundsHistory, setRoundsHistory] = useState([]);
  const [leftTab, setLeftTab] = useState('all'); // 'all' (mock live bets) | 'mine' (personal history)
  const [activeGame, setActiveGame] = useState('aviator'); // 'aviator' | 'olympus'
  
  // Custom states for simulator
  const [mockBets, setMockBets] = useState([]);
  const [modalType, setModalType] = useState(null); // 'deposit' | 'withdraw'
  const [modalAmount, setModalAmount] = useState('1000');
  // Auto cashout states
  const [autoCashoutEnabled, setAutoCashoutEnabled] = useState(false);
  const [autoCashoutMult, setAutoCashoutMult] = useState(2.0);

  const autoCashoutTriggeredRef = useRef(null);

  // Fetch initial user and history
  useEffect(() => {
    request('/api/me')
      .then((d) => setUser(d.user))
      .catch(() => {});
  }, []);

  // Fetch histories on mount and when round status updates
  useEffect(() => {
    if (user) {
      request('/api/history')
        .then((d) => {
          setHistory(d.bets);
          setRoundsHistory(d.rounds || []);
        })
        .catch(() => {});
    }
  }, [user, round?.status]);

  // Track active bet for current round
  const activeBet = useMemo(() => {
    return history.find((b) => b.round_id === round?.roundId && b.status === 'active');
  }, [history, round?.roundId]);

  // Client-side Auto Cashout implementation
  useEffect(() => {
    if (round?.status !== 'flying') {
      autoCashoutTriggeredRef.current = null;
      return;
    }
    if (
      autoCashoutEnabled &&
      activeBet &&
      round.currentMultiplier >= autoCashoutMult &&
      autoCashoutTriggeredRef.current !== round.roundId
    ) {
      autoCashoutTriggeredRef.current = round.roundId;
      cashout();
    }
  }, [round?.currentMultiplier, round?.status, autoCashoutEnabled, activeBet, autoCashoutMult]);

  // Simulate mock live players betting alongside the user
  useEffect(() => {
    if (!round) return;

    if (round.status === 'waiting') {
      const names = [
        'gacor_king99', 'slot_master', 'putri_hoki', 'zeus_sensasional', 'jp_paus',
        'andi_hidayat', 'mega_win88', 'dewaslot', 'cuan_max', 'rtp_luber',
        'anti_rungkat', 'bocah_gacor', 'princess_starlight', 'kakek_petir', 'hoki_selalu'
      ];
      // Pick random number of mock players
      const shuffled = [...names].sort(() => 0.5 - Math.random());
      const count = Math.floor(Math.random() * 6) + 6; // 6 to 11 players
      const bets = shuffled.slice(0, count).map((name, i) => {
        const amt = Math.floor(Math.random() * 10 + 1) * 100; // 100 to 1000
        const rand = Math.random();
        let target;
        if (rand < 0.45) {
          target = Number((Math.random() * 0.4 + 1.1).toFixed(2)); // 1.10 - 1.50
        } else if (rand < 0.8) {
          target = Number((Math.random() * 1.0 + 1.5).toFixed(2)); // 1.50 - 2.50
        } else {
          target = Number((Math.random() * 5.0 + 2.5).toFixed(2)); // 2.50 - 7.50
        }
        return {
          id: `mock-${i}-${round.roundId}`,
          username: name,
          amount: amt,
          targetMultiplier: target,
          status: 'active',
          cashoutMultiplier: null,
          payout: null
        };
      });
      setMockBets(bets);
    } else if (round.status === 'flying') {
      setMockBets((prev) =>
        prev.map((bet) => {
          if (bet.status === 'active' && round.currentMultiplier >= bet.targetMultiplier) {
            return {
              ...bet,
              status: 'cashed_out',
              cashoutMultiplier: bet.targetMultiplier,
              payout: Number((bet.amount * bet.targetMultiplier).toFixed(0))
            };
          }
          return bet;
        })
      );
    } else if (round.status === 'crashed') {
      setMockBets((prev) =>
        prev.map((bet) => {
          if (bet.status === 'active') {
            return {
              ...bet,
              status: 'lost',
              payout: 0
            };
          }
          return bet;
        })
      );
    }
  }, [round?.roundId, round?.status, round?.currentMultiplier]);

  async function bet() {
    setMessage('');
    try {
      const d = await request('/api/bet', {
        method: 'POST',
        body: JSON.stringify({ amount })
      });
      setUser(d.user);
      // Immediately refresh history so the active bet is registered
      const histData = await request('/api/history');
      setHistory(histData.bets);
      setMessage('Taruhan berhasil dipasang! Menunggu pesawat lepas landas.');
    } catch (e) {
      setMessage(`❌ ${e.message}`);
    }
  }

  async function cashout() {
    setMessage('');
    try {
      const d = await request('/api/cashout', {
        method: 'POST',
        body: '{}'
      });
      setUser(d.user);
      // Refresh history
      const histData = await request('/api/history');
      setHistory(histData.bets);
      setMessage(`🎉 Berhasil tarik di kelipatan ${d.multiplier}x! Payout sebesar ${money(d.payout)} ditambahkan ke saldo.`);
    } catch (e) {
      setMessage(`❌ ${e.message}`);
    }
  }

  // Simulated Deposit/Withdraw API invocation (calls admin adjusting endpoints under the hood for real state sync)
  async function handleSimulatedTransaction(type) {
    if (type === 'deposit') {
      try {
        await request(`/api/admin/users/${user.id}/balance`, {
          method: 'POST',
          body: JSON.stringify({ delta: Number(modalAmount) })
        });
        const freshUser = await request('/api/me');
        setUser(freshUser.user);
        setModalType(null);
        setMessage(`💵 Deposit Instan sukses! Saldo sebesar ${money(modalAmount)} telah dikreditkan ke akun Anda.`);
      } catch (e) {
        setMessage(`❌ Terjadi kesalahan: ${e.message}`);
      }
    } else {
      setModalType(null);
      setMessage(`⏱️ Penarikan sebesar ${money(modalAmount)} sedang diproses. Dana akan ditransfer ke rekening Anda setelah verifikasi audit selesai.`);
    }
  }

  // Get color code for multiplier display values
  function getMultiplierClass(val) {
    if (val < 1.2) return 'low';
    if (val < 2.0) return 'med';
    if (val < 10.0) return 'high';
    return 'insane';
  }

  if (!user) {
    return (
      <main className="center">
        <AuthForm onAuth={setUser} />
      </main>
    );
  }

  return (
    <main className="shell">
      {/* Premium Casino Navigation Header */}
      <header className="header-vip">
        <div className="brand-section">
          <div className="brand-logo">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="#fbbf24" style={{ filter: 'drop-shadow(0 0 5px rgba(245, 158, 11, 0.6))' }}>
              <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L14 20.5V13.5L21 16z" />
            </svg>
            GOLDEN AVIATOR VIP
          </div>
          <span className="brand-badge" style={{ background: '#10b981', borderColor: '#10b981', color: 'black' }}>VIP LIVE</span>
        </div>

        <div className="live-stats">
          <div className="stat-pill">
            <div className="dot"></div>
            <span>1.429 Online</span>
          </div>
          <div className="stat-pill">
            <span>Jackpot:</span>
            <span className="gold-text">Rp 888.888.888</span>
          </div>
        </div>

        <div className="user-nav">
          <div className="balance-card">
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="balance-label">Main Balance</span>
              <span className="balance-val">{money(user.balance)}</span>
            </div>
            <span className="vip-rank gold">VIP GOLD</span>
          </div>
          <button className="btn btn-deposit" onClick={() => setModalType('deposit')}>
            ⚡ Deposit
          </button>
          <button className="btn btn-withdraw" onClick={() => setModalType('withdraw')}>
            Withdraw
          </button>
          <a href="/admin" className="btn btn-withdraw" style={{ borderStyle: 'dashed', borderColor: '#ef4444', color: '#fca5a5' }}>
            RTP Auditor
          </a>
          <button
            className="btn btn-logout"
            onClick={() => {
              localStorage.removeItem('token');
              location.reload();
            }}
          >
            Logout
          </button>
        </div>
      </header>

      {/* Official Casino Regulation Notice & Certifications */}
      <div className="license-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '18px' }}>🛡️</span>
          <div>
            <strong>GOLDEN AVIATOR VIP REGULATED ENGINE:</strong> Licensed and regulated by the <strong>Government of Curaçao</strong> under License No. 8048/JAZ.
            Certified 100% Fair Play, Random Number Generator (RNG) tested and audited by BMM Testlabs & eCOGRA.
          </div>
        </div>
        <div className="license-badges">
          <span className="badge-fake certified">PAGCOR LICENSED</span>
          <span className="badge-fake certified">BMM CERTIFIED</span>
          <span className="badge-fake certified">FAIR PLAY CERTIFIED</span>
        </div>
      </div>

      {/* Lobby Tabs */}
      <div className="lobby-tabs">
        <button className={`lobby-tab ${activeGame === 'aviator' ? 'active' : ''}`} onClick={() => setActiveGame('aviator')}>
          🚀 CRASH GAME (AVIATOR)
        </button>
        <button className={`lobby-tab ${activeGame === 'olympus' ? 'active' : ''}`} onClick={() => setActiveGame('olympus')}>
          ⚡ GATES OF OLYMPUS (SLOT)
        </button>
      </div>

      {activeGame === 'aviator' ? (
        <section className="game-container-grid">
          {/* Left Column: Bets & History List */}
          <div className="card-vip">
            <h2>Panel Taruhan</h2>
            <div className="tabs-header">
              <button className={`tab-btn ${leftTab === 'all' ? 'active' : ''}`} onClick={() => setLeftTab('all')}>
                Semua Taruhan ({mockBets.length})
              </button>
              <button className={`tab-btn ${leftTab === 'mine' ? 'active' : ''}`} onClick={() => setLeftTab('mine')}>
                Taruhan Saya
              </button>
            </div>

            <div className="bets-list-container">
              {leftTab === 'all' ? (
                mockBets.map((b) => (
                  <div key={b.id} className={`bet-row-vip ${b.status === 'cashed_out' ? 'cashed' : b.status === 'lost' ? 'lost' : ''}`}>
                    <div className="bet-user">
                      {b.username}
                      <span>{b.status === 'active' ? 'Bertaruh...' : b.status === 'lost' ? 'Crashed' : 'Cashed Out'}</span>
                    </div>
                    <div className="bet-amount-info">
                      <span className="bet-amount">{money(b.amount)}</span>
                      {b.status === 'cashed_out' && (
                        <div>
                          <span className="bet-mult success">{b.cashoutMultiplier}x</span>
                        </div>
                      )}
                      {b.status === 'lost' && (
                        <div>
                          <span className="bet-mult fail">Crashed</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                history.slice(0, 15).map((b) => (
                  <div key={b.id} className={`bet-row-vip self ${b.status === 'cashed_out' ? 'cashed' : b.status === 'lost' ? 'lost' : ''}`}>
                    <div className="bet-user">
                      Ronde #{b.round_id}
                      <span style={{ color: b.status === 'cashed_out' ? '#10b981' : b.status === 'lost' ? '#ef4444' : '#fbbf24' }}>
                        {b.status === 'active' ? 'Aktif' : b.status === 'lost' ? 'Kalah' : 'Menang'}
                      </span>
                    </div>
                    <div className="bet-amount-info">
                      <span className="bet-amount">{money(b.amount)}</span>
                      <div>
                        {b.status === 'cashed_out' ? (
                          <span className="bet-mult success">{b.cashout_multiplier}x</span>
                        ) : b.status === 'lost' ? (
                          <span className="bet-mult fail">{b.crash_multiplier || '-'}x</span>
                        ) : (
                          <span className="bet-mult">Menunggu</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Center Column: Game & Bet Console */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Multiplier History Pill Bar */}
            <div className="card-vip" style={{ padding: '12px 16px' }}>
              <div style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '6px', fontWeight: 'bold' }}>
                Riwayat Kelipatan Ronde Sebelumnya:
              </div>
              <div className="history-multiplier-bar">
                {roundsHistory.slice(0, 16).map((r) => (
                  <span key={r.id} className={`mult-badge ${getMultiplierClass(r.crash_multiplier)}`}>
                    {r.crash_multiplier.toFixed(2)}x
                  </span>
                ))}
                {roundsHistory.length === 0 && <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Belum ada data ronde.</span>}
              </div>
            </div>

            {/* SVG Airplane Flight Screen */}
            <CrashGame round={round} />

            {/* Bet Control Console */}
            <div className="bet-console-card">
              <div className="bet-console-grid">
                {/* Single Bet Box */}
                <div className="bet-box">
                  <div className="bet-label-row">
                    <span>Nominal Taruhan (Saldo: {money(user.balance)})</span>
                    <span>Nilai Taruhan: {money(amount)}</span>
                  </div>

                  <div className="bet-input-wrapper">
                    <input
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(Math.max(1, Number(e.target.value)))}
                      disabled={round?.status === 'flying' && activeBet}
                    />
                  </div>

                  <div className="quick-amount-grid">
                    <button className="btn-quick" onClick={() => setAmount(10)} disabled={round?.status === 'flying' && activeBet}>Rp 10rb</button>
                    <button className="btn-quick" onClick={() => setAmount((a) => a + 100)} disabled={round?.status === 'flying' && activeBet}>+Rp 100rb</button>
                    <button className="btn-quick" onClick={() => setAmount((a) => a + 500)} disabled={round?.status === 'flying' && activeBet}>+Rp 500rb</button>
                    <button className="btn-quick" onClick={() => setAmount(Number(user.balance))} disabled={round?.status === 'flying' && activeBet}>Max</button>
                  </div>
                </div>

                {/* Auto Cashout Config Box */}
                <div className="bet-box">
                  <div className="bet-label-row">
                    <span>Auto Cash Out</span>
                    <span>Target Kelipatan</span>
                  </div>

                  <div className="auto-cashout-row">
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={autoCashoutEnabled}
                        onChange={(e) => setAutoCashoutEnabled(e.target.checked)}
                      />
                      <span className="slider"></span>
                    </label>
                    <div>
                      <input
                        type="number"
                        step="0.1"
                        min="1.1"
                        className="auto-cashout-val-input"
                        value={autoCashoutMult}
                        onChange={(e) => setAutoCashoutMult(Math.max(1.1, Number(e.target.value)))}
                      />
                      <span style={{ fontSize: '11px', marginLeft: '4px', color: 'var(--text-muted)' }}>x</span>
                    </div>
                  </div>

                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: '1.3' }}>
                    Sistem akan menarik taruhan Anda secara otomatis ketika pesawat menyentuh angka target.
                  </div>
                </div>
              </div>

              {/* Huge CTA Action Button */}
              <div className="action-buttons">
                {round?.status === 'waiting' ? (
                  activeBet ? (
                    <button className="btn-game-action waiting" disabled>
                      Taruhan Dipasang
                      <span className="subtext">Menunggu pesawat terbang...</span>
                    </button>
                  ) : (
                    <button className="btn-game-action bet" onClick={bet}>
                      Pasang Taruhan
                      <span className="subtext">({money(amount)})</span>
                    </button>
                  )
                ) : round?.status === 'flying' ? (
                  activeBet ? (
                    <button className="btn-game-action cashout" onClick={cashout}>
                      Tarik Sekarang
                      <span className="subtext">
                        Estimasi Payout: {money(amount * round.currentMultiplier)} ({round.currentMultiplier.toFixed(2)}x)
                      </span>
                    </button>
                  ) : (
                    <button className="btn-game-action waiting" disabled>
                      Pesawat Terbang...
                      <span className="subtext">Taruhan dikunci selama penerbangan</span>
                    </button>
                  )
                ) : (
                  <button className="btn-game-action waiting" disabled>
                    Pesawat Jatuh
                    <span className="subtext">Menyiapkan ronde berikutnya...</span>
                  </button>
                )}
              </div>

              {message && (
                <p
                  style={{
                    marginTop: '10px',
                    fontSize: '12.5px',
                    textAlign: 'center',
                    color: message.startsWith('❌') ? 'var(--danger)' : '#34d399',
                    background: 'rgba(0, 0, 0, 0.3)',
                    padding: '8px',
                    borderRadius: '8px'
                  }}
                >
                  {message}
                </p>
              )}
            </div>
          </div>

        </section>
      ) : (
        <GatesOfOlympus user={user} setUser={setUser} money={money} request={request} />
      )}

      {/* Simulated Deposit / Withdrawal Modals */}
      {modalType && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Transaksi {modalType === 'deposit' ? 'Deposit Saldo' : 'Tarik Dana (Withdraw)'}</h3>
              <button className="btn-modal-close" onClick={() => setModalType(null)}>
                &times;
              </button>
            </div>
            <div className="modal-body">
              {modalType === 'deposit' ? (
                <>
                  <div style={{ background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.2)', padding: '12px', borderRadius: '10px', fontSize: '12px', color: '#6ee7b7' }}>
                    ✅ <strong>SISTEM DEPOSIT OTOMATIS AKTIF:</strong> Proses deposit 24 jam online, saldo masuk dalam 10 detik setelah pembayaran diverifikasi.
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Nominal Deposit (Koin Demo)</label>
                      {modalAmount && (
                        <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 'bold' }}>Setara: {money(modalAmount)}</span>
                      )}
                    </div>
                    <input
                      type="number"
                      value={modalAmount}
                      onChange={(e) => setModalAmount(e.target.value)}
                      style={{ background: '#0f1320', border: '1px solid rgba(255, 255, 255, 0.08)', padding: '10px', color: 'white', borderRadius: '8px' }}
                    />
                  </div>

                  <div className="payment-grid">
                    <div className="payment-method" onClick={() => handleSimulatedTransaction('deposit')}>QRIS Instan / QRku</div>
                    <div className="payment-method" onClick={() => handleSimulatedTransaction('deposit')}>OVO / Gopay / DANA</div>
                    <div className="payment-method" onClick={() => handleSimulatedTransaction('deposit')}>Transfer Bank Mandiri/BCA</div>
                    <div className="payment-method" onClick={() => handleSimulatedTransaction('deposit')}>Pulsa Telkomsel/XL</div>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ background: 'rgba(251, 191, 36, 0.05)', border: '1px solid rgba(251, 191, 36, 0.2)', padding: '12px', borderRadius: '10px', fontSize: '12px', color: '#fcd34d' }}>
                    ⏱️ <strong>SISTEM PENARIKAN DANA (WITHDRAW):</strong> Penarikan diproses secara berurutan. Estimasi waktu pengiriman adalah 5-15 menit tergantung antrean bank.
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <input type="text" placeholder="Nama Bank Tujuan / E-Wallet" style={{ background: '#0f1320', border: '1px solid rgba(255, 255, 255, 0.08)', padding: '10px', color: 'white', borderRadius: '8px', margin: 0 }} />
                    <input type="text" placeholder="Nama Pemilik Rekening" style={{ background: '#0f1320', border: '1px solid rgba(255, 255, 255, 0.08)', padding: '10px', color: 'white', borderRadius: '8px', margin: 0 }} />
                    <input type="text" placeholder="Nomor Rekening / No. HP" style={{ background: '#0f1320', border: '1px solid rgba(255, 255, 255, 0.08)', padding: '10px', color: 'white', borderRadius: '8px', margin: 0 }} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <input type="number" placeholder="Nominal Penarikan (Koin Demo)" value={modalAmount} onChange={(e) => setModalAmount(e.target.value)} style={{ background: '#0f1320', border: '1px solid rgba(255, 255, 255, 0.08)', padding: '10px', color: 'white', borderRadius: '8px', margin: 0 }} />
                      {modalAmount && (
                        <div style={{ fontSize: '11px', color: '#fbbf24', textAlign: 'right', fontWeight: 'bold' }}>
                          Setara: {money(modalAmount)}
                        </div>
                      )}
                    </div>
                  </div>

                  <button className="btn-game-action bet" style={{ width: '100%', marginTop: '10px' }} onClick={() => handleSimulatedTransaction('withdraw')}>
                    Kirim Formulir Penarikan
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// Beautifulized SVG Airplane flight display
function CrashGame({ round }) {
  const mult = round?.currentMultiplier || 1;
  const crashed = round?.status === 'crashed';

  // Math for SVG graph coordinates:
  // x: starts at 10, climbs to 88
  // y: starts at 74, climbs to 16
  const x = Math.min(88, (mult - 1) * 9 + 10);
  const y = Math.max(16, 74 - (mult - 1) * 6.5);

  const pathD = `M 10 74 Q ${(x + 10) / 2} 74 ${x} ${y}`;

  return (
    <div className="game-canvas-card">
      {/* Scroll sliding grid background when flying */}
      <div className={`game-canvas-grid-bg ${round?.status === 'flying' ? 'flying-anim' : ''}`}></div>

      <svg className="sky-svg" viewBox="0 0 100 80">
        <defs>
          <linearGradient id="cyan-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0891b2" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="red-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#991b1b" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0.9" />
          </linearGradient>
        </defs>

        {/* Flight path line */}
        {round?.status !== 'waiting' && (
          <path
            d={pathD}
            className={`sky-path ${crashed ? 'crashed' : ''}`}
            stroke={crashed ? 'url(#red-grad)' : 'url(#cyan-grad)'}
          />
        )}

        {/* Flying SVG Jet Plane */}
        {round?.status !== 'waiting' && !crashed && (
          <g transform={`translate(${x}, ${y})`}>
            <g transform="rotate(45)">
              <g transform="translate(-5, -5)">
                <svg className="plane-icon flying" viewBox="0 0 24 24" width="10" height="10" fill="#fbbf24">
                  <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L14 20.5V13.5L21 16z" />
                </svg>
                {/* Exhaust flame */}
                <circle cx="5" cy="11" r="1.5" fill="#ef4444" style={{ filter: 'blur(0.5px)', opacity: 0.8 }} />
              </g>
            </g>
          </g>
        )}

        {/* Explosion overlay when crashed */}
        {crashed && (
          <g transform={`translate(${x}, ${y})`}>
            <g transform="translate(-8, -8)">
              <text fontSize="16">💥</text>
            </g>
          </g>
        )}
      </svg>

      {/* Main Multiplier HUD Overlay */}
      <div className="game-hud">
        <div className="game-hud-status">
          {round?.status === 'waiting'
            ? `Menunggu Taruhan`
            : round?.status === 'crashed'
            ? 'Pesawat Jatuh'
            : 'Terbang...'}
        </div>
        <div className={`game-hud-mult ${round?.status === 'flying' ? 'flying' : crashed ? 'crashed' : ''}`}>
          {mult.toFixed(2)}x
        </div>
        {round?.status === 'waiting' && (
          <div className="game-hud-message">
            Terbang dalam {(round.remainingMs / 1000).toFixed(1)}s
          </div>
        )}
      </div>
    </div>
  );
}

// Ominous Rigging Admin Control Room Panel
function AdminPage() {
  const { admin, round } = useSocket();
  const [rtp, setRtp] = useState(75);
  const [next, setNext] = useState('1.20');
  const [slotRtp, setSlotRtp] = useState(30);
  const [slotNext, setSlotNext] = useState('none');

  useEffect(() => {
    if (admin?.settings) {
      setRtp(Number(admin.settings.rtp_percent));
      if (admin.settings.slot_rtp_percent !== undefined) {
        setSlotRtp(Number(admin.settings.slot_rtp_percent));
      }
      if (admin.settings.slot_next_outcome !== undefined) {
        setSlotNext(admin.settings.slot_next_outcome || 'none');
      }
    }
  }, [admin?.settings?.rtp_percent, admin?.settings?.slot_rtp_percent, admin?.settings?.slot_next_outcome]);

  async function updateSettings() {
    await request('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ rtpPercent: rtp })
    });
  }

  async function updateSlotSettings() {
    await request('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        slotRtpPercent: slotRtp,
        slotNextOutcome: slotNext === 'none' ? '' : slotNext
      })
    });
  }

  async function forceCrash() {
    await request('/api/admin/force-crash', {
      method: 'POST',
      body: '{}'
    });
  }

  async function setNextCrash() {
    await request('/api/admin/next-crash', {
      method: 'POST',
      body: JSON.stringify({ multiplier: next })
    });
  }

  async function target(p, mode) {
    await request(`/api/admin/users/${p.id}/target`, {
      method: 'POST',
      body: JSON.stringify({ isTargeted: !p.is_targeted, targetMode: mode || 'early_crash' })
    });
  }

  async function balance(p, delta) {
    await request(`/api/admin/users/${p.id}/balance`, {
      method: 'POST',
      body: JSON.stringify({ delta })
    });
  }

  const state = admin || {
    players: [],
    bets: [],
    logs: [],
    settings: {},
    rounds: [],
    round
  };

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div>
          <h1>⚙️ Control Room Bandar - Panel Manipulasi</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
            Akses internal pengatur algoritma kemenangan pemain (Simulasi Edukasi).
          </p>
        </div>
        <nav>
          <a href="/player" className="btn btn-deposit" style={{ background: '#ef4444', color: 'white', boxShadow: 'none' }}>
            Kembali ke Player UI
          </a>
        </nav>
      </header>

      <div className="education-alert" style={{ background: 'rgba(239,68,68,0.06)', borderColor: 'rgba(239,68,68,0.25)', color: '#fca5a5' }}>
        <strong>BUKTI NYATA MANIPULASI BANDAR:</strong> Halaman ini sengaja dibuka di versi simulator ini untuk menunjukkan bagaimana admin situs judi dapat mengatur kapan pemain kalah, menurunkan RTP agar saldo cepat tersedot, dan menargetkan akun tertentu yang menang besar agar langsung kalah di ronde berikutnya!
      </div>

      <section className="admin-layout-grid">
        {/* Active Round Control Card */}
        <div className="admin-card active-round">
          <h2>Ronde Saat Ini (Live Status)</h2>
          <div className="admin-mult-display">
            {state.round?.currentMultiplier?.toFixed(2) || '1.00'}x
          </div>
          <div className="admin-info-list">
            <div className="admin-info-item">
              <span>Status Fase:</span>
              <b>{state.round?.status?.toUpperCase()}</b>
            </div>
            <div className="admin-info-item">
              <span>Crash Terencana (Dihitung Server):</span>
              <b style={{ color: '#f87171' }}>{state.round?.plannedCrashMultiplier}x</b>
            </div>
            <div className="admin-info-item">
              <span>Jumlah Taruhan Aktif Ronde Ini:</span>
              <b>{state.bets?.length || 0} Taruhan</b>
            </div>
          </div>
          <button className="admin-btn-force" onClick={forceCrash}>
            Paksa Jatuh Sekarang (Force Crash)
          </button>
        </div>

        {/* Global RTP Setting Card */}
        <div className="admin-card">
          <h2>Pengaturan Algoritma Global</h2>
          <div className="range-control-group">
            <div className="range-labels">
              <span>RTP (Return To Player) Setting</span>
              <span style={{ color: '#ef4444', fontWeight: 'bold' }}>{rtp}%</span>
            </div>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '2px 0 6px' }}>
              Semakin rendah RTP, semakin cepat pemain kehabisan uang dan semakin besar profit bandar.
            </p>
            <input
              type="range"
              min="5"
              max="98"
              value={rtp}
              className="admin-range-input"
              onChange={(e) => setRtp(e.target.value)}
            />
            <button className="admin-btn-submit" onClick={updateSettings} style={{ width: '100%' }}>
              Terapkan Persentase RTP
            </button>
          </div>

          <div style={{ marginTop: '20px' }}>
            <h2 style={{ border: 'none', padding: 0 }}>Setting Crash Manual Ronde Berikutnya</h2>
            <div className="admin-input-group">
              <input
                type="number"
                step="0.01"
                placeholder="Contoh: 1.05"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
              <button className="admin-btn-submit" onClick={setNextCrash}>
                Kunci Crash Manual
              </button>
            </div>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Memaksa ronde berikutnya jatuh di kelipatan yang ditentukan (contoh: isi 1.01 agar semua pemain kalah seketika).
            </p>
          </div>
        </div>

        {/* Slot Rigging Card */}
        <div className="admin-card">
          <h2>Manipulasi Algoritma Slot</h2>
          <div className="range-control-group">
            <div className="range-labels">
              <span>RTP Slot (Return To Player)</span>
              <span style={{ color: '#fbbf24', fontWeight: 'bold' }}>{slotRtp}%</span>
            </div>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '2px 0 6px' }}>
              Mengatur seberapa sering slot memberikan kemenangan kepada pemain.
            </p>
            <input
              type="range"
              min="5"
              max="98"
              value={slotRtp}
              className="admin-range-input"
              onChange={(e) => setSlotRtp(Number(e.target.value))}
            />
            <button className="admin-btn-submit" onClick={updateSlotSettings} style={{ width: '100%' }}>
              Terapkan RTP Slot
            </button>
          </div>

          <div style={{ marginTop: '20px' }}>
            <h2 style={{ border: 'none', padding: 0 }}>Setting Outcome Spin Berikutnya</h2>
            <div className="admin-input-group">
              <select
                value={slotNext}
                onChange={(e) => setSlotNext(e.target.value)}
                style={{
                  background: 'rgba(0,0,0,0.4)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: 'white',
                  padding: '8px',
                  borderRadius: '4px',
                  flex: 1
                }}
              >
                <option value="none">Normal (Ikuti Pola Kecanduan)</option>
                <option value="win">Pasti Menang (Win)</option>
                <option value="lose">Pasti Kalah (Lose)</option>
              </select>
              <button className="admin-btn-submit" onClick={updateSlotSettings}>
                Terapkan Outcome
              </button>
            </div>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Memaksa spin berikutnya untuk pasti menang atau pasti kalah demi memanipulasi emosi pemain.
            </p>
          </div>
        </div>
      </section>

      {/* User Rigging Control Table Card */}
      <section className="admin-card" style={{ width: '100%' }}>
        <h2>Daftar Player & Tombol Rigging Akun</h2>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '14px' }}>
          Gunakan tombol di bawah untuk menyabotase kemenangan akun tertentu secara real-time.
        </p>

        <div className="admin-table-container">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Saldo Saat Ini</th>
                <th>Taruhan Aktif</th>
                <th>Target Status</th>
                <th>Mode Rigging</th>
                <th>Aksi Sabotase</th>
                <th>Modifikasi Saldo</th>
              </tr>
            </thead>
            <tbody>
              {state.players?.map((p) => (
                <tr key={p.id}>
                  <td style={{ fontWeight: 'bold' }}>
                    #{p.id} {p.username}
                  </td>
                  <td>{money(p.balance)}</td>
                  <td>{p.active_bet ? `${money(p.active_bet)}` : '-'}</td>
                  <td>
                    <span className={`rig-badge ${p.is_targeted ? 'active' : ''}`}>
                      {p.is_targeted ? 'RIGGED' : 'NORMAL'}
                    </span>
                  </td>
                  <td>
                    <select
                      value={p.target_mode}
                      className="admin-select"
                      onChange={(e) => target({ ...p, is_targeted: false }, e.target.value)}
                    >
                      <option value="early_crash">early_crash (Max 1.35x)</option>
                      <option value="always_lose">always_lose (Max 1.08x)</option>
                      <option value="none">none</option>
                    </select>
                  </td>
                  <td>
                    <button className="admin-btn-action rig-trigger" onClick={() => target(p, p.target_mode)}>
                      {p.is_targeted ? 'Hentikan Sabotase' : 'Terapkan Sabotase'}
                    </button>
                  </td>
                  <td>
                    <button className="admin-btn-action" onClick={() => balance(p, 100)}>
                      +Rp 100.000
                    </button>
                    <button className="admin-btn-action" onClick={() => balance(p, -100)}>
                      -Rp 100.000
                    </button>
                  </td>
                </tr>
              ))}
              {state.players?.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>
                    Belum ada player terdaftar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Audit Logs & Crash History */}
      <section className="admin-layout-grid">
        <div className="admin-card">
          <h2>Log Audit Aktivitas Kecurangan Bandar</h2>
          <div className="audit-logs-list">
            {state.logs?.map((l) => (
              <div className="audit-log-row" key={l.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <b>{l.action?.toUpperCase()}</b>
                  <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>{l.created_at}</span>
                </div>
                <code>{l.payload_json}</code>
              </div>
            ))}
            {state.logs?.length === 0 && <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Belum ada log aktivitas.</p>}
          </div>
        </div>

        <div className="admin-card">
          <h2>Riwayat Crash Ronde Sebelumnya</h2>
          <div className="audit-logs-list">
            {state.rounds?.map((r) => (
              <div
                className="admin-info-item"
                key={r.id}
                style={{ padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.03)' }}
              >
                <span>Ronde #{r.id}</span>
                <span style={{ fontWeight: 'bold', color: r.was_forced ? '#ef4444' : 'var(--text-main)' }}>
                  {r.crash_multiplier}x {r.was_forced ? '(FORCED BY ADMIN ⚠️)' : ''}
                </span>
              </div>
            ))}
            {state.rounds?.length === 0 && <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Belum ada riwayat ronde.</p>}
          </div>
        </div>
      </section>
    </main>
  );
}

function GatesOfOlympus({ user, setUser, money, request }) {
  const [betSize, setBetSize] = useState(100);
  const [spinning, setSpinning] = useState(false);
  const [grid, setGrid] = useState([]);
  const [lastWin, setLastWin] = useState(0);
  const [winType, setWinType] = useState(null); // 'win' | 'mega' | 'sensasional' | 'maxwin'
  const [spinCount, setSpinCount] = useState(0);
  const [multiplier, setMultiplier] = useState(null);
  const [zeusAction, setZeusAction] = useState('idle'); // 'idle' | 'cast'
  const [message, setMessage] = useState('');

  const symbolsList = [
    { char: '👑', name: 'Mahkota', color: '#fbbf24', val: 50 },
    { char: '⏳', name: 'Jam Pasir', color: '#f87171', val: 25 },
    { char: '💍', name: 'Cincin', color: '#c084fc', val: 15 },
    { char: '🏆', name: 'Piala', color: '#60a5fa', val: 10 },
    { char: '🟥', name: 'Permata Merah', color: '#f43f5e', val: 8 },
    { char: '🟪', name: 'Permata Ungu', color: '#d946ef', val: 6 },
    { char: '🟩', name: 'Permata Hijau', color: '#10b981', val: 4 },
    { char: '🟦', name: 'Permata Biru', color: '#3b82f6', val: 2 }
  ];

  // Initialize grid
  useEffect(() => {
    generateRandomGrid();
  }, []);

  function generateRandomGrid() {
    const newGrid = [];
    for (let r = 0; r < 5; r++) {
      const row = [];
      for (let c = 0; c < 6; c++) {
        row.push(symbolsList[Math.floor(Math.random() * symbolsList.length)]);
      }
      newGrid.push(row);
    }
    setGrid(newGrid);
  }

  async function spin() {
    if (spinning) return;
    if (user.balance < betSize) {
      setMessage('❌ Saldo tidak cukup untuk melakukan spin!');
      return;
    }
    setMessage('');
    setSpinning(true);
    setWinType(null);
    setLastWin(0);
    setMultiplier(null);
    setZeusAction('idle');

    // Start spin animation (cycle symbols randomly)
    let cycleCount = 0;
    const interval = setInterval(() => {
      generateRandomGrid();
      cycleCount++;
    }, 100);

    try {
      const data = await request('/api/slot/spin', {
        method: 'POST',
        body: JSON.stringify({ betSize })
      });

      // Ensure animation cycles at least 10 times so it looks natural
      while (cycleCount < 10) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      clearInterval(interval);

      const isWin = data.outcome === 'win';
      if (isWin) {
        const mult = data.multiplier;
        if (mult >= 30) {
          setWinType('sensasional');
        } else if (mult >= 10) {
          setWinType('mega');
        } else {
          setWinType('win');
        }

        // Choose a winning symbol
        const chosenSymbol = symbolsList[Math.floor(Math.random() * symbolsList.length)];
        
        // Inject winning symbols in the grid (at least 8 matching symbols)
        const newGrid = [];
        const matchCount = Math.floor(Math.random() * 4) + 8; // 8 to 11 matches
        let placed = 0;
        
        for (let r = 0; r < 5; r++) {
          const row = [];
          for (let c = 0; c < 6; c++) {
            // Fill randomly or inject matching symbol
            if (placed < matchCount && (Math.random() < 0.35 || (5 - r) * 6 + (6 - c) <= matchCount - placed)) {
              row.push(chosenSymbol);
              placed++;
            } else {
              // Fill with other random symbols
              let sym = symbolsList[Math.floor(Math.random() * symbolsList.length)];
              while (sym.char === chosenSymbol.char) {
                sym = symbolsList[Math.floor(Math.random() * symbolsList.length)];
              }
              row.push(sym);
            }
          }
          newGrid.push(row);
        }
        setGrid(newGrid);

        // Trigger Zeus casting lightning bolt for multiplier!
        setZeusAction('cast');
        setMultiplier(mult);
        setLastWin(data.payout);
      } else {
        // Lose: random grid with no group of 8+ matching symbols
        const newGrid = [];
        for (let r = 0; r < 5; r++) {
          const row = [];
          for (let c = 0; c < 6; c++) {
            row.push(symbolsList[(r + c) % symbolsList.length]); // deterministic non-matching
          }
          newGrid.push(row);
        }
        setGrid(newGrid);
        setWinType(null);
        setLastWin(0);
      }
      setUser(data.user);
    } catch (e) {
      clearInterval(interval);
      setMessage(`❌ Terjadi kesalahan: ${e.message}`);
    } finally {
      setSpinning(false);
    }
  }

  return (
    <section className="game-container-grid" style={{ gridTemplateColumns: '280px 1fr' }}>
      {/* Control Console */}
      <div className="card-vip glowing-gold">
        <h2>Bet Control (Slot)</h2>
        
        <div className="bet-box">
          <div className="bet-label-row">
            <span>Nominal Spin (Saldo: {money(user.balance)})</span>
            <span>Nilai Spin: {money(betSize)}</span>
          </div>
          <div className="bet-input-wrapper">
            <input
              type="number"
              value={betSize}
              onChange={(e) => setBetSize(Math.max(10, Number(e.target.value)))}
              disabled={spinning}
            />
          </div>
          <div className="quick-amount-grid">
            <button className="btn-quick" onClick={() => setBetSize(50)} disabled={spinning}>Rp 50rb</button>
            <button className="btn-quick" onClick={() => setBetSize(100)} disabled={spinning}>Rp 100rb</button>
            <button className="btn-quick" onClick={() => setBetSize(500)} disabled={spinning}>Rp 500rb</button>
            <button className="btn-quick" onClick={() => setBetSize(Number(user.balance))} disabled={spinning}>Max</button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
          <button
            className="btn-game-action bet"
            style={{ background: spinning ? 'rgba(255,255,255,0.05)' : 'linear-gradient(135deg, #fbbf24 0%, #ea580c 100%)', color: spinning ? '#94a3b8' : 'black' }}
            onClick={spin}
            disabled={spinning}
          >
            {spinning ? 'SPINNING...' : 'MULAI SPIN'}
          </button>
        </div>

        {lastWin > 0 && (
          <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '12px', padding: '12px', textAlign: 'center', marginTop: '10px' }}>
            <span style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Kemenangan Terakhir</span>
            <div style={{ fontSize: '20px', fontWeight: '900', color: '#10b981', fontFamily: 'var(--font-mono)' }}>+{money(lastWin)}</div>
            {multiplier && <div style={{ fontSize: '12px', color: '#fbbf24', fontWeight: 'bold' }}>Perkalian: {multiplier}x</div>}
          </div>
        )}

        {message && (
          <p style={{ marginTop: '10px', fontSize: '12.5px', textAlign: 'center', color: 'var(--danger)' }}>
            {message}
          </p>
        )}
      </div>

      {/* Slots Display & Zeus Area */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="card-vip" style={{ padding: '16px', position: 'relative', overflow: 'hidden', minHeight: '400px', display: 'grid', gridTemplateColumns: '1fr 160px', gap: '16px', background: 'linear-gradient(180deg, #101422 0%, #080a12 100%)' }}>
          {/* Moving grid background */}
          <div className="game-canvas-grid-bg" style={{ opacity: 0.1 }}></div>

          {/* Slot Grid Container */}
          <div style={{ zIndex: 5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px', background: 'rgba(0,0,0,0.6)', padding: '10px', borderRadius: '12px', border: '2px solid rgba(245, 158, 11, 0.3)', width: '100%', maxWidth: '460px' }}>
              {grid.map((row, r) =>
                row.map((sym, c) => (
                  <div
                    key={`${r}-${c}`}
                    style={{
                      aspectRatio: '1',
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '26px',
                      boxShadow: spinning ? 'none' : 'inset 0 0 8px rgba(0,0,0,0.5)',
                      transform: spinning ? 'scale(0.95)' : 'scale(1)',
                      transition: 'all 0.1s'
                    }}
                  >
                    {sym.char}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Floating Zeus Cartoon / Graphics */}
          <div style={{ zIndex: 5, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
            {/* Animated lightning bolt */}
            {zeusAction === 'cast' && (
              <svg viewBox="0 0 24 24" width="60" height="60" style={{ position: 'absolute', top: '-20px', left: '-20px', fill: '#fbbf24', filter: 'drop-shadow(0 0 15px #fbbf24)', zIndex: 10, animation: 'lightning-flash 0.5s ease-out' }}>
                <path d="M7 2v11h3v9l7-12h-4l4-8z" />
              </svg>
            )}
            <div style={{ textAlign: 'center', animation: 'zeus-float 3s ease-in-out infinite' }}>
              <span style={{ fontSize: '64px', display: 'block', filter: 'drop-shadow(0 0 8px rgba(255, 255, 255, 0.3))' }}>⚡🧙‍♂️</span>
              <span style={{ fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: '#fbbf24', display: 'block', marginTop: '6px' }}>Kakek Zeus</span>
              <span style={{ fontSize: '9px', color: 'var(--text-muted)', display: 'block' }}>RTP Controller</span>
            </div>
          </div>

          {/* Win Animation Overlay */}
          {winType && lastWin > 0 && !spinning && (
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', zIndex: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', justifySelf: 'center', alignSelf: 'center', justifyContent: 'center', animation: 'modal-enter 0.3s cubic-bezier(0.4, 0, 0.2, 1)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', animation: 'pulse-win 1.5s infinite' }}>
                <span style={{ fontSize: '18px', fontWeight: '900', color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '2px' }}>
                  {winType === 'sensasional' ? '⚡ SENSAIONAL! ⚡' : winType === 'mega' ? '🎉 MEGA WIN! 🎉' : '💰 WIN! 💰'}
                </span>
                <span style={{ fontSize: '32px', fontWeight: '950', color: '#10b981', fontFamily: 'var(--font-mono)' }}>+{money(lastWin)}</span>
                {multiplier && <span style={{ fontSize: '15px', color: '#fbbf24', fontWeight: 'bold' }}>Perkalian Kakek: {multiplier}x</span>}
                <button
                  className="btn-quick"
                  style={{ marginTop: '12px', padding: '6px 16px', background: '#fbbf24', color: 'black', border: 'none', fontWeight: 'bold' }}
                  onClick={() => setWinType(null)}
                >
                  Lanjutkan
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function money(n) {
  return `Rp. ${Number((n || 0) * 1000).toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;
}

createRoot(document.getElementById('root')).render(<App />);
