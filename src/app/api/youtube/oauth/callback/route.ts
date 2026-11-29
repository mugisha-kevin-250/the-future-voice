import { timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { OAUTH_STATE_COOKIE } from '@/lib/youtube/oauth';
import { clearYoutubeTokenCache, resolveOfficialChannel, verifyAccessTokenChannel } from '@/lib/youtube/client';
import { persistBackendEnv, youtubeConfig } from '@/lib/env';

function adminRedirect(request: Request, status: string) {
  const config = youtubeConfig();
  const base = config.redirectUri || request.url;
  const destination = new URL('/admin', base);
  destination.searchParams.set('youtube', status);
  const response = NextResponse.redirect(destination, 302);
  response.cookies.set({
    name: OAUTH_STATE_COOKIE,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/youtube/oauth/callback',
    maxAge: 0,
  });
  return response;
}

function matchingState(provided: string, expected: string) {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state') || '';
  const denied = url.searchParams.get('error');
  const cookieStore = await cookies();
  const expectedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value || '';

  if (denied) return adminRedirect(request, 'denied');
  if (!code || !expectedState || !matchingState(state, expectedState)) {
    return adminRedirect(request, 'state_error');
  }

  try {
    const config = youtubeConfig();
    if (!config.clientId || !config.clientSecret || !config.redirectUri) {
      return adminRedirect(request, 'configuration_error');
    }

    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: config.redirectUri,
      }),
      signal: AbortSignal.timeout(30_000),
      cache: 'no-store',
    });
    if (!tokenResponse.ok) return adminRedirect(request, 'token_error');

    const token = (await tokenResponse.json()) as {
      access_token?: string;
      refresh_token?: string;
    };
    if (!token.access_token || !token.refresh_token) {
      return adminRedirect(request, 'refresh_token_missing');
    }

    const channel = await resolveOfficialChannel();
    const authorization = await verifyAccessTokenChannel(token.access_token, channel.id);
    if (!authorization.enabled) return adminRedirect(request, 'unauthorized_channel');

    await persistBackendEnv({
      YOUTUBE_CHANNEL_ID: channel.id,
      YOUTUBE_CHANNEL_HANDLE: 'thefuturevoiceonlinetv',
      YOUTUBE_REFRESH_TOKEN: token.refresh_token,
    });
    clearYoutubeTokenCache();
    return adminRedirect(request, 'connected');
  } catch (error) {
    console.error('YouTube OAuth callback failed:', error);
    return adminRedirect(request, 'error');
  }
}
