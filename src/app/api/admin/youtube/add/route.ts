import { errorResponse, readJson, requiredString } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { fetchYoutubeVideos } from '@/lib/youtube/client';
import { importVideo } from '@/lib/youtube/sync';

export const dynamic = 'force-dynamic';

function extractYoutubeId(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Enter a valid YouTube video URL.');
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0] || '';
    if (/^[A-Za-z0-9_-]{11}$/.test(id)) return id;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const fromQuery = url.searchParams.get('v') || '';
    const fromPath = url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/);
    const id = fromQuery || fromPath?.[1] || '';
    if (/^[A-Za-z0-9_-]{11}$/.test(id)) return id;
  }

  throw new Error('That is not a supported YouTube video link.');
}

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await readJson(request);
    const url = requiredString(body, 'url', { max: 500, label: 'YouTube URL' });
    const videoId = extractYoutubeId(url);
    // Admin-submitted links may point to any public, embeddable YouTube video.
    // Official-channel sync continues to enforce channel ownership separately.
    const videos = await fetchYoutubeVideos([videoId]);
    const video = videos[0];
    if (!video) throw new Error('YouTube could not find a public video for that link.');
    const result = await importVideo(video);
    return Response.json({ ok: true, result, video: { id: 'yt:' + videoId, title: video.snippet?.title || '' } });
  } catch (error) {
    if (error instanceof Error && !('status' in error)) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return errorResponse(error);
  }
}
