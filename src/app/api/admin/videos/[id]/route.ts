import { ApiError, booleanValue, errorResponse, optionalString, readJson, requiredString } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { deleteVideo, getVideo, updateVideo } from '@/lib/repository';
import { deleteMediaAsset } from '@/lib/media';
import { uploadLocalVideoToYoutube } from '@/lib/youtube/client';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    const video = await getVideo(decodeURIComponent(id), true);
    if (!video) throw new ApiError('Video not found.', 404);
    const body = await readJson(request);
    const updates: Parameters<typeof updateVideo>[1] = {};

    if (body.title !== undefined) updates.title = requiredString(body, 'title', { max: 150 });
    if (body.description !== undefined) updates.description = optionalString(body, 'description', 10_000);
    if (body.published !== undefined) updates.status = booleanValue(body, 'published') ? 'published' : 'draft';

    if (body.action === 'retryYoutube') {
      if (video.source !== 'local') throw new ApiError('Only website videos can be retried.', 409);
      if (video.publishedYoutubeId) throw new ApiError('This video is already on YouTube.', 409);
      const privacy = body.privacyStatus;
      if (privacy !== 'private' && privacy !== 'unlisted' && privacy !== 'public') {
        throw new ApiError('A valid YouTube privacy setting is required.');
      }
      try {
        const uploaded = await uploadLocalVideoToYoutube({
          localVideoId: video.id,
          title: updates.title || video.title,
          description: updates.description ?? video.description,
          privacyStatus: privacy,
        });
        updates.publishedYoutubeId = uploaded.youtubeId;
        updates.youtubeUploadStatus = 'uploaded';
        updates.youtubeUploadError = null;
        updates.privacyStatus = privacy;
      } catch (error) {
        updates.youtubeUploadStatus = 'error';
        updates.youtubeUploadError = error instanceof Error ? error.message : 'YouTube upload failed.';
      }
    }

    await updateVideo(video.id, updates);
    return Response.json({
      ok: true,
      video: await getVideo(video.id, true),
      retryFailed: updates.youtubeUploadStatus === 'error',
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    const video = await getVideo(decodeURIComponent(id), true);
    if (!video) throw new ApiError('Video not found.', 404);
    if (video.source === 'youtube') {
      throw new ApiError('Synchronized YouTube videos cannot be deleted. You can unpublish them instead.', 409);
    }
    await deleteVideo(video.id);
    const mediaIds = [...new Set([video.mediaId, video.thumbnailMediaId].filter((value): value is string => Boolean(value)))];
    await Promise.all(mediaIds.map((mediaId) => deleteMediaAsset(mediaId)));
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
