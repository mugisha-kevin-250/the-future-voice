import { errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { dashboardCounts, getChannelProfile, getSyncState } from '@/lib/repository';
import { youtubeConfig } from '@/lib/env';

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const config = youtubeConfig();
    return Response.json({
      counts: dashboardCounts(),
      channel: getChannelProfile(),
      sync: getSyncState(),
      configuration: {
        apiKeyConfigured: Boolean(config.apiKey),
        channelIdConfigured: Boolean(config.channelId),
        oauthConfigured: Boolean(config.clientId && config.clientSecret && config.refreshToken),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
