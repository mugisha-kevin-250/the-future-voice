import { errorResponse } from '@/lib/api';
import { listVideos } from '@/lib/repository';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const source = url.searchParams.get('source');
    const result = await listVideos({
      search: url.searchParams.get('search') || '',
      source: source === 'youtube' || source === 'local' ? source : 'all',
      page: Number(url.searchParams.get('page') || '1'),
      pageSize: Number(url.searchParams.get('pageSize') || '12'),
    });
    return Response.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
