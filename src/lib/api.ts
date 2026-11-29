export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return Response.json({ error: error.message }, { status: error.status });
  }

  console.error('Request failed:', error);
  return Response.json(
    { error: 'The request could not be completed. Please try again.' },
    { status: 500 },
  );
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new ApiError('Expected a JSON request body.', 415);
  }

  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Invalid object');
    }
    return value as Record<string, unknown>;
  } catch {
    throw new ApiError('Invalid JSON request body.');
  }
}

export function requiredString(
  body: Record<string, unknown>,
  key: string,
  options: { max?: number; min?: number; label?: string } = {},
) {
  const value = body[key];
  if (typeof value !== 'string' || !value.trim()) {
    throw new ApiError(`${options.label || key} is required.`);
  }
  const trimmed = value.trim();
  if (options.max && trimmed.length > options.max) {
    throw new ApiError(`${options.label || key} must be ${options.max} characters or fewer.`);
  }
  if (options.min && trimmed.length < options.min) {
    throw new ApiError(`${options.label || key} must be at least ${options.min} characters.`);
  }
  return trimmed;
}

export function optionalString(body: Record<string, unknown>, key: string, max = 5000) {
  const value = body[key];
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw new ApiError(`${key} must be text.`);
  if (value.length > max) throw new ApiError(`${key} must be ${max} characters or fewer.`);
  return value;
}

export function booleanValue(body: Record<string, unknown>, key: string, fallback = false) {
  const value = body[key];
  if (value === undefined) return fallback;
  if (value === true || value === 'true' || value === 'on') return true;
  if (value === false || value === 'false') return false;
  throw new ApiError(`${key} must be true or false.`);
}

export function safeExternalUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}
