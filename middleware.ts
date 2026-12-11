import { NextRequest, NextResponse } from 'next/server';

function configuredOrigins() {
  return (process.env.FRONTEND_URL || '')
    .split(',')
    .map((value) => {
      try {
        return new URL(value.trim()).origin;
      } catch {
        return '';
      }
    })
    .filter(Boolean);
}

const allowedMethods = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const allowedHeaders = 'Content-Type, Authorization, X-Requested-With';

export function middleware(request: NextRequest) {
  const origin = request.headers.get('origin');
  const allowed = new Set([request.nextUrl.origin, ...configuredOrigins()]);
  let normalizedOrigin = '';

  if (origin) {
    try {
      normalizedOrigin = new URL(origin).origin;
    } catch {
      return new NextResponse('Invalid Origin header.', { status: 403 });
    }
    if (!allowed.has(normalizedOrigin)) {
      return new NextResponse('Origin is not allowed.', { status: 403 });
    }
  }

  if (request.method === 'OPTIONS') {
    const response = new NextResponse(null, { status: 204 });
    response.headers.set('Access-Control-Allow-Methods', allowedMethods);
    response.headers.set('Access-Control-Allow-Headers', allowedHeaders);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    response.headers.set('Access-Control-Max-Age', '86400');
    response.headers.set('Vary', 'Origin');
    if (origin) response.headers.set('Access-Control-Allow-Origin', normalizedOrigin);
    return response;
  }

  const response = NextResponse.next();
  response.headers.set('Vary', 'Origin');
  if (origin) {
    response.headers.set('Access-Control-Allow-Origin', normalizedOrigin);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    response.headers.set('Access-Control-Allow-Methods', allowedMethods);
    response.headers.set('Access-Control-Allow-Headers', allowedHeaders);
  }
  return response;
}

export const config = {
  matcher: ['/api/:path*'],
};
