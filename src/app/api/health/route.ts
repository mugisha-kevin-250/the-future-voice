import { getDatabase } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const checkedAt = new Date().toISOString();

  try {
    const db = await getDatabase();
    await db.command({ ping: 1 });

    const collections = (await db.listCollections({}, { nameOnly: true }).toArray())
      .map((collection) => collection.name)
      .sort();

    const expectedCollections = [
      'articles',
      'media',
      'assets',
      'media_assets',
      'videos',
      'youtube_sync_state',
    ];

    return Response.json(
      {
        status: 'ok',
        message: 'MongoDB is connected and responding to ping.',
        database: db.databaseName,
        connection: 'connected',
        checkedAt,
        collectionCount: collections.length,
        collections,
        expectedCollections: expectedCollections.map((name) => ({
          name,
          exists: collections.includes(name),
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    return Response.json(
      {
        status: 'error',
        message: 'MongoDB is not connected. Check the Render MONGODB_URI, MONGODB_DB_NAME, and Atlas Network Access settings.',
        connection: 'disconnected',
        database: process.env.MONGODB_DB_NAME?.trim() || 'kkk-kkk-1',
        checkedAt,
        error: message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, '[redacted MongoDB URI]'),
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
