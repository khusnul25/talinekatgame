import { MongoClient } from 'mongodb';

const uri =
  process.env.TALINEKAT_MONGODB_URI ||
  'mongodb+srv://Vercel-Admin-talinekatdb:H6veuKst3EOqU9gc@talinekatdb.v7wexzl.mongodb.net/?retryWrites=true&w=majority';

const options = {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 10000
};

let client;
let clientPromise;

if (!global._mongoClientPromise) {
  client = new MongoClient(uri, options);
  global._mongoClientPromise = client.connect();
}
clientPromise = global._mongoClientPromise;

export async function getDb() {
  const connectedClient = await clientPromise;
  return connectedClient.db('talinekatdb');
}
