import Link from 'next/link';
import { ArrowRight, Play, Radio, Youtube } from 'lucide-react';
import { ArticleCard } from '@/components/article-card';
import { ChannelSection } from '@/components/channel-section';
import { VideoCard } from '@/components/video-card';
import { VideoPlayer } from '@/components/video-player';
import { OFFICIAL_CHANNEL } from '@/lib/constants';
import { getChannelProfile, getSyncState, listArticles, listVideos } from '@/lib/repository';
import type { Article, ChannelProfile, SyncState, Video } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const emptyVideos: { items: Video[]; total: number; page: number; pageSize: number; totalPages: number } = {
    items: [], total: 0, page: 1, pageSize: 7, totalPages: 1,
  };
  const emptyArticles: { items: Article[]; total: number; page: number; pageSize: number; totalPages: number } = {
    items: [], total: 0, page: 1, pageSize: 3, totalPages: 1,
  };
  const emptySync: SyncState = {
    status: 'idle',
    mode: null,
    lastAttemptAt: null,
    lastSuccessAt: null,
    lastError: null,
    videosAdded: 0,
    videosUpdated: 0,
    totalVideos: 0,
    startedAt: null,
    finishedAt: null,
  };

  let videos = emptyVideos;
  let articles = emptyArticles;
  let channel: ChannelProfile | null = null;
  let sync = emptySync;
  let databaseAvailable = true;

  try {
    [videos, articles, channel, sync] = await Promise.all([
      listVideos({ pageSize: 7 }),
      listArticles({ pageSize: 3 }),
      getChannelProfile(),
      getSyncState(),
    ]);
  } catch (error) {
    databaseAvailable = false;
    console.error('[homepage] Database unavailable; rendering public fallback:', error);
  }

  const featured = videos.items[0] || null;
  const latest = featured ? videos.items.slice(1) : [];

  return (
    <>
      {!databaseAvailable && (
        <div className="shell" role="status" style={{ paddingTop: '1rem' }}>
          <p className="inline-empty">The live library is temporarily unavailable. Please check back soon.</p>
        </div>
      )}
      <section className="home-hero shell">
        <div className="hero-copy">
          <p className="eyebrow"><Radio size={15} /> THE OFFICIAL HOME OF THE FUTURE VOICE</p>
          <h1>The future starts with <em>your voice.</em></h1>
          <p className="hero-intro">
            Watch official broadcasts, discover independent uploads, and read the stories shaping what comes next.
          </p>
          <div className="hero-actions">
            <Link href="/videos" className="button button-accent">Explore videos <ArrowRight size={18} /></Link>
            <a href={OFFICIAL_CHANNEL.subscribeUrl} target="_blank" rel="noreferrer" className="button button-ghost">
              <Youtube size={18} /> Subscribe
            </a>
          </div>
          <div className="hero-signal">
            <span className="live-dot" />
            <span>Official channel feed</span>
            <span className="signal-line" />
            <span>{sync.lastSuccessAt ? 'Synchronization active' : 'Setup ready'}</span>
          </div>
        </div>

        <div className="hero-broadcast">
          {featured ? (
            <>
              <VideoPlayer video={featured} />
              <div className="broadcast-caption">
                <div>
                  <p className="eyebrow"><Play size={13} fill="currentColor" /> LATEST BROADCAST</p>
                  <h2><Link href={`/videos/${encodeURIComponent(featured.id)}`}>{featured.title}</Link></h2>
                </div>
                <Link href={`/videos/${encodeURIComponent(featured.id)}`} className="round-link" aria-label="Watch latest broadcast">
                  <ArrowRight size={20} />
                </Link>
              </div>
            </>
          ) : (
            <div className="broadcast-empty">
              <div className="broadcast-rings" aria-hidden="true"><span /><span /><span /></div>
              <Youtube size={42} />
              <p className="eyebrow">OFFICIAL YOUTUBE FEED</p>
              <h2>The next broadcast begins here.</h2>
              <p>Videos appear automatically after the administrator verifies and synchronizes the official channel.</p>
              <a href={OFFICIAL_CHANNEL.subscribeUrl} target="_blank" rel="noreferrer" className="button button-accent">
                Subscribe on YouTube
              </a>
            </div>
          )}
        </div>
      </section>

      <div className="shell">
        <ChannelSection channel={channel} lastSuccessAt={sync.lastSuccessAt} />
      </div>

      <section className="shell content-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">FRESH FROM THE FEED</p>
            <h2>Latest videos</h2>
          </div>
          <Link href="/videos" className="text-link">View video library <ArrowRight size={17} /></Link>
        </div>
        {latest.length ? (
          <div className="video-grid">{latest.map((video) => <VideoCard key={video.id} video={video} />)}</div>
        ) : (
          <div className="inline-empty">
            <Radio size={24} />
            <p>{featured ? 'The latest broadcast is featured above.' : 'Verified videos will appear here after synchronization.'}</p>
          </div>
        )}
      </section>

      <section className="shell content-section stories-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">BEYOND THE BROADCAST</p>
            <h2>Stories & updates</h2>
          </div>
          <Link href="/articles" className="text-link">All stories <ArrowRight size={17} /></Link>
        </div>
        {articles.items.length ? (
          <div className="article-grid">{articles.items.map((article) => <ArticleCard key={article.id} article={article} />)}</div>
        ) : (
          <div className="inline-empty"><p>Original articles and posts will appear here when published.</p></div>
        )}
      </section>
    </>
  );
}
