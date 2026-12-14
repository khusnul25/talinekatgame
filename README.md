# Tali Nekat: 100 Stage Co-op

Game web co-op 2 pemain terikat tali yang tidak bisa putus, dibangun dengan Frontend Statis (`public/`) dan Backend Vercel Serverless + Vercel KV (`api/`).

## Struktur Folder
- `api/player.js` — Pembuatan nama acak & penguncian nama unik di Vercel KV.
- `api/room.js` — Create/Join Room, penguncian karakter hewan dalam 1 tim, dan sinkronisasi koordinat.
- `api/progress.js` — Penyimpanan setpoint stage (1–100).
- `public/index.html`, `public/style.css`, `public/game.js` — Antarmuka, kontrol keyboard/layar sentuh Android, fisika tali, dan 100 stage jebakan.

## Cara Deploy ke Vercel
1. Upload seluruh isi folder ini ke repositori GitHub Anda.
2. Import repositori di dashboard **Vercel**.
3. Masuk ke tab **Storage** -> **Create Database** -> pilih **KV (Upstash Redis)** dan hubungkan ke proyek ini.
4. Klik **Deploy**.
