import { kv } from '@vercel/kv';

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export default async function handler(req, res) {
  const { method } = req;

  try {
    if (method === 'GET') {
      const { code } = req.query;
      if (!code) return res.status(400).json({ error: 'Kode room wajib diisi' });

      const room = await kv.get(`room:${code.toUpperCase()}`);
      if (!room) return res.status(404).json({ error: 'Room tidak ditemukan atau sudah berakhir' });

      return res.status(200).json({ room });
    }

    if (method === 'POST') {
      const { action, code, playerId, playerName, character, state } = req.body;

      if (action === 'create') {
        const roomCode = generateRoomCode();
        const newRoom = {
          code: roomCode,
          hostId: playerId,
          status: 'lobby',
          stage: 1,
          players: [
            {
              id: playerId,
              name: playerName,
              character: character || 'cat',
              x: 80,
              y: 250,
              vx: 0,
              vy: 0
            }
          ]
        };

        await kv.set(`room:${roomCode}`, newRoom, { ex: 7200 });
        return res.status(200).json({ room: newRoom });
      }

      if (action === 'join') {
        const cleanCode = (code || '').toUpperCase().trim();
        const room = await kv.get(`room:${cleanCode}`);
        if (!room) return res.status(404).json({ error: 'Kode room tidak valid!' });

        const existingIndex = room.players.findIndex((p) => p.id === playerId);
        if (existingIndex === -1) {
          if (room.players.length >= 2) {
            return res.status(403).json({ error: 'Room sudah penuh (maksimal 2 pemain)!' });
          }

          const takenChar = room.players[0]?.character;
          const defaultChars = ['cat', 'dog', 'frog', 'panda', 'fox', 'penguin'];
          const availableChar = defaultChars.find((c) => c !== takenChar) || 'dog';

          room.players.push({
            id: playerId,
            name: playerName,
            character: availableChar,
            x: 130,
            y: 250,
            vx: 0,
            vy: 0
          });
        }

        await kv.set(`room:${cleanCode}`, room, { ex: 7200 });
        return res.status(200).json({ room });
      }

      if (action === 'select_character') {
        const room = await kv.get(`room:${code}`);
        if (!room) return res.status(404).json({ error: 'Room tidak ditemukan' });

        const teammate = room.players.find((p) => p.id !== playerId);
        if (teammate && teammate.character === character) {
          return res.status(409).json({ error: 'Karakter ini sudah dipakai teman setimmu!' });
        }

        const me = room.players.find((p) => p.id === playerId);
        if (me) me.character = character;

        await kv.set(`room:${code}`, room, { ex: 7200 });
        return res.status(200).json({ room });
      }

      if (action === 'start') {
        const room = await kv.get(`room:${code}`);
        if (!room) return res.status(404).json({ error: 'Room tidak ditemukan' });
        if (room.hostId !== playerId) {
          return res.status(403).json({ error: 'Hanya pembuat room yang bisa menekan Start!' });
        }
        if (room.players.length < 2) {
          return res.status(400).json({ error: 'Tunggu 1 pemain lagi masuk ke room!' });
        }

        room.status = 'playing';
        await kv.set(`room:${code}`, room, { ex: 7200 });
        return res.status(200).json({ room });
      }

      if (action === 'sync') {
        const room = await kv.get(`room:${code}`);
        if (!room) return res.status(404).json({ error: 'Room tidak ditemukan' });

        const me = room.players.find((p) => p.id === playerId);
        if (me && state) {
          me.x = state.x;
          me.y = state.y;
          me.vx = state.vx;
          me.vy = state.vy;
        }
        if (state?.stage && state.stage > room.stage) {
          room.stage = state.stage;
        }

        await kv.set(`room:${code}`, room, { ex: 7200 });
        return res.status(200).json({ room });
      }
    }

    return res.status(405).json({ error: 'Method tidak didukung' });
  } catch (err) {
    return res.status(500).json({ error: 'Server error', detail: err.message });
  }
}
