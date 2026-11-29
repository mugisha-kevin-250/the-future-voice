import { errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { persistBackendEnv } from '@/lib/env';
import { resolveOfficialChannel } from '@/lib/youtube/client';

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const channel = await resolveOfficialChannel();
    await persistBackendEnv({
      YOUTUBE_CHANNEL_ID: channel.id,
      YOUTUBE_CHANNEL_HANDLE: 'thefuturevoiceonlinetv',
    });
    return Response.json({ ok: true, channel });
  } catch (error) {
    return errorResponse(error);
  }
}
