import type { Metadata } from 'next';
import { ChannelSection } from '@/components/channel-section';
import { VideosBrowser } from '@/components/videos-browser';
import { getChannelProfile, getSyncState, listVideos } from '@/lib/repository';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Official YouTube Channel' };

export default async function YoutubePage() {
  const [channel, sync, videos] = await Promise.all([
    getChannelProfile(),
    getSyncState(),
    listVideos({ source: 'youtube', pageSize: 12 }),
  ]);
  return (
    <div className="shell page-container youtube-page">
      <ChannelSection channel={channel} lastSuccessAt={sync.lastSuccessAt} variant="hero" />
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
