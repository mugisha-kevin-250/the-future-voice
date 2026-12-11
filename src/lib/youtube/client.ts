import { Readable } from 'node:stream';

import { ApiError } from '../api';
import { getMediaAsset, openMediaStream } from '../media';
import { OFFICIAL_CHANNEL, youtubeConfig } from '../env';
import { getChannelProfile, getVideo, saveChannelProfile } from '../repository';
import type { ChannelProfile } from '../types';

const API_BASE = 'https://www.googleapis.com/youtube/v3';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/videos';

export interface YoutubeChannel {
  id: string;
  title: string;
  handle: string;
  description: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  subscriberCount: number | null;
  viewCount: number | null;
  videoCount: number | null;
  uploadsPlaylistId: string | null;
}

interface YoutubeChannelApiItem {
  id?: string;
  snippet?: {
    title?: string;
    customUrl?: string;
    description?: string;
    thumbnails?: Record<string, { url?: string }>;
  };
  statistics?: {
    subscriberCount?: string;
    viewCount?: string;
    videoCount?: string;
    hiddenSubscriberCount?: boolean;
  };
  contentDetails?: { relatedPlaylists?: { uploads?: string } };
  brandingSettings?: { image?: { bannerExternalUrl?: string } };
}

export interface YoutubeVideoApiItem {
  id?: string;
  snippet?: {
    channelId?: string;
    title?: string;
    description?: string;
    publishedAt?: string;
    thumbnails?: Record<string, { url?: string }>;
    channelTitle?: string;
  };
  contentDetails?: { duration?: string };
  statistics?: {
    viewCount?: string;
    likeCount?: string;
    commentCount?: string;
  };
  status?: { privacyStatus?: string; uploadStatus?: string };
}

function numberOrNull(value: string | undefined) {
  if (value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : null;
}

async function apiError(response: Response, service: string) {
  let detail = '';
  try {
    const payload = (await response.json()) as { error?: { message?: string } };
    detail = payload.error?.message || '';
  } catch {
    detail = '';
  }
  throw new ApiError(`${service} request failed (${response.status})${detail ? `: ${detail}` : '.'}`, response.status);
}

async function youtubeDataRequest<T>(pathname: string, params: Record<string, string>): Promise<T> {
  const config = youtubeConfig();
  if (!config.apiKey) throw new ApiError('YOUTUBE_API_KEY is not configured.', 503);

  const url = new URL(`${API_BASE}/${pathname}`);
  for (const [key, value] of Object.entries({ ...params, key: config.apiKey })) {
    url.searchParams.set(key, value);
  }

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(30_000),
    cache: 'no-store',
  });
  if (!response.ok) await apiError(response, 'YouTube Data API');
  return (await response.json()) as T;
}

function mapChannel(item: YoutubeChannelApiItem): YoutubeChannel {
  if (!item.id || !/^UC[A-Za-z0-9_-]{22}$/.test(item.id)) {
    throw new ApiError('YouTube Data API returned an invalid channel ID.', 502);
  }

  const thumbnails = item.snippet?.thumbnails || {};
  const avatarUrl =
    thumbnails.high?.url || thumbnails.medium?.url || thumbnails.default?.url || null;
  const handle = item.snippet?.customUrl || '';

  return {
    id: item.id,
    title: item.snippet?.title || 'THE FUTURE VOICE ONLINE TV',
    handle,
    description: item.snippet?.description || null,
    avatarUrl,
    bannerUrl: item.brandingSettings?.image?.bannerExternalUrl || null,
    subscriberCount: item.statistics?.hiddenSubscriberCount
      ? null
      : numberOrNull(item.statistics?.subscriberCount),
    viewCount: numberOrNull(item.statistics?.viewCount),
    videoCount: numberOrNull(item.statistics?.videoCount),
    uploadsPlaylistId: item.contentDetails?.relatedPlaylists?.uploads || null,
  };
}

export async function resolveOfficialChannel(): Promise<YoutubeChannel> {
  const config = youtubeConfig();
  const payload = await youtubeDataRequest<{ items?: YoutubeChannelApiItem[] }>('channels', {
    part: 'id,snippet,statistics,contentDetails,brandingSettings',
    forHandle: `@${config.handle}`,
    hl: 'en',
  });
  const item = payload.items?.[0];
  if (!item) {
    throw new ApiError(`YouTube did not return a channel for @${config.handle}.`, 404);
  }

  const channel = mapChannel(item);
  if (
    channel.handle &&
    channel.handle.replace(/^@/, '').toLowerCase() !== config.handle.toLowerCase()
  ) {
    throw new ApiError('YouTube returned a channel whose handle does not match the official channel.', 502);
  }

  const profile: Omit<ChannelProfile, 'verifiedAt' | 'updatedAt'> = {
    channelId: channel.id,
    title: channel.title,
    handle: config.handle,
    description: channel.description,
    avatarUrl: channel.avatarUrl,
    bannerUrl: channel.bannerUrl,
    subscriberCount: channel.subscriberCount,
    viewCount: channel.viewCount,
    videoCount: channel.videoCount,
  };
  await saveChannelProfile(profile);
  return channel;
}

