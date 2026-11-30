import { errorResponse } from '@/lib/api';
import { listArticles } from '@/lib/repository';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    return Response.json(
      await listArticles({
        page: Number(url.searchParams.get('page') || '1'),
        pageSize: Number(url.searchParams.get('pageSize') || '12'),
      }),
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
