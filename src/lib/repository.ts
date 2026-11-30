import { getDatabase, nowIso } from './db';
import type { Article, ChannelProfile, MediaAsset, SyncState, Video, VideoSource } from './types';

type StoredVideo = Video & { _id: string };
type StoredArticle = Article & { _id: string };

export interface ListVideosOptions {
  search?: string;
  source?: 'all' | VideoSource;
  status?: 'all' | 'draft' | 'published';
  page?: number;
  pageSize?: number;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
}

export async function listVideos(options: ListVideosOptions = {}) {
  const page = Math.max(1, Math.floor(options.page || 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(options.pageSize || 12)));
  const filter: Record<string, unknown> = {};

  if (options.status && options.status !== 'all') filter.status = options.status;
  else if (!options.status) filter.status = 'published';
  if (options.source && options.source !== 'all') filter.source = options.source;

  if (options.search?.trim()) {
    const expression = new RegExp(escapeRegex(options.search.trim().slice(0, 120)), 'i');
    filter.$or = [{ title: expression }, { description: expression }];
  }

  const db = await getDatabase();
  const [total, rows] = await Promise.all([
    db.collection<StoredVideo>('videos').countDocuments(filter),
    db
      .collection<StoredVideo>('videos')
      .find(filter)
      .sort({ publishedAt: -1, createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
  ]);

  return {
    items: rows.map(({ _id, ...video }) => video),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getVideo(id: string, includeDrafts = false): Promise<Video | null> {
  const filter: Record<string, unknown> = { id };
  if (!includeDrafts) filter.status = 'published';
  const db = await getDatabase();
  const row = await db.collection<StoredVideo>('videos').findOne(filter);
  if (!row) return null;
  const { _id, ...video } = row;
  return video;
}

export async function upsertYoutubeVideo(
  video: Omit<Video, 'id' | 'createdAt' | 'updatedAt' | 'publishedYoutubeId'>,
) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(video.youtubeId || '')) {
    throw new Error('YouTube returned an invalid video ID.');
  }

  const db = await getDatabase();
  const id = 'yt:' + video.youtubeId;
  const timestamp = nowIso();
  const result = await db.collection<StoredVideo>('videos').updateOne(
    { youtubeId: video.youtubeId },
    {
      $set: {
        ...video,
        updatedAt: timestamp,
      },
      $setOnInsert: {
        _id: id,
        id,
        publishedYoutubeId: null,
        createdAt: timestamp,
      },
    },
    { upsert: true },
  );

  return result.upsertedCount ? ('added' as const) : ('updated' as const);
}

export async function createLocalVideo(input: {
  title: string;
  description: string;
  mediaId: string;
  thumbnailMediaId: string | null;
  published: boolean;
  youtubeUploadRequested: boolean;
}) {
  const db = await getDatabase();
  const id = crypto.randomUUID();
  const timestamp = nowIso();
  const video: Video = {
    id,
    youtubeId: null,
    publishedYoutubeId: null,
    source: 'local',
    title: input.title,
    description: input.description,
    thumbnailUrl: null,
    thumbnailMediaId: input.thumbnailMediaId,
    mediaId: input.mediaId,
    publishedAt: timestamp,
    durationSeconds: null,
    viewCount: null,
    likeCount: null,
    commentCount: null,
    status: input.published ? 'published' : 'draft',
    privacyStatus: null,
    youtubeUploadStatus: input.youtubeUploadRequested ? 'pending' : 'not_requested',
    youtubeUploadError: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastSyncedAt: null,
  };
  await db.collection<StoredVideo>('videos').insertOne({ ...video, _id: id });
  return id;
}

export async function updateVideo(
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
  const updates = Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  );
  if (!Object.keys(updates).length) return;
  const db = await getDatabase();
  await db.collection<StoredVideo>('videos').updateOne(
    { id },
    { $set: { ...updates, updatedAt: nowIso() } },
  );
}

export async function deleteVideo(id: string) {
  const db = await getDatabase();
  await db.collection<StoredVideo>('videos').deleteOne({ id });
}

export async function getChannelProfile(): Promise<ChannelProfile | null> {
  const db = await getDatabase();
  return db.collection<ChannelProfile & { _id: string }>('channel_profile').findOne({ _id: 'primary' }, {
    projection: { _id: 0 },
  });
}

export async function saveChannelProfile(
  profile: Omit<ChannelProfile, 'verifiedAt' | 'updatedAt'>,
) {
  const db = await getDatabase();
  const timestamp = nowIso();
  await db.collection<ChannelProfile & { _id: string }>('channel_profile').updateOne(
    { _id: 'primary' },
    {
      $set: { ...profile, verifiedAt: timestamp, updatedAt: timestamp },
      $setOnInsert: { _id: 'primary' },
    },
    { upsert: true },
  );
}

const emptySyncState: SyncState = {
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

export async function getSyncState(): Promise<SyncState> {
  const db = await getDatabase();
  const row = await db.collection<SyncState & { _id: string }>('youtube_sync_state').findOne(
    { _id: 'primary' },
    { projection: { _id: 0 } },
  );
  return row || { ...emptySyncState };
}

export async function updateSyncState(values: Partial<SyncState>) {
  const db = await getDatabase();
  await db.collection<SyncState & { _id: string }>('youtube_sync_state').updateOne(
    { _id: 'primary' },
    {
      $set: values,
      $setOnInsert: {
        _id: 'primary',
        ...Object.fromEntries(Object.entries(emptySyncState).filter(([key]) => !(key in values))),
      },
    },
    { upsert: true },
  );
}

export async function countYoutubeVideos() {
  const db = await getDatabase();
  return db.collection('videos').countDocuments({ source: 'youtube' });
}

export function slugify(value: string) {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || 'post-' + Date.now();
}

export async function listArticles(options: {
  status?: 'all' | 'draft' | 'published';
  page?: number;
  pageSize?: number;
} = {}) {
  const page = Math.max(1, Math.floor(options.page || 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(options.pageSize || 12)));
  const filter: Record<string, unknown> = {};
  if (options.status && options.status !== 'all') filter.status = options.status;
  else if (!options.status) filter.status = 'published';

  const db = await getDatabase();
  const [total, rows] = await Promise.all([
    db.collection<StoredArticle>('articles').countDocuments(filter),
    db
      .collection<StoredArticle>('articles')
      .find(filter)
      .sort({ publishedAt: -1, createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
  ]);

  return {
    items: rows.map(({ _id, ...article }) => article),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getArticleBySlug(
  slug: string,
  includeDrafts = false,
): Promise<Article | null> {
  const filter: Record<string, unknown> = { slug };
  if (!includeDrafts) filter.status = 'published';
  const db = await getDatabase();
  const row = await db.collection<StoredArticle>('articles').findOne(filter);
  if (!row) return null;
  const { _id, ...article } = row;
  return article;
}

export async function getArticleById(id: string): Promise<Article | null> {
  const db = await getDatabase();
  const row = await db.collection<StoredArticle>('articles').findOne({ id });
  if (!row) return null;
  const { _id, ...article } = row;
  return article;
}

export async function saveArticle(input: {
  id?: string;
  slug?: string;
  title: string;
  excerpt: string;
  content: string;
  coverImageUrl: string | null;
  published: boolean;
}) {
  const db = await getDatabase();
  const collection = db.collection<StoredArticle>('articles');
  const timestamp = nowIso();
  const id = input.id || crypto.randomUUID();
  let slug = input.slug ? slugify(input.slug) : slugify(input.title);

  if (!input.id) {
    const existing = await collection.findOne({ slug }, { projection: { _id: 1 } });
    if (existing) slug = slug + '-' + crypto.randomUUID().slice(0, 8);
  }

  const existing = input.id ? await collection.findOne({ id: input.id }) : null;
  const publishedAt = input.published ? existing?.publishedAt || timestamp : null;
  const article: Article = {
    id,
    slug,
    title: input.title,
    excerpt: input.excerpt,
    content: input.content,
    coverImageUrl: input.coverImageUrl,
    status: input.published ? 'published' : 'draft',
    publishedAt,
    createdAt: existing?.createdAt || timestamp,
    updatedAt: timestamp,
  };

  await collection.updateOne(
    { id },
    { $set: article, $setOnInsert: { _id: id } },
    { upsert: true },
  );
  return id;
}

export async function deleteArticle(id: string) {
  const db = await getDatabase();
  await db.collection<StoredArticle>('articles').deleteOne({ id });
}

export async function dashboardCounts() {
  const db = await getDatabase();
  const [videoCount, youtubeCount, articleCount, draftCount] = await Promise.all([
    db.collection('videos').countDocuments(),
    db.collection('videos').countDocuments({ source: 'youtube' }),
    db.collection('articles').countDocuments(),
    db.collection('articles').countDocuments({ status: 'draft' }),
  ]);
  return { videoCount, youtubeCount, articleCount, draftCount };
}

export async function saveMediaAssets(assets: MediaAsset[]) {
  if (!assets.length) return;
  const db = await getDatabase();
  await db.collection<MediaAsset & { _id: string }>('media_assets').insertMany(
    assets.map((asset) => ({ ...asset, _id: asset.id })),
    { ordered: true },
  );
}
