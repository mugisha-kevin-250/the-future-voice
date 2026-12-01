import { open, readFile, stat, unlink } from 'node:fs/promises';
import path from 'node:path';

import { ApiError } from '../api';
import { nowIso } from '../db';
import { countYoutubeVideos, getSyncState, updateSyncState, upsertYoutubeVideo } from '../repository';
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

function processIsAlive(pid: number) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

async function acquireSyncLock() {
  // Both processes in one Render service share /tmp; durable state is stored in MongoDB.
  const lockPath = path.join('/tmp', 'the-future-voice-youtube-sync.lock');

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const handle = await open(lockPath, 'wx', 0o600);
      try {
        await handle.writeFile(JSON.stringify({ pid: process.pid, startedAt: nowIso() }) + '\n', 'utf8');
      } finally {
        await handle.close();
      }
      return lockPath;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;

      try {
        const [raw, lockStat] = await Promise.all([
          readFile(lockPath, 'utf8'),
          stat(lockPath),
        ]);
        let pid = 0;
        try {
          const parsed = JSON.parse(raw) as { pid?: unknown };
          pid = Number(parsed.pid || 0);
        } catch {
          // Older lock files contained a PID on the first line.
          pid = Number(raw.split(/\r?\n/, 1)[0]);
        }

        const ownerAlive = processIsAlive(pid);
        const lockIsOld = Date.now() - lockStat.mtimeMs > LOCK_STALE_MS;
        if (!ownerAlive && (pid > 0 || lockIsOld)) {
          await unlink(lockPath).catch((unlinkError) => {
            if ((unlinkError as NodeJS.ErrnoException).code !== 'ENOENT') throw unlinkError;
          });
          continue;
        }
      } catch (readError) {
        if ((readError as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw readError;
      }

      throw new ApiError('A YouTube synchronization is already running.', 409);
    }
  }

  throw new ApiError('The previous synchronization lock could not be cleared.', 409);
}

async function releaseSyncLock(lockPath: string) {
  await unlink(lockPath).catch((error) => {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('[youtube-sync] Could not release synchronization lock:', error);
    }
  });
}

export async function importVideo(item: YoutubeVideoApiItem) {
  if (!item.id || !item.snippet?.title || !item.snippet.publishedAt) {
    throw new ApiError('YouTube returned incomplete video metadata. Import was stopped.', 502);
  }
  const publishedAt = new Date(item.snippet.publishedAt);
  if (Number.isNaN(publishedAt.getTime())) {
    throw new ApiError('YouTube returned an invalid publication date.', 502);
  }

  return await upsertYoutubeVideo({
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

export async function runYoutubeSync(mode: 'recent' | 'full' = 'recent') {
  if (mode !== 'recent' && mode !== 'full') throw new ApiError('Invalid synchronization mode.');

  let lockPath: string | null = null;
  const startedAt = nowIso();

  try {
    lockPath = await acquireSyncLock();

    // This update is deliberately inside try/finally. Previously, a database
    // initialization error here left the lock behind indefinitely.
    await updateSyncState({
      status: 'running',
      mode,
      lastAttemptAt: startedAt,
      lastError: null,
      videosAdded: 0,
      videosUpdated: 0,
      startedAt,
      finishedAt: null,
    });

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
      const result = await importVideo(video);
      if (result === 'added') videosAdded += 1;
      else videosUpdated += 1;
    }

    const finishedAt = nowIso();
    await updateSyncState({
      status: 'success',
      videosAdded,
      videosUpdated,
      totalVideos: await countYoutubeVideos(),
      lastSuccessAt: finishedAt,
      lastError: null,
      finishedAt,
    });

    return {
      mode,
      videosAdded,
      videosUpdated,
      totalVideos: await countYoutubeVideos(),
      channelId: channel.id,
      finishedAt,
      lastAttemptAt: (await getSyncState()).lastAttemptAt,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message.slice(0, 1000) : 'YouTube synchronization failed.';

    // Do not let a second database failure hide the original failure.
    if (lockPath) {
      try {
        await updateSyncState({
          status: 'error',
          lastError: message,
          totalVideos: await countYoutubeVideos(),
          finishedAt: nowIso(),
        });
      } catch (stateError) {
        console.error('[youtube-sync] Could not persist failed sync state:', stateError);
      }
    }

    throw error;
  } finally {
    if (lockPath) await releaseSyncLock(lockPath);
  }
}
