import { kv } from '@vercel/kv';

const ADJECTIVES = ['Nekat', 'Lincah', 'Kocak', 'Santuy', 'Kilat', 'Panik', 'Gesit', 'Ajaib'];
const ANIMALS = ['Kucing', 'Rubah', 'Panda', 'Katak', 'Penguin', 'Shiba', 'Tupai', 'Beruang'];

function generateRandomName() {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const ani = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  const num = Math.floor(100 + Math.random() * 900);
  return `${ani}${adj}${num}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method tidak diizinkan' });
  }

  const { action, playerId, newName, oldName } = req.body;

  try {
    if (action === 'init') {
      let generated = generateRandomName();
      while (await kv.get(`username:${generated.toLowerCase()}`)) {
        generated = generateRandomName();
      }
      await kv.set(`username:${generated.toLowerCase()}`, playerId, { ex: 86400 });
      return res.status(200).json({ name: generated });
    }

    if (action === 'update') {
      const cleanName = (newName || '').trim();
      if (cleanName.length < 3 || cleanName.length > 16) {
        return res.status(400).json({ error: 'Nama harus 3 - 16 karakter.' });
      }

      const key = `username:${cleanName.toLowerCase()}`;
      const existingOwner = await kv.get(key);

      if (existingOwner && existingOwner !== playerId) {
        return res.status(409).json({ error: 'Nama sudah dipakai pemain lain! Pilih nama lain.' });
      }

      if (oldName && oldName.toLowerCase() !== cleanName.toLowerCase()) {
        const oldOwner = await kv.get(`username:${oldName.toLowerCase()}`);
        if (oldOwner === playerId) {
          await kv.del(`username:${oldName.toLowerCase()}`);
        }
      }

      await kv.set(key, playerId, { ex: 86400 });
      return res.status(200).json({ name: cleanName });
    }

    return res.status(400).json({ error: 'Action tidak dikenal' });
  } catch (err) {
    return res.status(500).json({ error: 'Gagal terhubung ke Vercel KV', detail: err.message });
  }
}
