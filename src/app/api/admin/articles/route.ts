import { booleanValue, errorResponse, optionalString, readJson, requiredString, safeExternalUrl, ApiError } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { listArticles, saveArticle } from '@/lib/repository';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    return Response.json(
      await listArticles({
        status: status === 'draft' || status === 'published' ? status : 'all',
        page: Number(url.searchParams.get('page') || '1'),
        pageSize: Number(url.searchParams.get('pageSize') || '24'),
      }),
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await readJson(request);
    const title = requiredString(body, 'title', { max: 180, label: 'Article title' });
    const content = requiredString(body, 'content', { max: 100_000, label: 'Article content' });
    const excerpt = optionalString(body, 'excerpt', 600);
    const slug = body.slug === undefined ? '' : requiredString(body, 'slug', { max: 100, label: 'Slug' });
    const coverInput = optionalString(body, 'coverImageUrl', 2000);
    const coverImageUrl = coverInput ? safeExternalUrl(coverInput) : null;
    if (coverInput && !coverImageUrl) throw new ApiError('Cover image must be a valid HTTPS URL.');

    const id = await saveArticle({
      title,
      content,
      excerpt,
      slug,
      coverImageUrl,
      published: booleanValue(body, 'published', false),
    });
    return Response.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('E11000') || error.message.includes('UNIQUE constraint failed: articles.slug'))) {
      return errorResponse(new ApiError('That article slug is already in use.', 409));
    }
    return errorResponse(error);
  }
}
