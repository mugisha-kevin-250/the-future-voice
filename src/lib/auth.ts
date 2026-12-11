import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

import { ApiError } from './api';
import { verifyPasswordHash } from './password';

export const ADMIN_SESSION_COOKIE = 'tfv_admin_session';
const SESSION_DURATION_SECONDS = 60 * 60 * 12;

export interface AdminSession {
  email: string;
  expiresAt: number;
}

export function adminConfiguration() {
  const email = process.env.ADMIN_EMAIL?.trim() || '';
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim() || '';
  const password = process.env.ADMIN_PASSWORD || '';
  const sessionSecret = process.env.SESSION_SECRET || '';
  const missing: string[] = [];

  if (!email) missing.push('ADMIN_EMAIL');
  if (!passwordHash && !password) missing.push('ADMIN_PASSWORD or ADMIN_PASSWORD_HASH');
  if (sessionSecret.length < 32) missing.push('SESSION_SECRET (at least 32 characters)');

  return { email, passwordHash, password, sessionSecret, missing };
}

export function verifyAdminPassword(password: string) {
  const config = adminConfiguration();
  if (config.missing.length) return false;
  if (config.passwordHash) return verifyPasswordHash(password, config.passwordHash);
  const expected = Buffer.from(config.password);
  const actual = Buffer.from(password);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function sessionSecret() {
  const secret = adminConfiguration().sessionSecret;
  if (secret.length < 32) {
    throw new ApiError('Administrator authentication is not configured on the server.', 503);
  }
  return secret;
}

function sign(payload: string) {
  return createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
}

export function createSessionToken(email: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;
  const payload = Buffer.from(JSON.stringify({ email, expiresAt })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined): AdminSession | null {
  if (!token) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  try {
    const expected = sign(payload);
    const provided = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (provided.length !== expectedBuffer.length || !timingSafeEqual(provided, expectedBuffer)) return null;
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as AdminSession;
    if (
      typeof session.email !== 'string' ||
      typeof session.expiresAt !== 'number' ||
      session.expiresAt < Math.floor(Date.now() / 1000)
    ) return null;
    if (session.email.toLowerCase() !== adminConfiguration().email.toLowerCase()) return null;
    return session;
  } catch {
    return null;
  }
}

export async function getAdminSession() {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(ADMIN_SESSION_COOKIE)?.value);
}

export function sessionCookieOptions() {
  return {
    name: ADMIN_SESSION_COOKIE,
    httpOnly: true,
    // Cross-site Netlify-to-Render requests require SameSite=None and Secure.
    // Browser third-party-cookie restrictions may still block this cookie.
    sameSite: 'none' as const,
    secure: true,
    path: '/',
    maxAge: SESSION_DURATION_SECONDS,
  };
}

function allowedFrontendOrigins() {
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

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return;
  let requestOrigin = '';
  let suppliedOrigin = '';
  try {
    requestOrigin = new URL(request.url).origin;
    suppliedOrigin = new URL(origin).origin;
  } catch {
    throw new ApiError('Request origin could not be verified.', 403);
  }
  const allowed = new Set([requestOrigin, ...allowedFrontendOrigins()]);
  if (!allowed.has(suppliedOrigin)) {
    throw new ApiError('Cross-origin requests are not allowed.', 403);
  }
}

export async function requireAdmin(request: Request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') assertSameOrigin(request);
  const session = await getAdminSession();
  if (!session) throw new ApiError('Administrator sign-in required.', 401);
  return session;
}

const attempts = new Map<string, { count: number; resetAt: number }>();

export function allowLoginAttempt(key: string) {
  const current = attempts.get(key);
  const now = Date.now();
  if (!current || current.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (current.count >= 8) return false;
  current.count += 1;
  return true;
}
