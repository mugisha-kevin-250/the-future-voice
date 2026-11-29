import { errorResponse } from '@/lib/api';
import { mediaResponse } from '@/lib/media';

export const dynamic = 'force-dynamic';

async function handle(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    return await mediaResponse(decodeURIComponent(id), request);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(request, context);
}

export async function HEAD(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(request, context);
}
