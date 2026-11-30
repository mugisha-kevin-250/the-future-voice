import { config } from 'dotenv';
import { DatabaseSync } from 'node:sqlite';
import { createReadStream } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { GridFSBucket, MongoClient, ObjectId } from 'mongodb';

config();

type SqlRow = Record<string, unknown>;

function value(row: SqlRow, key: string) {
  const result = row[key];
  return result === undefined || result === null ? null : result;
}

function textValue(row: SqlRow, key: string) {
  const result = value(row, key);
  return result === null ? null : String(result);
}

function numberValue(row: SqlRow, key: string) {
  const result = value(row, key);
  if (result === null) return null;
  const parsed = Number(result);
  return Number.isFinite(parsed) ? parsed : null;
}

function readRows(database: DatabaseSync, table: string): SqlRow[] {
  try {
    return database.prepare('SELECT * FROM ' + table).all() as SqlRow[];
  } catch (error) {
    if (error instanceof Error && error.message.includes('no such table')) return [];
    throw error;
  }
}

async function firstExistingPath(candidates: string[]) {
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

async function main() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('Set MONGODB_URI before running this migration.');

  const requestedDatabasePath =
    process.argv[2] || process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'thefuturevoice.db');
  if (requestedDatabasePath === ':memory:') {
    throw new Error('A file-backed legacy SQLite database is required; :memory: cannot be migrated.');
  }

  const sqlitePath = path.resolve(requestedDatabasePath);
  const legacyUploadDirectory = path.resolve(
    process.env.LEGACY_UPLOAD_DIR || process.env.UPLOAD_DIR || path.join(process.cwd(), 'data', 'uploads'),
  );
  const mediaLimit = Math.max(
    25,
    Number(process.env.MAX_MEDIA_STORAGE_MB || '350'),
  ) * 1024 * 1024;

  await access(sqlitePath);
  const sqlite = new DatabaseSync(sqlitePath);
  const client = new MongoClient(uri, {
    appName: 'TheFutureVoiceSQLiteMigration',
    serverSelectionTimeoutMS: 15_000,
    maxPoolSize: 5,
  });

  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB_NAME?.trim() || 'the_future_voice');
    await db.command({ ping: 1 });

    await Promise.all([
      db.collection('videos').createIndex(
        { youtubeId: 1 },
        { unique: true, partialFilterExpression: { youtubeId: { $type: 'string' } } },
      ),
      db.collection('videos').createIndex({ status: 1, publishedAt: -1 }),
      db.collection('videos').createIndex({ source: 1, publishedAt: -1 }),
      db.collection('articles').createIndex({ slug: 1 }, { unique: true }),
      db.collection('articles').createIndex({ status: 1, publishedAt: -1 }),
      db.collection('media_assets').createIndex({ sourceSqliteId: 1 }, { unique: true, sparse: true }),
    ]);

    const legacyMedia = readRows(sqlite, 'media_assets');
    const mediaCollection = db.collection<{
      _id: string;
      id: string;
      sourceSqliteId?: string;
      sizeBytes?: number;
      kind: 'video' | 'image';
      originalName: string;
      mimeType: string;
      storedPath: string;
      createdAt: string;
    }>('media_assets');
    const bucket = new GridFSBucket(db, { bucketName: 'media' });
    const mediaIdMap = new Map<string, string>();
    const existingMedia = await mediaCollection
      .aggregate<{ totalBytes: number }>([
        { $group: { _id: null, totalBytes: { $sum: '$sizeBytes' } } },
      ])
      .toArray();
    let storedMediaBytes = existingMedia[0]?.totalBytes || 0;

    for (const row of legacyMedia) {
      const oldId = textValue(row, 'id');
      const oldPath = textValue(row, 'stored_path');
      if (!oldId || !oldPath) throw new Error('A legacy media record is missing its ID or file path.');

      const alreadyMigrated = await mediaCollection.findOne({ sourceSqliteId: oldId });
      if (alreadyMigrated) {
        mediaIdMap.set(oldId, String(alreadyMigrated.id));
        continue;
      }

      const filePath = await firstExistingPath([
        oldPath,
        path.join(legacyUploadDirectory, path.basename(oldPath)),
      ]);
      if (!filePath) {
        throw new Error(
          'Cannot find the old media file "' +
            path.basename(oldPath) +
            '". Copy the old uploads folder locally and set LEGACY_UPLOAD_DIR before retrying.',
        );
      }

      const fileStat = await stat(filePath);
      const sizeBytes = numberValue(row, 'size_bytes') ?? fileStat.size;
      if (storedMediaBytes + sizeBytes > mediaLimit) {
        throw new Error(
          'The migrated media would exceed MAX_MEDIA_STORAGE_MB. Increase the limit only if your Atlas cluster has enough free storage, or migrate fewer/larger media files separately.',
        );
      }

      const newObjectId = new ObjectId();
      const originalName = textValue(row, 'original_name') || path.basename(filePath);
      const mimeType = textValue(row, 'mime_type') || 'application/octet-stream';
      const kind = textValue(row, 'kind') === 'video' ? 'video' : 'image';
      const upload = bucket.openUploadStream(originalName, {
        id: newObjectId,
        metadata: { kind, mimeType, sourceSqliteId: oldId },
      });

      await pipeline(createReadStream(filePath), upload);

      const newId = newObjectId.toHexString();
      await mediaCollection.insertOne({
        _id: newId,
        id: newId,
        sourceSqliteId: oldId,
        kind,
        originalName,
        mimeType,
        sizeBytes,
        storedPath: 'gridfs:' + newId,
        createdAt: textValue(row, 'created_at') || new Date().toISOString(),
      });

      mediaIdMap.set(oldId, newId);
      storedMediaBytes += sizeBytes;
      console.log('Migrated media ' + originalName + ' (' + sizeBytes + ' bytes).');
    }

    const legacyVideos = readRows(sqlite, 'videos');
    const videos = db.collection('videos');
    for (const row of legacyVideos) {
      const id = textValue(row, 'id');
      if (!id) continue;

      const oldMediaId = textValue(row, 'media_id');
      const oldThumbnailMediaId = textValue(row, 'thumbnail_media_id');
      if (oldMediaId && !mediaIdMap.has(oldMediaId)) {
        throw new Error('Video ' + id + ' references a media file that was not migrated: ' + oldMediaId);
      }
      if (oldThumbnailMediaId && !mediaIdMap.has(oldThumbnailMediaId)) {
        throw new Error('Video ' + id + ' references a thumbnail that was not migrated: ' + oldThumbnailMediaId);
      }

      const document = {
        _id: id,
        id,
        youtubeId: textValue(row, 'youtube_id'),
        publishedYoutubeId: textValue(row, 'published_youtube_id'),
        source: textValue(row, 'source') === 'local' ? 'local' : 'youtube',
        title: textValue(row, 'title') || 'Untitled video',
        description: textValue(row, 'description') || '',
        thumbnailUrl: textValue(row, 'thumbnail_url'),
        thumbnailMediaId: oldThumbnailMediaId ? mediaIdMap.get(oldThumbnailMediaId) || null : null,
        mediaId: oldMediaId ? mediaIdMap.get(oldMediaId) || null : null,
        publishedAt: textValue(row, 'published_at') || new Date().toISOString(),
        durationSeconds: numberValue(row, 'duration_seconds'),
        viewCount: numberValue(row, 'view_count'),
        likeCount: numberValue(row, 'like_count'),
        commentCount: numberValue(row, 'comment_count'),
        status: textValue(row, 'status') === 'draft' ? 'draft' : 'published',
        privacyStatus: textValue(row, 'privacy_status'),
        youtubeUploadStatus: textValue(row, 'youtube_upload_status') || 'not_requested',
        youtubeUploadError: textValue(row, 'youtube_upload_error'),
        createdAt: textValue(row, 'created_at') || new Date().toISOString(),
        updatedAt: textValue(row, 'updated_at') || new Date().toISOString(),
        lastSyncedAt: textValue(row, 'last_synced_at'),
      };
      await videos.replaceOne({ id }, document, { upsert: true });
    }

    const legacyArticles = readRows(sqlite, 'articles');
    const articles = db.collection('articles');
    for (const row of legacyArticles) {
      const id = textValue(row, 'id');
      const slug = textValue(row, 'slug');
      if (!id || !slug) continue;
      const document = {
        _id: id,
        id,
        slug,
        title: textValue(row, 'title') || 'Untitled article',
        excerpt: textValue(row, 'excerpt') || '',
        content: textValue(row, 'content') || '',
        coverImageUrl: textValue(row, 'cover_image_url'),
        status: textValue(row, 'status') === 'published' ? 'published' : 'draft',
        publishedAt: textValue(row, 'published_at'),
        createdAt: textValue(row, 'created_at') || new Date().toISOString(),
        updatedAt: textValue(row, 'updated_at') || new Date().toISOString(),
      };
      await articles.replaceOne({ id }, document, { upsert: true });
    }

    const profile = readRows(sqlite, 'channel_profile')[0];
    if (profile) {
      await db.collection<{ _id: string } & Record<string, unknown>>('channel_profile').replaceOne(
        { _id: 'primary' },
        {
          _id: 'primary',
          channelId: textValue(profile, 'channel_id') || '',
          title: textValue(profile, 'title') || 'THE FUTURE VOICE ONLINE TV',
          handle: textValue(profile, 'handle') || 'thefuturevoiceonlinetv',
          description: textValue(profile, 'description'),
          avatarUrl: textValue(profile, 'avatar_url'),
          bannerUrl: textValue(profile, 'banner_url'),
          subscriberCount: numberValue(profile, 'subscriber_count'),
          viewCount: numberValue(profile, 'view_count'),
          videoCount: numberValue(profile, 'video_count'),
          verifiedAt: textValue(profile, 'verified_at') || new Date().toISOString(),
          updatedAt: textValue(profile, 'updated_at') || new Date().toISOString(),
        },
        { upsert: true },
      );
    }

    const sync = readRows(sqlite, 'youtube_sync_state')[0];
    if (sync) {
      await db.collection<{ _id: string } & Record<string, unknown>>('youtube_sync_state').replaceOne(
        { _id: 'primary' },
        {
          _id: 'primary',
          status: textValue(sync, 'status') || 'idle',
          mode: textValue(sync, 'mode'),
          lastAttemptAt: textValue(sync, 'last_attempt_at'),
          lastSuccessAt: textValue(sync, 'last_success_at'),
          lastError: textValue(sync, 'last_error'),
          videosAdded: numberValue(sync, 'videos_added') || 0,
          videosUpdated: numberValue(sync, 'videos_updated') || 0,
          totalVideos: numberValue(sync, 'total_videos') || 0,
          startedAt: textValue(sync, 'started_at'),
          finishedAt: textValue(sync, 'finished_at'),
        },
        { upsert: true },
      );
    }

    console.log('');
    console.log('SQLite migration completed.');
    console.log('Media assets: ' + legacyMedia.length);
    console.log('Videos: ' + legacyVideos.length);
    console.log('Articles: ' + legacyArticles.length);
    console.log('Media stored in GridFS: ' + storedMediaBytes + ' bytes');
    console.log('The SQLite source and original upload files were left untouched.');
  } finally {
    sqlite.close();
    await client.close();
  }
}

main().catch((error) => {
  console.error('SQLite to MongoDB migration failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
