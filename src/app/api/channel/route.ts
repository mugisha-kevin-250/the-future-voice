import { OFFICIAL_CHANNEL } from '@/lib/constants';
import { errorResponse } from '@/lib/api';
import { getChannelProfile, getSyncState } from '@/lib/repository';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [profile, sync] = await Promise.all([getChannelProfile(), getSyncState()]);
    return Response.json({
      channel: profile || {
        channelId: null,
        title: OFFICIAL_CHANNEL.name,
        handle: OFFICIAL_CHANNEL.handle,
        description: null,
        avatarUrl: null,
        bannerUrl: null,
        subscriberCount: null,
        viewCount: null,
        videoCount: null,
        verifiedAt: null,
        updatedAt: null,
      },
      sync: {
        status: sync.status,
        lastSuccessAt: sync.lastSuccessAt,
        totalVideos: sync.totalVideos,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
