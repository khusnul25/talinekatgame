import { getDb } from '../lib/mongodb.js';

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export default async function handler(req, res) {
  try {
    const db = await getDb();
    const roomsCol = db.collection('rooms');

    await roomsCol.createIndex({ updatedAt: 1 }, { expireAfterSeconds: 7200 });

    if (req.method === 'GET') {
      const code = (req.query.code || '').toUpperCase().trim();
      if (!code) return res.status(400).json({ ok: false, error: 'Kode room wajib diisi' });

      const room = await roomsCol.findOne({ code });
      if (!room) return res.status(404).json({ ok: false, error: 'Room tidak ditemukan atau sudah berakhir!' });

      return res.status(200).json({ ok: true, room });
    }

    if (req.method === 'POST') {
      const { action, roomCode, player, charId, stage, stateSync, pausedBy } = req.body || {};
      const code = (roomCode || '').toUpperCase().trim();

      // 1. CREATE ROOM
      if (action === 'create') {
        const newCode = generateRoomCode();
        const roomData = {
          code: newCode,
          hostId: player.id,
          players: [{ id: player.id, name: player.name, charId: 'cat', isHost: true }],
          started: false,
          abortedBy: null,
          pausedBy: null,
          retryReady: [],
          gameOverReason: null,
          stage: stage || 1,
          positions: {},
          heartbeats: { [player.id]: Date.now() },
          updatedAt: new Date()
        };
        await roomsCol.insertOne(roomData);
        return res.status(200).json({ ok: true, room: roomData });
      }

      // 2. JOIN ROOM
      if (action === 'join') {
        const room = await roomsCol.findOne({ code });
        if (!room || room.abortedBy) {
          return res.status(404).json({ ok: false, error: 'Room tidak ditemukan atau sudah ditutup!' });
        }

        const alreadyIn = room.players.some((p) => p.id === player.id);
        if (!alreadyIn) {
          if (room.players.length >= 2) {
            return res.status(403).json({ ok: false, error: 'Room sudah penuh (maksimal 2 pemain)!' });
          }

          const takenCharIds = room.players.map((p) => p.charId);
          const allChars = ['cat', 'shiba', 'frog', 'panda', 'fox', 'penguin'];
          const freeChar = allChars.find((c) => !takenCharIds.includes(c)) || 'shiba';

          room.players.push({
            id: player.id,
            name: player.name,
            charId: freeChar,
            isHost: false
          });

          await roomsCol.updateOne(
            { code },
            {
              $set: {
                players: room.players,
                [`heartbeats.${player.id}`]: Date.now(),
                updatedAt: new Date()
              }
            }
          );
        }

        const latest = await roomsCol.findOne({ code });
        return res.status(200).json({ ok: true, room: latest });
      }

      // 3. PILIH KARAKTER HEWAN
      if (action === 'select_char') {
        const room = await roomsCol.findOne({ code });
        if (!room) return res.status(404).json({ ok: false, error: 'Room tidak ditemukan' });

        const teammate = room.players.find((p) => p.id !== player.id);
        if (teammate && teammate.charId === charId) {
          return res.status(409).json({
            ok: false,
            error: `Karakter ini sudah dipilih oleh ${teammate.name}! Tidak boleh sama.`
          });
        }

        room.players = room.players.map((p) =>
          p.id === player.id ? { ...p, charId } : p
        );

        await roomsCol.updateOne(
          { code },
          { $set: { players: room.players, updatedAt: new Date() } }
        );

        return res.status(200).json({ ok: true, room });
      }

      // 4. START GAME OLEH HOST
      if (action === 'start') {
        const room = await roomsCol.findOne({ code });
        if (!room) return res.status(404).json({ ok: false, error: 'Room tidak ditemukan' });
        if (room.hostId !== player.id) {
          return res.status(403).json({ ok: false, error: 'Hanya Host pembuat room yang bisa memulai!' });
        }
        if (room.players.length < 2) {
          return res.status(400).json({ ok: false, error: 'Tunggu 1 pemain lagi bergabung sebelum mulai!' });
        }

        const heartbeats = {};
        room.players.forEach((p) => { heartbeats[p.id] = Date.now(); });

        await roomsCol.updateOne(
          { code },
          {
            $set: {
              started: true,
              abortedBy: null,
              pausedBy: null,
              retryReady: [],
              gameOverReason: null,
              stage: stage || room.stage || 1,
              heartbeats,
              updatedAt: new Date()
            }
          }
        );

        const updatedRoom = await roomsCol.findOne({ code });
        return res.status(200).json({ ok: true, room: updatedRoom });
      }

      // 5. PAUSE / RESUME BERSAMA
      if (action === 'pause') {
        await roomsCol.updateOne(
          { code },
          { $set: { pausedBy: pausedBy || null, updatedAt: new Date() } }
        );
        const latest = await roomsCol.findOne({ code });
        return res.status(200).json({ ok: true, room: latest });
      }

      // 6. GAME OVER & VOTING MULAI ULANG (HARUS 2 PEMAIN SIAP)
      if (action === 'gameover') {
        await roomsCol.updateOne(
          { code },
          {
            $set: {
              gameOverReason: req.body.reason || 'Kalian jatuh bersama!',
              pausedBy: null,
              updatedAt: new Date()
            }
          }
        );
        const latest = await roomsCol.findOne({ code });
        return res.status(200).json({ ok: true, room: latest });
      }

      if (action === 'retry_ready') {
        const room = await roomsCol.findOne({ code });
        if (!room) return res.status(404).json({ ok: false });

        const currentReady = new Set(room.retryReady || []);
        currentReady.add(player.id);
        const readyArr = Array.from(currentReady);

        if (readyArr.length >= room.players.length) {
          await roomsCol.updateOne(
            { code },
            {
              $set: {
                retryReady: [],
                gameOverReason: null,
                pausedBy: null,
                positions: {},
                updatedAt: new Date()
              }
            }
          );
        } else {
          await roomsCol.updateOne(
            { code },
            { $set: { retryReady: readyArr, updatedAt: new Date() } }
          );
        }

        const latest = await roomsCol.findOne({ code });
        return res.status(200).json({ ok: true, room: latest });
      }

      // 7. PEMAIN KELUAR GAME / LOBBY (AKHIRI GAME UNTUK SEMUA)
      if (action === 'leave') {
        const room = await roomsCol.findOne({ code });
        if (room) {
          const leaver = room.players.find((p) => p.id === player.id);
          await roomsCol.updateOne(
            { code },
            {
              $set: {
                abortedBy: leaver ? leaver.name : 'Rekan tim',
                started: false,
                updatedAt: new Date()
              }
            }
          );
        }
        return res.status(200).json({ ok: true });
      }

      // 8. SYNC POSISI, HEARTBEAT & CEK DISCONNECT
      if (action === 'sync') {
        const room = await roomsCol.findOne({ code });
        if (!room) return res.status(404).json({ ok: false, abortedBy: 'Room telah ditutup' });

        const now = Date.now();
        const teammate = room.players.find((p) => p.id !== player.id);
        if (teammate && room.started && !room.abortedBy) {
          const mateLastSeen = room.heartbeats?.[teammate.id] || now;
          if (now - mateLastSeen > 6000) {
            await roomsCol.updateOne(
              { code },
              { $set: { abortedBy: `${teammate.name} (terputus)`, started: false } }
            );
            const abortedRoom = await roomsCol.findOne({ code });
            return res.status(200).json({ ok: true, room: abortedRoom });
          }
        }

        const updateFields = {
          updatedAt: new Date(),
          [`heartbeats.${player.id}`]: now
        };

        if (stateSync && !room.pausedBy && !room.gameOverReason) {
          updateFields[`positions.${player.id}`] = stateSync;
          if (stateSync.stage && stateSync.stage > (room.stage || 1)) {
            updateFields.stage = stateSync.stage;
          }
        }

        await roomsCol.updateOne({ code }, { $set: updateFields });
        const latest = await roomsCol.findOne({ code });
        return res.status(200).json({ ok: true, room: latest });
      }
    }

    return res.status(400).json({ ok: false, error: 'Invalid request' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Server error', detail: err.message });
  }
}
