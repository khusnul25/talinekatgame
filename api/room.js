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
      if (!room) return res.status(404).json({ ok: false, error: 'Room tidak ditemukan!' });

      return res.status(200).json({ ok: true, room });
    }

    if (req.method === 'POST') {
      const { action, roomCode, player, charId, stage, stateSync } = req.body || {};
      const code = (roomCode || '').toUpperCase().trim();

      if (action === 'create') {
        const newCode = generateRoomCode();
        const roomData = {
          code: newCode,
          hostId: player.id,
          players: [{ id: player.id, name: player.name, charId: 'cat', isHost: true }],
          started: false,
          stage: stage || 1,
          positions: {},
          updatedAt: new Date()
        };
        await roomsCol.insertOne(roomData);
        return res.status(200).json({ ok: true, room: roomData });
      }

      if (action === 'join') {
        const room = await roomsCol.findOne({ code });
        if (!room) return res.status(404).json({ ok: false, error: 'Room tidak ditemukan!' });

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
            { $set: { players: room.players, updatedAt: new Date() } }
          );
        }

        return res.status(200).json({ ok: true, room });
      }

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

      if (action === 'start') {
        const room = await roomsCol.findOne({ code });
        if (!room) return res.status(404).json({ ok: false, error: 'Room tidak ditemukan' });
        if (room.hostId !== player.id) {
          return res.status(403).json({ ok: false, error: 'Hanya Host pembuat room yang bisa memulai!' });
        }

        await roomsCol.updateOne(
          { code },
          { $set: { started: true, stage: stage || room.stage || 1, updatedAt: new Date() } }
        );

        const updatedRoom = await roomsCol.findOne({ code });
        return res.status(200).json({ ok: true, room: updatedRoom });
      }

      if (action === 'sync') {
        const room = await roomsCol.findOne({ code });
        if (!room) return res.status(404).json({ ok: false });

        const updateFields = { updatedAt: new Date() };
        if (stateSync) {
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
