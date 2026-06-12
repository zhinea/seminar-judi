# Demo Judol Edukatif — Crash/Aviator

Aplikasi ini adalah **simulasi edukatif anti-judi online** untuk seminar. Tidak ada uang asli, deposit, withdrawal, referral, atau integrasi perjudian. Semua saldo adalah **Koin Demo**.

## Fitur

- Player register/login.
- Game pesawat/crash live: semua player melihat ronde dan multiplier yang sama via WebSocket.
- Player memasang taruhan saat fase menunggu dan bisa `Tarik Sekarang` sebelum pesawat jatuh.
- Admin tanpa autentikasi untuk kebutuhan demo seminar.
- Admin dapat:
  - mengatur RTP/persentase payout,
  - memaksa pesawat jatuh,
  - menentukan crash ronde berikutnya,
  - menarget player tertentu,
  - mengubah saldo demo,
  - melihat audit log manipulasi.

## Menjalankan

```bash
bun install
bun run dev
```

Buka:

- Player: <http://localhost:5173/player>
- Admin: <http://localhost:5173/admin>
- Backend API: <http://localhost:3000/api/health>

## Build

```bash
bun run build
```

## Alur Demo Seminar

1. Buka `/player`, register akun demo, tampilkan saldo 1000 Koin.
2. Pasang taruhan saat fase menunggu.
3. Cash out sebelum crash untuk menunjukkan ilusi kemenangan.
4. Buka `/admin`, tunjukkan crash multiplier yang tersembunyi dari player.
5. Set crash ronde berikutnya ke `1.20x` lalu lihat player kalah cepat.
6. Klik **Paksa Jatuh Sekarang** saat pesawat terbang.
7. Targetkan satu player dan jelaskan bahwa sistem dapat membuat ronde lebih cepat jatuh saat target ikut taruhan.
8. Ubah saldo demo untuk menunjukkan bahwa angka saldo dikendalikan server/admin.

## Pesan Edukasi

Demo ini menunjukkan bahwa permainan seperti ini tidak netral: pihak penyedia dapat mengatur peluang, hasil ronde, dan saldo dari balik layar. Jangan gunakan aplikasi ini untuk perjudian sungguhan.
