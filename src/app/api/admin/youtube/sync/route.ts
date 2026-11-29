import { errorResponse, readJson } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { runYoutubeSync } from '@/lib/youtube/sync';

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await readJson(request);
    const mode = body.mode === 'full' ? 'full' : 'recent';
    const result = await runYoutubeSync(mode);
    return Response.json({ ok: true, result });
  } catch (error) {
    return errorResponse(error);
  }
}
