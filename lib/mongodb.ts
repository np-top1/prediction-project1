import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB ?? "sports-predictions";

let clientPromise: Promise<MongoClient> | undefined;

export async function getDatabase() {
  if (!uri) throw new Error("MONGODB_URI is not configured");
  clientPromise ??= new MongoClient(uri).connect();
  const client = await clientPromise;
  return client.db(dbName);
}

export async function archiveCompletedGames(games: unknown[]) {
  if (!uri || games.length === 0) return;
  const db = await getDatabase();
  await db.collection("games").bulkWrite(
    games.map((game) => {
      const item = game as Record<string, unknown>;
      return {
        updateOne: {
          filter: { eventId: item.id, league: item.league },
          update: { $setOnInsert: { ...item, eventId: item.id, archivedAt: new Date() } },
          upsert: true,
        },
      };
    }),
    { ordered: false },
  );
}