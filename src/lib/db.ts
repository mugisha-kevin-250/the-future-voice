import { mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { databasePath } from './env';

const globalForDatabase = globalThis as unknown as {
  __theFutureVoiceDatabase?: DatabaseSync;
};

function initialize(database: DatabaseSync) {
  database.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 10000;

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('video', 'image')),
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      stored_path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS videos (
      id TEXT PRIMARY KEY,
      youtube_id TEXT UNIQUE,
      published_youtube_id TEXT UNIQUE,
      source TEXT NOT NULL CHECK (source IN ('youtube', 'local')),
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      thumbnail_url TEXT,
      thumbnail_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
      media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
      published_at TEXT NOT NULL,
      duration_seconds INTEGER,
      view_count INTEGER,
      like_count INTEGER,
      comment_count INTEGER,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
      privacy_status TEXT,
      youtube_upload_status TEXT CHECK (youtube_upload_status IN ('not_requested', 'pending', 'uploaded', 'error')),
      youtube_upload_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_synced_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_videos_published ON videos(status, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_videos_source ON videos(source, published_at DESC);

    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      cover_image_url TEXT,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
      published_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(status, published_at DESC);

    CREATE TABLE IF NOT EXISTS channel_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      channel_id TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      handle TEXT NOT NULL,
      description TEXT,
      avatar_url TEXT,
      banner_url TEXT,
      subscriber_count INTEGER,
      view_count INTEGER,
      video_count INTEGER,
      verified_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS youtube_sync_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'success', 'error')),
      mode TEXT CHECK (mode IN ('recent', 'full')),
      last_attempt_at TEXT,
      last_success_at TEXT,
      last_error TEXT,
      videos_added INTEGER NOT NULL DEFAULT 0,
      videos_updated INTEGER NOT NULL DEFAULT 0,
      total_videos INTEGER NOT NULL DEFAULT 0,
      started_at TEXT,
      finished_at TEXT
    );

    INSERT OR IGNORE INTO youtube_sync_state (id) VALUES (1);
  `);

  const videoColumns = database.prepare('PRAGMA table_info(videos)').all() as { name: string }[];
  if (!videoColumns.some((column) => column.name === 'published_youtube_id')) {
    database.exec('ALTER TABLE videos ADD COLUMN published_youtube_id TEXT UNIQUE');
  }
}

export function getDatabase() {
  if (globalForDatabase.__theFutureVoiceDatabase) {
    return globalForDatabase.__theFutureVoiceDatabase;
  }

  const resolvedPath = databasePath();
  if (resolvedPath !== ':memory:') {
    const directory = path.dirname(resolvedPath);
    try {
      // Render creates and mounts /var/data when a persistent disk is attached.
      // Creating the mount point itself from the app is not permitted.
      try {
        const directoryInfo = statSync(directory);
        if (!directoryInfo.isDirectory()) {
          throw new Error(`Database path parent is not a directory: ${directory}`);
        }
      } catch (statError) {
        if ((statError as NodeJS.ErrnoException).code !== 'ENOENT') throw statError;
        if (directory === '/var/data' || directory.startsWith('/var/data/')) {
          throw new Error(
            'Render persistent storage is not mounted at /var/data. In the Render service, attach the existing persistent disk with mount path /var/data, then redeploy. Do not change DATABASE_PATH to temporary storage.',
            { cause: statError },
          );
        }
        mkdirSync(directory, { recursive: true });
      }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') {
        throw new Error(
          `Cannot write to database directory "${directory}" (${code}). On Render, attach the persistent disk mounted at /var/data and ensure the service user can write to it. Do not move SQLite or uploads to temporary storage, because that risks losing data.`,
          { cause: error },
        );
      }
      throw error;
    }
  }

  const database = new DatabaseSync(resolvedPath);
  initialize(database);
  globalForDatabase.__theFutureVoiceDatabase = database;
  return database;
}

export function nowIso() {
  return new Date().toISOString();
}
