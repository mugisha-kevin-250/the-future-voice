import { ApiError, booleanValue, errorResponse, optionalString, readJson, requiredString, safeExternalUrl } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { deleteArticle, getArticleById, saveArticle } from '@/lib/repository';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    const existing = await getArticleById(decodeURIComponent(id));
    if (!existing) throw new ApiError('Article not found.', 404);
    const body = await readJson(request);
    const title = body.title === undefined ? existing.title : requiredString(body, 'title', { max: 180 });
    const content = body.content === undefined ? existing.content : requiredString(body, 'content', { max: 100_000 });
    const excerpt = body.excerpt === undefined ? existing.excerpt : optionalString(body, 'excerpt', 600);
    const slug = body.slug === undefined ? existing.slug : requiredString(body, 'slug', { max: 100 });
    const coverInput =
      body.coverImageUrl === undefined
        ? existing.coverImageUrl || ''
        : optionalString(body, 'coverImageUrl', 2000);
    const coverImageUrl = coverInput ? safeExternalUrl(coverInput) : null;
    if (coverInput && !coverImageUrl) throw new ApiError('Cover image must be a valid HTTPS URL.');

    await saveArticle({
      id: existing.id,
      title,
      content,
      excerpt,
      slug,
      coverImageUrl,
      published: body.published === undefined ? existing.status === 'published' : booleanValue(body, 'published'),
    });
    return Response.json({ ok: true, article: await getArticleById(existing.id) });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('E11000') || error.message.includes('UNIQUE constraint failed: articles.slug'))) {
      return errorResponse(new ApiError('That article slug is already in use.', 409));
    }
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    if (!(await getArticleById(decodeURIComponent(id)))) throw new ApiError('Article not found.', 404);
    await deleteArticle(decodeURIComponent(id));
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
