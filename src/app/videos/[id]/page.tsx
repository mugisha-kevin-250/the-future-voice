import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Eye, Heart, MessageCircle, Radio, Youtube } from 'lucide-react';
import { VideoCard } from '@/components/video-card';
import { VideoPlayer } from '@/components/video-player';
import { formatCompactNumber, formatDate, formatDuration, youtubeVideoUrl } from '@/lib/constants';
import { getVideo, listVideos } from '@/lib/repository';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const video = await getVideo(decodeURIComponent(id));
  return { title: video?.title || 'Video not found', description: video?.description.slice(0, 180) || undefined };
}

export default async function VideoDetailPage({ params }: Props) {
  const { id } = await params;
  const video = await getVideo(decodeURIComponent(id));
  if (!video) notFound();
  const related = (await listVideos({ source: video.source, pageSize: 5 })).items.filter((item) => item.id !== video.id).slice(0, 4);
  const externalUrl =
    video.source === 'youtube' && video.youtubeId
      ? youtubeVideoUrl(video.youtubeId)
      : video.publishedYoutubeId
        ? youtubeVideoUrl(video.publishedYoutubeId)
        : null;

  return (
    <div className="shell page-container video-detail-page">
      <Link href="/videos" className="back-link"><ArrowLeft size={16} /> Back to video library</Link>
      <VideoPlayer video={video} />
      <div className="video-detail-layout">
        <article>
          <p className="eyebrow">
            {video.source === 'youtube' ? <Youtube size={15} /> : <Radio size={15} />}
            {video.source === 'youtube' ? 'OFFICIAL YOUTUBE VIDEO' : 'INDEPENDENT WEBSITE VIDEO'}
          </p>
          <h1>{video.title}</h1>
          <div className="video-detail-meta">
            <span>Published {formatDate(video.publishedAt)}</span>
            {video.durationSeconds ? <span>{formatDuration(video.durationSeconds)}</span> : null}
          </div>
          <div className="video-stat-row">
            {video.viewCount !== null ? <span><Eye size={17} /> {formatCompactNumber(video.viewCount)} views</span> : null}
            {video.likeCount !== null ? <span><Heart size={17} /> {formatCompactNumber(video.likeCount)} likes</span> : null}
            {video.commentCount !== null ? <span><MessageCircle size={17} /> {formatCompactNumber(video.commentCount)} comments</span> : null}
          </div>
          {video.description ? <div className="video-description">{video.description}</div> : null}
        </article>
        <aside className="video-sidebar">
          <p className="eyebrow">OFFICIAL CHANNEL</p>
          <h2>Stay connected.</h2>
          <p>Subscribe to THE FUTURE VOICE ONLINE TV for future broadcasts and updates.</p>
          <a href="https://www.youtube.com/@thefuturevoiceonlinetv?sub_confirmation=1" target="_blank" rel="noreferrer" className="button button-accent">
            <Youtube size={18} /> Subscribe
          </a>
          {externalUrl ? (
            <a href={externalUrl} target="_blank" rel="noreferrer" className="text-link">
              Open on YouTube <ArrowUpRight size={16} />
            </a>
          ) : null}
        </aside>
      </div>

      {related.length ? (
        <section className="content-section">
          <div className="section-heading"><div><p className="eyebrow">KEEP WATCHING</p><h2>Related videos</h2></div></div>
          <div className="video-grid">{related.map((item) => <VideoCard key={item.id} video={item} />)}</div>
        </section>
      ) : null}
    </div>
  );
}