export async function resolveOfficialChannelById(channelId: string): Promise<YoutubeChannel> {
  const normalizedId = channelId.trim();
  if (!/^UC[A-Za-z0-9_-]{22}$/.test(normalizedId)) {
    throw new ApiError('Enter a valid YouTube channel ID. It starts with UC and contains 24 characters.', 400);
  }
  const payload = await youtubeDataRequest<{ items?: YoutubeChannelApiItem[] }>('channels', {
    part: 'id,snippet,statistics,contentDetails,brandingSettings',
    id: normalizedId,
    hl: 'en',
  });
  const item = payload.items?.[0];
  if (!item) throw new ApiError('YouTube could not find a channel with that ID.', 404);
  const channel = mapChannel(item);
  const returnedHandle = channel.handle.replace(/^@/, '').toLowerCase();
  if (returnedHandle !== OFFICIAL_CHANNEL.handle.toLowerCase()) {
    throw new ApiError('That channel ID does not belong to @thefuturevoiceonlinetv. No changes were saved.', 409);
  }
  await saveChannelProfile({
    channelId: channel.id,
    title: channel.title,
    handle: OFFICIAL_CHANNEL.handle,
    description: channel.description,
    avatarUrl: channel.avatarUrl,
    bannerUrl: channel.bannerUrl,
    subscriberCount: channel.subscriberCount,
    viewCount: channel.viewCount,
    videoCount: channel.videoCount,
  });
  return channel;
}

export async function getVerifiedOfficialChannel() {
  const config = youtubeConfig();
  const storedProfile = await getChannelProfile();
  const expectedChannelId = config.channelId || storedProfile?.channelId || '';
  if (!expectedChannelId) {
    throw new ApiError('Resolve the official YouTube channel first.', 503);
  }

  const channel = await resolveOfficialChannel();
  if (channel.id !== expectedChannelId) {
    throw new ApiError(
      'The configured channel ID does not match the official handle. Synchronization was stopped.',
      409,
    );
  }
  return channel;
}

export async function fetchYoutubeVideos(ids: string[], expectedChannelId?: string) {
  const unique = [...new Set(ids.filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id)))];
  const videos: YoutubeVideoApiItem[] = [];

  for (let index = 0; index < unique.length; index += 50) {
    const chunk = unique.slice(index, index + 50);
    const payload = await youtubeDataRequest<{ items?: YoutubeVideoApiItem[] }>('videos', {
      part: 'snippet,contentDetails,statistics,status',
      id: chunk.join(','),
      maxResults: '50',
    });
    videos.push(...(payload.items || []));
  }

  for (const video of videos) {
    if (expectedChannelId && video.snippet?.channelId !== expectedChannelId) {
      throw new ApiError('A video from a different channel was detected. Import was stopped.', 409);
    }
  }
  return videos;
}

export async function fetchUploadsPage(channel: YoutubeChannel, pageToken = '') {
  if (!channel.uploadsPlaylistId) {
    throw new ApiError('YouTube did not provide the official uploads playlist.', 502);
  }
  const params: Record<string, string> = {
    part: 'contentDetails',
    playlistId: channel.uploadsPlaylistId,
    maxResults: '50',
  };
  if (pageToken) params.pageToken = pageToken;

  const payload = await youtubeDataRequest<{
    items?: { contentDetails?: { videoId?: string } }[];
    nextPageToken?: string;
  }>('playlistItems', params);

  return {
    ids: (payload.items || [])
      .map((item) => item.contentDetails?.videoId)
      .filter((id): id is string => Boolean(id)),
    nextPageToken: payload.nextPageToken || '',
  };
}

interface CachedToken {
  value: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;

export async function getYoutubeAccessToken() {
  const config = youtubeConfig();
  if (!config.clientId || !config.clientSecret || !config.refreshToken) {
    throw new ApiError('YouTube OAuth upload credentials are not configured.', 503);
  }
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(30_000),
    cache: 'no-store',
  });

  if (!response.ok) await apiError(response, 'YouTube OAuth');
  const payload = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!payload.access_token) throw new ApiError('YouTube OAuth did not return an access token.', 502);

  cachedToken = {
    value: payload.access_token,
    expiresAt: Date.now() + Number(payload.expires_in || 3600) * 1000,
  };
  return cachedToken.value;
}

