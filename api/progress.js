import { getDb } from '../lib/mongodb.js';

export default async function handler(req, res) {
  try {
    const db = await getDb();
    const progressCol = db.collection('progress');

    if (req.method === 'GET') {
      const { playerId } = req.query;
      if (!playerId) return res.status(400).json({ ok: false });
      const doc = await progressCol.findOne({ playerId });
      return res.status(200).json({ ok: true, unlockedSetpoint: doc?.unlockedSetpoint || 1 });
    }

    if (req.method === 'POST') {
      const { playerId, unlockedSetpoint } = req.body || {};
      if (!playerId) return res.status(400).json({ ok: false });

      const cleanStage = Math.min(100, Math.max(1, Number(unlockedSetpoint) || 1));
      await progressCol.updateOne(
        { playerId },
        {
          $max: { unlockedSetpoint: cleanStage },
          $set: { updatedAt: new Date() }
        },
        { upsert: true }
      );

      return res.status(200).json({ ok: true, unlockedSetpoint: cleanStage });
    }

    return res.status(405).json({ ok: false, error: 'Method tidak diizinkan' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
