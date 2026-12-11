import { errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { dashboardCounts, getChannelProfile, getSyncState } from '@/lib/repository';
import { youtubeConfig } from '@/lib/env';

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const config = youtubeConfig();
    const [counts, channel, sync] = await Promise.all([dashboardCounts(), getChannelProfile(), getSyncState()]);
    return Response.json({
      counts,
      channel,
      sync,
      configuration: {
        apiKeyConfigured: Boolean(config.apiKey),
        channelIdConfigured: Boolean(channel?.channelId || config.channelId),
        oauthConfigured: Boolean(config.clientId && config.clientSecret && config.refreshToken),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
