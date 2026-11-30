import { config } from 'dotenv';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

config({ path: process.env.BACKEND_ENV_PATH || '.env' });

export const OFFICIAL_CHANNEL = {
  name: 'THE FUTURE VOICE ONLINE TV',
  handle: 'thefuturevoiceonlinetv',
  url: 'https://www.youtube.com/@thefuturevoiceonlinetv',
  handleUrl: 'https://youtube.com/@thefuturevoiceonlinetv',
} as const;

export function youtubeConfig() {
  const handle = (process.env.YOUTUBE_CHANNEL_HANDLE || OFFICIAL_CHANNEL.handle).replace(/^@/, '').trim();

  if (handle.toLowerCase() !== OFFICIAL_CHANNEL.handle) {
    throw new Error('YOUTUBE_CHANNEL_HANDLE must be ' + OFFICIAL_CHANNEL.handle + '; no other channel is permitted.');
  }

  return {
    apiKey: process.env.YOUTUBE_API_KEY?.trim() || '',
    channelId: process.env.YOUTUBE_CHANNEL_ID?.trim() || '',
    handle: OFFICIAL_CHANNEL.handle,
    clientId: process.env.YOUTUBE_CLIENT_ID?.trim() || '',
    clientSecret: process.env.YOUTUBE_CLIENT_SECRET?.trim() || '',
    refreshToken: process.env.YOUTUBE_REFRESH_TOKEN?.trim() || '',
    redirectUri: process.env.YOUTUBE_REDIRECT_URI?.trim() || '',
  };
}

export function databasePath() {
  return path.resolve(process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'thefuturevoice.db'));
}

export function uploadDirectory() {
  return path.resolve(process.env.UPLOAD_DIR || path.join('/tmp', 'thefuturevoice-uploads'));
}

export function maxUploadBytes() {
  const megabytes = Number(process.env.MAX_UPLOAD_MB || '100');
  return Math.max(1, Number.isFinite(megabytes) ? megabytes : 100) * 1024 * 1024;
}

export function maxMediaStorageBytes() {
  const megabytes = Number(process.env.MAX_MEDIA_STORAGE_MB || '350');
  return Math.max(25, Number.isFinite(megabytes) ? megabytes : 350) * 1024 * 1024;
}

export function syncIntervalMs() {
  const minutes = Number(process.env.YOUTUBE_SYNC_INTERVAL_MINUTES || '15');
  return Math.max(5, Number.isFinite(minutes) ? minutes : 15) * 60 * 1000;
}

function quoteEnvValue(value: string) {
  return '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r').replace(/\n/g, '\\n') + '"';
}

/**
 * Persists settings in the configured backend environment file.
 * On Render Free this file is temporary; configure OAuth secrets in the
 * Render dashboard if they must survive a restart or deploy.
 */
export async function persistBackendEnv(updates: Record<string, string>) {
  const envPath = process.env.BACKEND_ENV_PATH
    ? path.resolve(process.env.BACKEND_ENV_PATH)
    : path.join(process.cwd(), '.env');
  let current = '';

  try {
    current = await readFile(envPath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const lines = current ? current.split(/\r?\n/) : [];
  const remaining = new Set(Object.keys(updates));

  const updated = lines.map((line) => {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=/);
    if (!match || !remaining.has(match[1])) return line;
    remaining.delete(match[1]);
    return match[1] + '=' + quoteEnvValue(updates[match[1]]);
  });

  for (const key of remaining) updated.push(key + '=' + quoteEnvValue(updates[key]));

  const content = updated.join('\n').replace(/\n+$/, '') + '\n';
  const tempPath = envPath + '.' + process.pid + '.tmp';
  await mkdir(path.dirname(envPath), { recursive: true });
  await writeFile(tempPath, content, { encoding: 'utf8', mode: 0o600 });

  try {
    await rename(tempPath, envPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EBUSY') {
      await writeFile(envPath, content, { encoding: 'utf8', mode: 0o600 });
      await unlink(tempPath);
    } else if (code === 'EPERM' || code === 'EEXIST') {
      await unlink(envPath);
      await rename(tempPath, envPath);
    } else {
      throw error;
    }
  }

  for (const [key, value] of Object.entries(updates)) process.env[key] = value;
}
