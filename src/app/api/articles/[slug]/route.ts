import { ApiError, errorResponse } from '@/lib/api';
import { getArticleBySlug } from '@/lib/repository';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const article = await getArticleBySlug(decodeURIComponent(slug));
    if (!article) throw new ApiError('Article not found.', 404);
    return Response.json({ article }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
