import { NextResponse } from 'next/server';

import { adminConfiguration, allowLoginAttempt, assertSameOrigin, createSessionToken, sessionCookieOptions, verifyAdminPassword } from '@/lib/auth';
import { ApiError, errorResponse, readJson } from '@/lib/api';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const config = adminConfiguration();
    if (config.missing.length) {
      throw new ApiError(`Administrator login is not configured: ${config.missing.join(', ')}.`, 503);
    }

    const body = await readJson(request);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const key = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';

    if (!allowLoginAttempt(key)) {
      throw new ApiError('Too many sign-in attempts. Try again in 15 minutes.', 429);
    }
    if (!email || !password || email !== config.email.toLowerCase() || !verifyAdminPassword(password)) {
      throw new ApiError('Email or password is incorrect.', 401);
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set({ ...sessionCookieOptions(), value: createSessionToken(config.email) });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
