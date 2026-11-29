import { mkdir, open, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { ApiError } from '../api';
import { getDatabase, nowIso } from '../db';
import { getSyncState, updateSyncState, upsertYoutubeVideo } from '../repository';
import {
  bestYoutubeThumbnail,
  fetchUploadsPage,
  fetchYoutubeVideos,
  getVerifiedOfficialChannel,
  isoDurationToSeconds,
  type YoutubeVideoApiItem,
} from './client';
import { fetchOfficialChannelFeed } from './rss';

const LOCK_STALE_MS = 30 * 60 * 1000;

async function acquireSyncLock() {
  const directory = path.join(process.cwd(), 'data');
  await mkdir(directory, { recursive: true });
  const lockPath = path.join(directory, 'youtube-sync.lock');

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const handle = await open(lockPath, 'wx', 0o600);
      await writeFile(handle, `${process.pid}\n${nowIso()}\n`, 'utf8');
      await handle.close();
      return lockPath;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      try {
        const lockStat = await stat(lockPath);
        if (Date.now() - lockStat.mtimeMs > LOCK_STALE_MS) {
          await unlink(lockPath);
          continue;
        }
      } catch {
        continue;
      }
      throw new ApiError('A YouTube synchronization is already running.', 409);
    }
  }
  throw new ApiError('The previous synchronization lock could not be cleared.', 409);
}

async function releaseSyncLock(lockPath: string) {
  await unlink(lockPath).catch(() => undefined);
}

function importVideo(item: YoutubeVideoApiItem) {
  if (!item.id || !item.snippet?.title || !item.snippet.publishedAt) {
    throw new ApiError('YouTube returned incomplete video metadata. Import was stopped.', 502);
  }
  const publishedAt = new Date(item.snippet.publishedAt);
  if (Number.isNaN(publishedAt.getTime())) {
    throw new ApiError('YouTube returned an invalid publication date.', 502);
  }

  return upsertYoutubeVideo({
    youtubeId: item.id,
    source: 'youtube',
    title: item.snippet.title,
    description: item.snippet.description || '',
    thumbnailUrl: bestYoutubeThumbnail(item.snippet.thumbnails),
    thumbnailMediaId: null,
    mediaId: null,
    publishedAt: publishedAt.toISOString(),
    durationSeconds: isoDurationToSeconds(item.contentDetails?.duration),
    viewCount: item.statistics?.viewCount === undefined ? null : Number(item.statistics.viewCount),
    likeCount: item.statistics?.likeCount === undefined ? null : Number(item.statistics.likeCount),
    commentCount:
      item.statistics?.commentCount === undefined ? null : Number(item.statistics.commentCount),
    status: 'published',
    privacyStatus: item.status?.privacyStatus || null,
    youtubeUploadStatus: 'not_requested',
    youtubeUploadError: null,
    lastSyncedAt: nowIso(),
  });
}

function youtubeVideoCount() {
  return (
    getDatabase().prepare("SELECT COUNT(*) AS count FROM videos WHERE source = 'youtube'").get() as {
      count: number;
    }
  ).count;
}

export async function runYoutubeSync(mode: 'recent' | 'full' = 'recent') {
  if (mode !== 'recent' && mode !== 'full') throw new ApiError('Invalid synchronization mode.');
  const lockPath = await acquireSyncLock();
  const startedAt = nowIso();
  updateSyncState({
    status: 'running',
    mode,
    lastAttemptAt: startedAt,
    lastError: null,
    videosAdded: 0,
    videosUpdated: 0,
    startedAt,
    finishedAt: null,
  });

  try {
    const channel = await getVerifiedOfficialChannel();
    let ids: string[] = [];

    if (mode === 'recent') {
      const entries = await fetchOfficialChannelFeed(channel.id);
      ids = entries.map((entry) => entry.videoId);
    } else {
      let pageToken = '';
      const visitedTokens = new Set<string>();
      do {
        if (visitedTokens.has(pageToken)) {
          throw new ApiError('YouTube returned a repeating uploads playlist page.', 502);
        }
        visitedTokens.add(pageToken);
        const page = await fetchUploadsPage(channel, pageToken);
        ids.push(...page.ids);
        pageToken = page.nextPageToken;
      } while (pageToken);
    }

    ids = [...new Set(ids)];
    let videosAdded = 0;
    let videosUpdated = 0;
    const videos = await fetchYoutubeVideos(ids, channel.id);

    for (const video of videos) {
      const result = importVideo(video);
      if (result === 'added') videosAdded += 1;
      else videosUpdated += 1;
    }

    const finishedAt = nowIso();
    updateSyncState({
      status: 'success',
      videosAdded,
      videosUpdated,
      totalVideos: youtubeVideoCount(),
      lastSuccessAt: finishedAt,
      lastError: null,
      finishedAt,
    });

    return {
      mode,
      videosAdded,
      videosUpdated,
      totalVideos: youtubeVideoCount(),
      channelId: channel.id,
      finishedAt,
      lastAttemptAt: getSyncState().lastAttemptAt,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message.slice(0, 1000) : 'YouTube synchronization failed.';
    updateSyncState({
      status: 'error',
      lastError: message,
      totalVideos: youtubeVideoCount(),
      finishedAt: nowIso(),
    });
    throw error;
  } finally {
    await releaseSyncLock(lockPath);
  }
}
