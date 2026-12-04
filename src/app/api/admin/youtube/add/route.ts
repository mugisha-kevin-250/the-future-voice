import { errorResponse, readJson, requiredString } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { nowIso } from '@/lib/db';
import { upsertYoutubeVideo } from '@/lib/repository';

export const dynamic = 'force-dynamic';

function extractYoutubeId(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Enter a valid YouTube video URL.');
  }

  const host = url.hostname.toLowerCase().replace(/^www[.]/, '');
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0] || '';
    if (/^[A-Za-z0-9_-]{11}$/.test(id)) return id;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const fromQuery = url.searchParams.get('v') || '';
    const pathParts = url.pathname.split('/').filter(Boolean);
    const fromPath = ['shorts', 'embed', 'live'].includes(pathParts[0] || '') ? pathParts[1] || '' : '';
    const id = fromQuery || fromPath;
    if (/^[A-Za-z0-9_-]{11}$/.test(id)) return id;
  }

  throw new Error('That is not a supported YouTube video link.');
}

interface YoutubeOEmbed {
  title?: string;
  thumbnail_url?: string;
  author_name?: string;
}

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await readJson(request);
    const url = requiredString(body, 'url', { max: 500, label: 'YouTube URL' });
    const videoId = extractYoutubeId(url);

    // Public oEmbed metadata lets admins add embeddable videos without needing
    // a YouTube Data API key. Official-channel synchronization remains separate.
    const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const response = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
        cache: 'no-store',
      },
    );
    if (!response.ok) {
      throw new Error(
        response.status === 401 || response.status === 403 || response.status === 404
          ? 'YouTube could not find this public video or does not allow it to be embedded.'
          : `YouTube metadata request failed (${response.status}). Please try again.`,
      );
    }

    const metadata = (await response.json()) as YoutubeOEmbed;
    if (!metadata.title?.trim()) {
      throw new Error('YouTube did not return a title for this video.');
    }

    const timestamp = nowIso();
    const result = await upsertYoutubeVideo({
      youtubeId: videoId,
      source: 'youtube',
      title: metadata.title.trim().slice(0, 150),
      description: metadata.author_name ? `Published by ${metadata.author_name.trim()} on YouTube.` : '',
      thumbnailUrl:
        metadata.thumbnail_url && metadata.thumbnail_url.startsWith('https://')
          ? metadata.thumbnail_url
          : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      thumbnailMediaId: null,
      mediaId: null,
      publishedAt: timestamp,
      durationSeconds: null,
      viewCount: null,
      likeCount: null,
      commentCount: null,
      status: 'published',
      privacyStatus: 'public',
      youtubeUploadStatus: 'not_requested',
      youtubeUploadError: null,
      lastSyncedAt: timestamp,
    });

    return Response.json({
      ok: true,
      result,
      video: { id: 'yt:' + videoId, title: metadata.title.trim(), youtubeId: videoId },
    });
  } catch (error) {
    if (error instanceof Error && !('status' in error)) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return errorResponse(error);
  }
}
