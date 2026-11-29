import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';

import { ApiError, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { youtubeConfig } from '@/lib/env';
import { OAUTH_STATE_COOKIE, YOUTUBE_OAUTH_SCOPES } from '@/lib/youtube/oauth';

const SCOPES = YOUTUBE_OAUTH_SCOPES;

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const config = youtubeConfig();
    if (!config.clientId || !config.clientSecret) {
      throw new ApiError('YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET must be configured.', 503);
    }
    if (!config.redirectUri) {
      throw new ApiError('YOUTUBE_REDIRECT_URI must be configured.', 503);
    }

    const redirectUri = new URL(config.redirectUri);
    if (
      redirectUri.protocol !== 'https:' &&
      !(redirectUri.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(redirectUri.hostname))
    ) {
      throw new ApiError('YOUTUBE_REDIRECT_URI must use HTTPS, except on localhost.', 400);
    }

    const state = randomBytes(32).toString('base64url');
    const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authorizationUrl.searchParams.set('client_id', config.clientId);
    authorizationUrl.searchParams.set('redirect_uri', config.redirectUri);
    authorizationUrl.searchParams.set('response_type', 'code');
    authorizationUrl.searchParams.set('scope', SCOPES);
    authorizationUrl.searchParams.set('access_type', 'offline');
    authorizationUrl.searchParams.set('prompt', 'consent');
    authorizationUrl.searchParams.set('include_granted_scopes', 'true');
    authorizationUrl.searchParams.set('state', state);

    const response = NextResponse.redirect(authorizationUrl, 302);
    response.cookies.set({
      name: OAUTH_STATE_COOKIE,
      value: state,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/youtube/oauth/callback',
      maxAge: 10 * 60,
    });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
