import { errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { persistBackendEnv, youtubeConfig } from '@/lib/env';
import { getChannelProfile, getSyncState } from '@/lib/repository';
import { resolveOfficialChannel, verifyUploadAuthorization } from '@/lib/youtube/client';

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const config = youtubeConfig();
    const [channel, sync] = await Promise.all([getChannelProfile(), getSyncState()]);
    const authorization = await verifyUploadAuthorization();
    return Response.json({
      channel,
      sync,
      configuration: {
        apiKeyConfigured: Boolean(config.apiKey),
        channelId: channel?.channelId || config.channelId || null,
        handle: config.handle,
        oauthClientConfigured: Boolean(config.clientId && config.clientSecret),
        oauthConfigured: Boolean(config.clientId && config.clientSecret && config.refreshToken),
      },
      uploadsEnabled: authorization.enabled,
      uploadAuthorizationReason: authorization.reason,
      authorizedChannel: authorization.channelId || null,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
