import { getDatabase, nowIso } from './db';
import type { Article, ChannelProfile, SyncState, Video, VideoSource } from './types';

type VideoRow = Omit<Video, 'youtubeId' | 'publishedYoutubeId'> & {
  youtube_id: string | null;
  published_youtube_id: string | null;
  thumbnail_url: string | null;
  thumbnail_media_id: string | null;
  media_id: string | null;
  published_at: string;
  duration_seconds: number | null;
  view_count: number | null;
  like_count: number | null;
  comment_count: number | null;
  privacy_status: string | null;
  youtube_upload_status: Video['youtubeUploadStatus'];
  youtube_upload_error: string | null;
  created_at: string;
  updated_at: string;
  last_synced_at: string | null;
};

function mapVideo(row: VideoRow): Video {
  return {
    id: row.id,
    youtubeId: row.youtube_id,
    publishedYoutubeId: row.published_youtube_id,
    source: row.source,
    title: row.title,
    description: row.description,
    thumbnailUrl: row.thumbnail_url,
    thumbnailMediaId: row.thumbnail_media_id,
    mediaId: row.media_id,
    publishedAt: row.published_at,
    durationSeconds: row.duration_seconds,
    viewCount: row.view_count,
    likeCount: row.like_count,
    commentCount: row.comment_count,
    status: row.status,
    privacyStatus: row.privacy_status,
    youtubeUploadStatus: row.youtube_upload_status,
    youtubeUploadError: row.youtube_upload_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastSyncedAt: row.last_synced_at,
  };
}

export interface ListVideosOptions {
  search?: string;
  source?: 'all' | VideoSource;
  status?: 'all' | 'draft' | 'published';
  page?: number;
  pageSize?: number;
}

