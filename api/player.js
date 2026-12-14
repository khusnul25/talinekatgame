import { getDb } from '../lib/mongodb.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method tidak diizinkan' });
  }

  try {
    const db = await getDb();
    const playersCol = db.collection('players');

    await playersCol.createIndex({ updatedAt: 1 }, { expireAfterSeconds: 86400 });
    await playersCol.createIndex({ lowerName: 1 }, { unique: true });

    const { action, playerId, newName } = req.body || {};

    if (action === 'init') {
      const prefixes = ['KucingOren', 'ShibaNekat', 'KatakSalto', 'PandaGuling', 'RubahLicin', 'PenguinGas'];
      for (let i = 0; i < 15; i++) {
        const p = prefixes[Math.floor(Math.random() * prefixes.length)];
        const num = Math.floor(100 + Math.random() * 899);
        const candidate = `${p}_${num}`;
        const lowerName = candidate.toLowerCase();

        const exists = await playersCol.findOne({ lowerName });
        if (!exists) {
          await playersCol.updateOne(
            { playerId },
            { $set: { playerId, name: candidate, lowerName, updatedAt: new Date() } },
            { upsert: true }
          );
          return res.status(200).json({ ok: true, name: candidate });
        }
      }
      return res.status(200).json({ ok: true, name: `Pemain_${Math.floor(1000 + Math.random() * 9000)}` });
    }

    if (action === 'update') {
      const clean = (newName || '').trim();
      if (clean.length < 3 || clean.length > 16) {
        return res.status(400).json({ ok: false, error: 'Nama minimal 3 dan maksimal 16 karakter!' });
      }

      const lowerName = clean.toLowerCase();
      const existing = await playersCol.findOne({ lowerName });

      if (existing && existing.playerId !== playerId) {
        return res.status(409).json({
          ok: false,
          error: `Nama "${clean}" sudah dipakai pemain lain! Pilih nama lain.`
        });
      }

      await playersCol.updateOne(
        { playerId },
        { $set: { playerId, name: clean, lowerName, updatedAt: new Date() } },
        { upsert: true }
      );

      return res.status(200).json({ ok: true, name: clean });
    }

    return res.status(400).json({ ok: false, error: 'Action tidak valid' });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ ok: false, error: 'Nama sudah dipakai pemain lain!' });
    }
    return res.status(500).json({ ok: false, error: 'Database MongoDB error', detail: err.message });
  }
}
