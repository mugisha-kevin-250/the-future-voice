import type { Metadata } from 'next';
import { ChannelSection } from '@/components/channel-section';
import { VideosBrowser } from '@/components/videos-browser';
import { getChannelProfile, getSyncState, listVideos } from '@/lib/repository';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Official YouTube Channel' };

export default function YoutubePage() {
  const channel = getChannelProfile();
  const sync = getSyncState();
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
        <VideosBrowser initial={listVideos({ source: 'youtube', pageSize: 12 })} fixedSource="youtube" />
      </section>
    </div>
  );
}
