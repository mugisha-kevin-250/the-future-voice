import type { Metadata } from 'next';
import { ChannelSection } from '@/components/channel-section';
import { VideosBrowser } from '@/components/videos-browser';
import { getChannelProfile, getSyncState, listVideos } from '@/lib/repository';
import type { ChannelProfile, Video } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Official YouTube Channel' };

const emptyVideos = {
  items: [] as Video[],
  total: 0,
  page: 1,
  pageSize: 12,
  totalPages: 1,
};

export default async function YoutubePage() {
  let channel: ChannelProfile | null = null;
  let lastSuccessAt: string | null = null;
  let videos = emptyVideos;
  let databaseAvailable = true;

  try {
    const [channelData, sync, videoData] = await Promise.all([
      getChannelProfile(),
      getSyncState(),
      listVideos({ source: 'youtube', pageSize: 12 }),
    ]);
    channel = channelData;
    lastSuccessAt = sync.lastSuccessAt;
    videos = videoData;
  } catch (error) {
    databaseAvailable = false;
    console.error('[youtube] Database unavailable; rendering public fallback:', error);
  }

  return (
    <div className="shell page-container youtube-page">
      <ChannelSection channel={channel} lastSuccessAt={lastSuccessAt} variant="hero" />
      {!databaseAvailable ? (
        <p className="inline-empty" role="status">
          YouTube library data is temporarily unavailable because the database is not connected.
          The official channel link remains available.
        </p>
      ) : null}
      <section className="content-section compact-top" id="official-channel-library">
        <div className="section-heading">
          <div>
            <p className="eyebrow">OFFICIAL CHANNEL LIBRARY</p>
            <h2>Synchronized videos</h2>
          </div>
        </div>
        <VideosBrowser initial={videos} fixedSource="youtube" />
      </section>
    </div>
  );
}
