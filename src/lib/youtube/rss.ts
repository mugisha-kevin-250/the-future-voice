import { XMLParser } from 'fast-xml-parser';

import { ApiError } from '../api';

interface FeedItem {
  videoId?: string;
  published?: string;
}

interface FeedDocument {
  feed?: {
    channelId?: string;
    entry?: FeedItem | FeedItem[];
  };
}

export async function fetchOfficialChannelFeed(expectedChannelId: string) {
  const url = new URL('https://www.youtube.com/feeds/videos.xml');
  url.searchParams.set('channel_id', expectedChannelId);

  const response = await fetch(url, {
    headers: { Accept: 'application/atom+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(30_000),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new ApiError(`YouTube RSS feed request failed (${response.status}).`, response.status);
  }

  const xml = await response.text();
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '',
    removeNSPrefix: true,
    parseTagValue: false,
    parseAttributeValue: false,
    trimValues: true,
  });
  let document: FeedDocument;
  try {
    document = parser.parse(xml) as FeedDocument;
  } catch {
    throw new ApiError('YouTube returned an unreadable RSS feed.', 502);
  }

  if (document.feed?.channelId !== expectedChannelId) {
    throw new ApiError('The RSS feed channel ID does not match the configured official channel.', 409);
  }

  const entries = document.feed?.entry
    ? Array.isArray(document.feed.entry)
      ? document.feed.entry
      : [document.feed.entry]
    : [];

  return entries
    .map((entry) => ({
      videoId: String(entry.videoId || ''),
      publishedAt: String(entry.published || ''),
    }))
    .filter((entry) => /^[A-Za-z0-9_-]{11}$/.test(entry.videoId))
    .filter((entry, index, all) => all.findIndex((item) => item.videoId === entry.videoId) === index)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
