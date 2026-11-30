import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';

process.env.DATABASE_PATH = ':memory:';
process.env.YOUTUBE_API_KEY = 'test-only-key';
process.env.YOUTUBE_CHANNEL_HANDLE = 'thefuturevoiceonlinetv';

const { youtubeConfig } = await import('./env');
const { isoDurationToSeconds, resolveOfficialChannel, getVerifiedOfficialChannel, verifyAccessTokenChannel } = await import(
  './youtube/client'
);
const { fetchOfficialChannelFeed } = await import('./youtube/rss');
const { listVideos, upsertYoutubeVideo } = await import('./repository');
const { getMediaAsset, parseUploads } = await import('./media');
const { assertSameOrigin } = await import('./auth');

const officialChannelId = 'UCabcdefghijklmnopqrstuv';
const originalFetch = globalThis.fetch;

test('only the official YouTube handle is accepted', () => {
  assert.equal(youtubeConfig().handle, 'thefuturevoiceonlinetv');
  process.env.YOUTUBE_CHANNEL_HANDLE = 'unrelatedchannel';
  assert.throws(() => youtubeConfig(), /no other channel is permitted/);
  process.env.YOUTUBE_CHANNEL_HANDLE = 'thefuturevoiceonlinetv';
});

test('YouTube ISO durations are converted without inventing missing metadata', () => {
  assert.equal(isoDurationToSeconds('PT1H2M3S'), 3723);
  assert.equal(isoDurationToSeconds('P1DT2H'), 93600);
  assert.equal(isoDurationToSeconds(undefined), null);
});

test('re-importing the same YouTube video ID updates one record', { skip: !process.env.MONGODB_URI }, async () => {
  const input = {
    youtubeId: 'abcdefghijk',
    source: 'youtube' as const,
    title: 'First title',
    description: '',
    thumbnailUrl: null,
    thumbnailMediaId: null,
    mediaId: null,
    publishedAt: '2026-01-01T00:00:00.000Z',
    durationSeconds: 60,
    viewCount: null,
    likeCount: null,
    commentCount: null,
    status: 'published' as const,
    privacyStatus: 'public',
    youtubeUploadStatus: 'not_requested' as const,
    youtubeUploadError: null,
    lastSyncedAt: '2026-01-01T00:00:00.000Z',
  };

  assert.equal(await upsertYoutubeVideo(input), 'added');
  assert.equal(await upsertYoutubeVideo({ ...input, title: 'Updated title' }), 'updated');
  const result = await listVideos({ source: 'youtube', status: 'all' });
  assert.equal(result.total, 1);
  assert.equal(result.items[0].title, 'Updated title');
  assert.equal(result.items[0].viewCount, null);
});

test('RSS ingestion rejects a feed for any channel other than the configured ID', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
      <yt:channelId>${officialChannelId}</yt:channelId>
      <entry><yt:videoId>abcdefghijk</yt:videoId><published>2026-01-01T00:00:00Z</published></entry>
    </feed>`;
  globalThis.fetch = async () => new Response(xml, { status: 200 });
  const entries = await fetchOfficialChannelFeed(officialChannelId);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].videoId, 'abcdefghijk');

  await assert.rejects(
    () => fetchOfficialChannelFeed('UCxxxxxxxxxxxxxxxxxxxxxx'),
    /does not match/,
  );
});

test('Data API resolution queries the locked handle and rejects an ID mismatch', { skip: !process.env.MONGODB_URI }, async () => {
  let requestedUrl = '';
  globalThis.fetch = async (input) => {
    requestedUrl = String(input);
    return Response.json({
      items: [
        {
          id: officialChannelId,
          snippet: {
            title: 'THE FUTURE VOICE ONLINE TV',
            customUrl: '@thefuturevoiceonlinetv',
          },
          contentDetails: { relatedPlaylists: { uploads: 'UUabcdefghijklmnopqrstuv' } },
        },
      ],
    });
  };

  const channel = await resolveOfficialChannel();
  assert.equal(channel.id, officialChannelId);
  assert.equal(new URL(requestedUrl).searchParams.get('forHandle'), '@thefuturevoiceonlinetv');
  assert.equal(channel.subscriberCount, null);

  process.env.YOUTUBE_CHANNEL_ID = 'UCyyyyyyyyyyyyyyyyyyyyyy';
  await assert.rejects(() => getVerifiedOfficialChannel(), /does not match/);
  delete process.env.YOUTUBE_CHANNEL_ID;
});

test('upload authorization is disabled when the Google account lacks the official channel', async () => {
  globalThis.fetch = async () =>
    Response.json({ items: [{ id: 'UCzzzzzzzzzzzzzzzzzzzzzz', snippet: { title: 'Other account' } }] });
  const result = await verifyAccessTokenChannel('test-token', officialChannelId);
  assert.equal(result.enabled, false);
  assert.match(result.reason, /does not own or manage/);
});

test('administrator mutations reject cross-origin requests', () => {
  const sameOrigin = new Request('http://localhost/api/admin/login', {
    method: 'POST',
    headers: { Origin: 'http://localhost', Host: 'localhost' },
  });
  assert.doesNotThrow(() => assertSameOrigin(sameOrigin));

  const crossOrigin = new Request('http://localhost/api/admin/login', {
    method: 'POST',
    headers: { Origin: 'https://unrelated.example', Host: 'localhost' },
  });
  assert.throws(() => assertSameOrigin(crossOrigin), /Cross-origin requests are not allowed/);
});

test('multipart uploads are parsed and stored as MongoDB GridFS media assets', { skip: !process.env.MONGODB_URI }, async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'tfv-upload-test-'));
  process.env.UPLOAD_DIR = directory;
  try {
    const form = new FormData();
    form.set('title', 'Upload parser test');
    form.set('video', new File([new Uint8Array([0, 0, 0, 0])], 'test.mp4', { type: 'video/mp4' }));
    const request = new Request('http://localhost/api/admin/videos', { method: 'POST', body: form });
    const result = await parseUploads(request);
    assert.equal(result.fields.title, 'Upload parser test');
    assert.equal(result.files.video?.mimeType, 'video/mp4');
    assert.equal(result.files.video?.sizeBytes, 4);
    assert.equal((await getMediaAsset(result.files.video!.id))?.kind, 'video');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

after(() => {
  globalThis.fetch = originalFetch;
});
