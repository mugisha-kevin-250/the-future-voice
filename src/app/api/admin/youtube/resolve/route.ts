import { errorResponse, readJson } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { resolveOfficialChannel, resolveOfficialChannelById } from '@/lib/youtube/client';

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await readJson(request);
    const channel = typeof body.channelId === 'string' && body.channelId.trim()
      ? await resolveOfficialChannelById(body.channelId)
      : await resolveOfficialChannel();
    return Response.json({ ok: true, channel });
  } catch (error) {
    return errorResponse(error);
  }
}
