import { booleanValue, errorResponse, optionalString, requiredString } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { createLocalVideo, getVideo, listVideos, updateVideo } from '@/lib/repository';
import { parseUploads } from '@/lib/media';
import { uploadLocalVideoToYoutube } from '@/lib/youtube/client';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const url = new URL(request.url);
    return Response.json(
      await listVideos({
        search: url.searchParams.get('search') || '',
        source: url.searchParams.get('source') === 'local' ? 'local' : 'all',
        status: 'all',
        page: Number(url.searchParams.get('page') || '1'),
        pageSize: Number(url.searchParams.get('pageSize') || '24'),
      }),
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  let localVideoId: string | null = null;
  try {
    await requireAdmin(request);
    const { fields, files } = await parseUploads(request);
    if (!files.video) throw new Error('A video file is required.');

    const title = requiredString(fields, 'title', { max: 150, label: 'Video title' });
    const description = optionalString(fields, 'description', 10_000);
    const published = booleanValue(fields, 'published', true);
    const alsoPublishToYoutube = booleanValue(fields, 'alsoPublishToYoutube', false);
    const requestedPrivacy = fields.privacyStatus || 'public';
    if (!['private', 'unlisted', 'public'].includes(requestedPrivacy)) {
      throw new Error('Invalid YouTube privacy setting.');
    }
    const privacyStatus = requestedPrivacy as 'private' | 'unlisted' | 'public';

    localVideoId = await createLocalVideo({
      title,
      description,
      mediaId: files.video.id,
      thumbnailMediaId: files.thumbnail?.id || null,
      published,
      youtubeUploadRequested: alsoPublishToYoutube,
    });

    let youtubeResult:
      | { requested: false }
      | { requested: true; published: true; youtubeId: string; uploadStatus: string }
      | { requested: true; published: false; error: string } = { requested: false };

    if (alsoPublishToYoutube) {
      try {
        const uploaded = await uploadLocalVideoToYoutube({
          localVideoId,
          title,
          description,
          privacyStatus,
        });
        await updateVideo(localVideoId, {
          publishedYoutubeId: uploaded.youtubeId,
          youtubeUploadStatus: 'uploaded',
          youtubeUploadError: null,
          privacyStatus,
        });
        youtubeResult = {
          requested: true,
          published: true,
          youtubeId: uploaded.youtubeId,
          uploadStatus: uploaded.uploadStatus,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'YouTube upload failed.';
        await updateVideo(localVideoId, {
          youtubeUploadStatus: 'error',
          youtubeUploadError: message,
        });
        youtubeResult = { requested: true, published: false, error: message };
      }
    }

    return Response.json(
      { ok: true, video: await getVideo(localVideoId, true), youtube: youtubeResult },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error && !('status' in error)) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return errorResponse(error);
  }
}
