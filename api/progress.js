import { kv } from '@vercel/kv';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const { playerId } = req.query;
    const savedStage = (await kv.get(`setpoint:${playerId}`)) || 1;
    return res.status(200).json({ stage: Number(savedStage) });
  }

  if (req.method === 'POST') {
    const { playerId, roomCode, completedStage } = req.body;
    const nextStage = Math.min(100, Math.max(1, Number(completedStage) + 1));

    await kv.set(`setpoint:${playerId}`, nextStage, { ex: 604800 });

    if (roomCode) {
      const room = await kv.get(`room:${roomCode}`);
      if (room) {
        room.stage = nextStage;
        await kv.set(`room:${roomCode}`, room, { ex: 7200 });
      }
    }

    return res.status(200).json({ setpointStage: nextStage });
  }

  return res.status(405).json({ error: 'Method tidak diizinkan' });
}
