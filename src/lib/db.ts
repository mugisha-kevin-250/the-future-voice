import { MongoClient, type Db } from 'mongodb';

const globalForMongo = globalThis as typeof globalThis & {
  __theFutureVoiceMongoClient?: MongoClient;
  __theFutureVoiceMongoDbPromise?: Promise<Db>;
};

export const configuredDatabaseName = () =>
  process.env.MONGODB_DB_NAME?.trim() || 'kkk-kkk-1';

export async function getDatabase(): Promise<Db> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not configured. Add your MongoDB Atlas connection string in the Render environment variables.',
    );
  }

  if (!globalForMongo.__theFutureVoiceMongoDbPromise) {
    const client =
      globalForMongo.__theFutureVoiceMongoClient ||
      new MongoClient(uri, {
        appName: 'TheFutureVoiceOnlineTV',
        serverSelectionTimeoutMS: 12_000,
        connectTimeoutMS: 12_000,
        maxPoolSize: 10,
        minPoolSize: 0,
      });

    globalForMongo.__theFutureVoiceMongoClient = client;
    globalForMongo.__theFutureVoiceMongoDbPromise = (async () => {
      await client.connect();
      const db = client.db(configuredDatabaseName());
      await db.command({ ping: 1 });

      await Promise.all([
        db.collection('videos').createIndex({ youtubeId: 1 }, { unique: true, partialFilterExpression: { youtubeId: { $type: 'string' } } }),
        db.collection('videos').createIndex({ status: 1, publishedAt: -1 }),
        db.collection('videos').createIndex({ source: 1, publishedAt: -1 }),
        db.collection('articles').createIndex({ slug: 1 }, { unique: true }),
        db.collection('articles').createIndex({ status: 1, publishedAt: -1 }),
        db.collection('media_assets').createIndex({ kind: 1, createdAt: -1 }),
        db.collection('media_assets').createIndex({ sizeBytes: 1 }),
      ]);

      const collections = await db.listCollections({}, { nameOnly: true }).toArray();
      console.info('[database] MongoDB connected successfully.', {
        database: db.databaseName,
        collections: collections.map((collection) => collection.name).sort(),
      });

      return db;
    })().catch((error) => {
      globalForMongo.__theFutureVoiceMongoDbPromise = undefined;
      globalForMongo.__theFutureVoiceMongoClient = undefined;
      console.error(
        '[database] MongoDB connection failed:',
        error instanceof Error ? error.message : 'Unknown database error',
      );
      void client.close().catch(() => undefined);
      throw error;
    });
  }

  return globalForMongo.__theFutureVoiceMongoDbPromise;
}

export function nowIso() {
  return new Date().toISOString();
}
