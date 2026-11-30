import { errorResponse, ApiError } from '@/lib/api';
import { getVideo } from '@/lib/repository';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const video = await getVideo(decodeURIComponent(id));
    if (!video) throw new ApiError('Video not found.', 404);
    return Response.json({ video }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