export function clearYoutubeTokenCache() {
  cachedToken = null;
}

export async function verifyAccessTokenChannel(accessToken: string, channelId: string) {
  const url = new URL(`${API_BASE}/channels`);
  url.searchParams.set('part', 'id,snippet');
  url.searchParams.set('mine', 'true');
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(30_000),
    cache: 'no-store',
  });
  if (!response.ok) await apiError(response, 'YouTube authorization');
  const payload = (await response.json()) as { items?: YoutubeChannelApiItem[] };
  const authorized = payload.items?.find((item) => item.id === channelId);
  if (!authorized) {
    return {
      enabled: false,
      reason: 'The authenticated Google account does not own or manage the configured channel.',
    };
  }
  return {
    enabled: true,
    reason: 'Uploads are authorized for the official channel.',
    channelId: authorized.id,
    title: authorized.snippet?.title || null,
  };
}

export async function verifyUploadAuthorization() {
  const config = youtubeConfig();
  const storedProfile = await getChannelProfile();
  const channelId = config.channelId || storedProfile?.channelId || '';
  if (!channelId) {
    return { enabled: false, reason: 'Resolve the official YouTube channel first.' };
  }
  if (!config.clientId || !config.clientSecret || !config.refreshToken) {
    return { enabled: false, reason: 'Connect the official channel with OAuth before uploading.' };
  }

  try {
    const channel = await getVerifiedOfficialChannel();
    const accessToken = await getYoutubeAccessToken();
    return await verifyAccessTokenChannel(accessToken, channel.id);
  } catch (error) {
    return {
      enabled: false,
      reason: error instanceof Error ? error.message : 'Upload authorization could not be verified.',
    };
  }
}

export function isoDurationToSeconds(duration: string | undefined) {
  if (!duration) return null;
  const match = duration.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!match) return null;
  const [, days, hours, minutes, seconds] = match;
  return Number(days || 0) * 86400 + Number(hours || 0) * 3600 + Number(minutes || 0) * 60 + Number(seconds || 0);
}

export function bestYoutubeThumbnail(
  thumbnails: Record<string, { url?: string }> | undefined,
) {
  if (!thumbnails) return null;
  return (
    thumbnails.maxres?.url ||
    thumbnails.standard?.url ||
    thumbnails.high?.url ||
    thumbnails.medium?.url ||
    thumbnails.default?.url ||
    null
  );
}

export async function uploadLocalVideoToYoutube(input: {
  localVideoId: string;
  title: string;
  description: string;
  privacyStatus: 'private' | 'unlisted' | 'public';
}) {
  const config = youtubeConfig();
  const authorization = await verifyUploadAuthorization();
  if (!authorization.enabled) throw new ApiError(authorization.reason, 409);

  const localVideo = await getVideo(input.localVideoId, true);
  const asset = localVideo?.mediaId ? await getMediaAsset(localVideo.mediaId) : null;
  if (!asset || asset.kind !== 'video') throw new ApiError('Local video file not found.', 404);

  const accessToken = await getYoutubeAccessToken();
  const fileSize = asset.sizeBytes;
  const metadata = {
    snippet: {
      title: input.title.slice(0, 100),
      description: input.description.slice(0, 5000),
      categoryId: '22',
    },
    status: {
      privacyStatus: input.privacyStatus,
      selfDeclaredMadeForKids: false,
    },
  };

  const startResponse = await fetch(`${UPLOAD_URL}?uploadType=resumable&part=snippet,status`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': asset.mimeType,
      'X-Upload-Content-Length': String(fileSize),
    },
    body: JSON.stringify(metadata),
    signal: AbortSignal.timeout(60_000),
    cache: 'no-store',
  });
  if (!startResponse.ok) await apiError(startResponse, 'YouTube upload initialization');
  const uploadUrl = startResponse.headers.get('location');
  if (!uploadUrl) throw new ApiError('YouTube did not return a resumable upload URL.', 502);

  const mediaStream = await openMediaStream(asset.id, 0, fileSize);
  const uploadResponse = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': asset.mimeType,
      'Content-Length': String(fileSize),
    },
    body: Readable.toWeb(mediaStream) as ReadableStream,
    signal: AbortSignal.timeout(10 * 60 * 1000),
    cache: 'no-store',
  });
  if (!uploadResponse.ok) await apiError(uploadResponse, 'YouTube video upload');
  const payload = (await uploadResponse.json()) as { id?: string; status?: { uploadStatus?: string } };
  if (!payload.id || !/^[A-Za-z0-9_-]{11}$/.test(payload.id)) {
    throw new ApiError('YouTube upload completed without returning a valid video ID.', 502);
  }

  return { youtubeId: payload.id, uploadStatus: payload.status?.uploadStatus || 'uploaded' };
}