export function listVideos(options: ListVideosOptions = {}) {
  const page = Math.max(1, Math.floor(options.page || 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(options.pageSize || 12)));
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (options.status && options.status !== 'all') {
    clauses.push('status = ?');
    params.push(options.status);
  } else if (!options.status) {
    clauses.push("status = 'published'");
  }

  if (options.source && options.source !== 'all') {
    clauses.push('source = ?');
    params.push(options.source);
  }

  if (options.search?.trim()) {
    clauses.push('(title LIKE ? OR description LIKE ?)');
    const term = `%${options.search.trim().slice(0, 120)}%`;
    params.push(term, term);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const database = getDatabase();
  const total = (
    database.prepare(`SELECT COUNT(*) AS count FROM videos ${where}`).get(...params) as { count: number }
  ).count;
  const rows = database
    .prepare(
      `SELECT * FROM videos ${where} ORDER BY published_at DESC, created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, (page - 1) * pageSize) as unknown as VideoRow[];

  return {
    items: rows.map(mapVideo),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export function getVideo(id: string, includeDrafts = false) {
  const row = getDatabase()
    .prepare(
      `SELECT * FROM videos WHERE id = ? ${includeDrafts ? '' : "AND status = 'published'"}`,
    )
    .get(id) as unknown as VideoRow | undefined;
  return row ? mapVideo(row) : null;
}

export function upsertYoutubeVideo(video: Omit<Video, 'id' | 'createdAt' | 'updatedAt' | 'publishedYoutubeId'>) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(video.youtubeId || '')) {
    throw new Error('YouTube returned an invalid video ID.');
  }

  const database = getDatabase();
  const id = `yt:${video.youtubeId}`;
  const existing = database.prepare('SELECT id FROM videos WHERE youtube_id = ?').get(video.youtubeId);
  const timestamp = nowIso();

  database
    .prepare(
      `INSERT INTO videos (
        id, youtube_id, source, title, description, thumbnail_url, published_at,
        duration_seconds, view_count, like_count, comment_count, status,
        privacy_status, youtube_upload_status, youtube_upload_error,
        created_at, updated_at, last_synced_at
      ) VALUES (?, ?, 'youtube', ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, 'not_requested', NULL, ?, ?, ?)
      ON CONFLICT(youtube_id) DO UPDATE SET
        title = excluded.title,
        description = excluded.description,
        thumbnail_url = excluded.thumbnail_url,
        published_at = excluded.published_at,
        duration_seconds = excluded.duration_seconds,
        view_count = excluded.view_count,
        like_count = excluded.like_count,
        comment_count = excluded.comment_count,
        privacy_status = excluded.privacy_status,
        updated_at = excluded.updated_at,
        last_synced_at = excluded.last_synced_at`,
    )
    .run(
      id,
      video.youtubeId,
      video.title,
      video.description,
      video.thumbnailUrl,
      video.publishedAt,
      video.durationSeconds,
      video.viewCount,
      video.likeCount,
      video.commentCount,
      video.privacyStatus,
      timestamp,
      timestamp,
      timestamp,
    );

  return existing ? ('updated' as const) : ('added' as const);
}

export function createLocalVideo(input: {
  title: string;
  description: string;
  mediaId: string;
  thumbnailMediaId: string | null;
  published: boolean;
  youtubeUploadRequested: boolean;
}) {
  const id = crypto.randomUUID();
  const timestamp = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO videos (
        id, source, title, description, thumbnail_media_id, media_id, published_at,
        status, youtube_upload_status, youtube_upload_error, created_at, updated_at
      ) VALUES (?, 'local', ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    )
    .run(
      id,
      input.title,
      input.description,
      input.thumbnailMediaId,
      input.mediaId,
      timestamp,
      input.published ? 'published' : 'draft',
      input.youtubeUploadRequested ? 'pending' : 'not_requested',
      timestamp,
      timestamp,
    );
  return id;
}

export function updateVideo(
  id: string,
  values: Partial<
    Pick<
      Video,
      | 'title'
      | 'description'
      | 'status'
      | 'privacyStatus'
      | 'publishedYoutubeId'
      | 'youtubeUploadStatus'
      | 'youtubeUploadError'
    >
  >,
) {
  const allowed = [
    'title',
    'description',
    'status',
    'privacyStatus',
    'publishedYoutubeId',
    'youtubeUploadStatus',
    'youtubeUploadError',
  ] as const;
  const updates: string[] = [];
  const params: (string | null)[] = [];

  for (const key of allowed) {
    if (values[key] !== undefined) {
      updates.push(`${key} = ?`);
      params.push(values[key] as string | null);
    }
  }

  if (!updates.length) return;
  updates.push('updated_at = ?');
  params.push(nowIso(), id);
  getDatabase().prepare(`UPDATE videos SET ${updates.join(', ')} WHERE id = ?`).run(...params);
}

export function deleteVideo(id: string) {
  getDatabase().prepare('DELETE FROM videos WHERE id = ?').run(id);
}

export function getChannelProfile(): ChannelProfile | null {
  const row = getDatabase().prepare('SELECT * FROM channel_profile WHERE id = 1').get() as
    | (Omit<
        ChannelProfile,
        | 'channelId'
        | 'avatarUrl'
        | 'bannerUrl'
        | 'subscriberCount'
        | 'viewCount'
        | 'videoCount'
        | 'verifiedAt'
        | 'updatedAt'
      > & {
        channel_id: string;
        avatar_url: string | null;
        banner_url: string | null;
        subscriber_count: number | null;
        view_count: number | null;
        video_count: number | null;
        verified_at: string;
        updated_at: string;
      })
    | undefined;

  if (!row) return null;
  return {
    channelId: row.channel_id,
    title: row.title,
    handle: row.handle,
    description: row.description,
    avatarUrl: row.avatar_url,
    bannerUrl: row.banner_url,
    subscriberCount: row.subscriber_count,
    viewCount: row.view_count,
    videoCount: row.video_count,
    verifiedAt: row.verified_at,
    updatedAt: row.updated_at,
  };
}

export function saveChannelProfile(profile: Omit<ChannelProfile, 'verifiedAt' | 'updatedAt'>) {
  const timestamp = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO channel_profile (
        id, channel_id, title, handle, description, avatar_url, banner_url,
        subscriber_count, view_count, video_count, verified_at, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        channel_id = excluded.channel_id,
        title = excluded.title,
        handle = excluded.handle,
        description = excluded.description,
        avatar_url = excluded.avatar_url,
        banner_url = excluded.banner_url,
        subscriber_count = excluded.subscriber_count,
        view_count = excluded.view_count,
        video_count = excluded.video_count,
        verified_at = excluded.verified_at,
        updated_at = excluded.updated_at`,
    )
    .run(
      profile.channelId,
      profile.title,
      profile.handle,
      profile.description,
      profile.avatarUrl,
      profile.bannerUrl,
      profile.subscriberCount,
      profile.viewCount,
      profile.videoCount,
      timestamp,
      timestamp,
    );
}

export function getSyncState(): SyncState {
  const row = getDatabase().prepare('SELECT * FROM youtube_sync_state WHERE id = 1').get() as
    | (Omit<
        SyncState,
        | 'mode'
        | 'lastAttemptAt'
        | 'lastSuccessAt'
        | 'lastError'
        | 'videosAdded'
        | 'videosUpdated'
        | 'totalVideos'
        | 'startedAt'
        | 'finishedAt'
      > & {
        mode: SyncState['mode'];
        last_attempt_at: string | null;
        last_success_at: string | null;
        last_error: string | null;
        videos_added: number;
        videos_updated: number;
        total_videos: number;
        started_at: string | null;
        finished_at: string | null;
      })
    | undefined;

  if (!row) {
    return {
      status: 'idle',
      mode: null,
      lastAttemptAt: null,
      lastSuccessAt: null,
      lastError: null,
      videosAdded: 0,
      videosUpdated: 0,
      totalVideos: 0,
      startedAt: null,
      finishedAt: null,
    };
  }

  return {
    status: row.status,
    mode: row.mode,
    lastAttemptAt: row.last_attempt_at,
    lastSuccessAt: row.last_success_at,
    lastError: row.last_error,
    videosAdded: row.videos_added,
    videosUpdated: row.videos_updated,
    totalVideos: row.total_videos,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

export function updateSyncState(values: Partial<SyncState>) {
  const allowed = [
    'status',
    'mode',
    'lastAttemptAt',
    'lastSuccessAt',
    'lastError',
    'videosAdded',
    'videosUpdated',
    'totalVideos',
    'startedAt',
    'finishedAt',
  ] as const;
  const columns: Record<(typeof allowed)[number], string> = {
    status: 'status',
    mode: 'mode',
    lastAttemptAt: 'last_attempt_at',
    lastSuccessAt: 'last_success_at',
    lastError: 'last_error',
    videosAdded: 'videos_added',
    videosUpdated: 'videos_updated',
    totalVideos: 'total_videos',
    startedAt: 'started_at',
    finishedAt: 'finished_at',
  };
  const updates: string[] = [];
  const params: (string | number | null)[] = [];

  for (const key of allowed) {
    if (values[key] !== undefined) {
      updates.push(`${columns[key]} = ?`);
      params.push(values[key] as string | number | null);
    }
  }

  if (updates.length) {
    getDatabase().prepare(`UPDATE youtube_sync_state SET ${updates.join(', ')} WHERE id = 1`).run(...params);
  }
}

export function slugify(value: string) {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || `post-${Date.now()}`;
}

type ArticleRow = Omit<Article, 'coverImageUrl' | 'publishedAt' | 'createdAt' | 'updatedAt'> & {
  cover_image_url: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

function mapArticle(row: ArticleRow): Article {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    content: row.content,
    coverImageUrl: row.cover_image_url,
    status: row.status,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listArticles(options: {
  status?: 'all' | 'draft' | 'published';
  page?: number;
  pageSize?: number;
} = {}) {
  const page = Math.max(1, options.page || 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize || 12));
  const where = options.status && options.status !== 'all' ? 'WHERE status = ?' : "WHERE status = 'published'";
  const params: string[] = options.status && options.status !== 'all' ? [options.status] : [];
  const database = getDatabase();
  const total = (
    database.prepare(`SELECT COUNT(*) AS count FROM articles ${where}`).get(...params) as { count: number }
  ).count;
  const rows = database
    .prepare(`SELECT * FROM articles ${where} ORDER BY COALESCE(published_at, created_at) DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, (page - 1) * pageSize) as unknown as ArticleRow[];
  return {
    items: rows.map(mapArticle),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export function getArticleBySlug(slug: string, includeDrafts = false) {
  const row = getDatabase()
    .prepare(`SELECT * FROM articles WHERE slug = ? ${includeDrafts ? '' : "AND status = 'published'"}`)
    .get(slug) as unknown as ArticleRow | undefined;
  return row ? mapArticle(row) : null;
}

export function getArticleById(id: string) {
  const row = getDatabase().prepare('SELECT * FROM articles WHERE id = ?').get(id) as unknown as
    | ArticleRow
    | undefined;
  return row ? mapArticle(row) : null;
}

export function saveArticle(input: {
  id?: string;
  slug?: string;
  title: string;
  excerpt: string;
  content: string;
  coverImageUrl: string | null;
  published: boolean;
}) {
  const timestamp = nowIso();
  const id = input.id || crypto.randomUUID();
  let slug = input.slug ? slugify(input.slug) : slugify(input.title);

  if (!input.id) {
    const existing = getDatabase().prepare('SELECT id FROM articles WHERE slug = ?').get(slug);
    if (existing) slug = `${slug}-${crypto.randomUUID().slice(0, 8)}`;
  }

  if (input.id) {
    const existing = getDatabase()
      .prepare('SELECT published_at FROM articles WHERE id = ?')
      .get(input.id) as { published_at: string | null } | undefined;
    const publishedAt = input.published ? existing?.published_at || timestamp : null;
    getDatabase()
      .prepare(
        `UPDATE articles SET slug = ?, title = ?, excerpt = ?, content = ?, cover_image_url = ?,
          status = ?, published_at = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        slug,
        input.title,
        input.excerpt,
        input.content,
        input.coverImageUrl,
        input.published ? 'published' : 'draft',
        publishedAt,
        timestamp,
        input.id,
      );
  } else {
    getDatabase()
      .prepare(
        `INSERT INTO articles (
          id, slug, title, excerpt, content, cover_image_url, status, published_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        slug,
        input.title,
        input.excerpt,
        input.content,
        input.coverImageUrl,
        input.published ? 'published' : 'draft',
        input.published ? timestamp : null,
        timestamp,
        timestamp,
      );
  }
  return id;
}

export function deleteArticle(id: string) {
  getDatabase().prepare('DELETE FROM articles WHERE id = ?').run(id);
}

export function dashboardCounts() {
  const database = getDatabase();
  const videoCount = (
    database.prepare('SELECT COUNT(*) AS count FROM videos').get() as { count: number }
  ).count;
  const youtubeCount = (
    database.prepare("SELECT COUNT(*) AS count FROM videos WHERE source = 'youtube'").get() as { count: number }
  ).count;
  const articleCount = (
    database.prepare('SELECT COUNT(*) AS count FROM articles').get() as { count: number }
  ).count;
  const draftCount = (
    database.prepare("SELECT COUNT(*) AS count FROM articles WHERE status = 'draft'").get() as { count: number }
  ).count;
  return { videoCount, youtubeCount, articleCount, draftCount };
}
