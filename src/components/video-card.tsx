import Link from 'next/link';
import { Play, Radio, Youtube } from 'lucide-react';
import type { Video } from '@/lib/types';
import { formatCompactNumber, formatDate, formatDuration } from '@/lib/constants';
import { videoSourceLabel, videoThumbnail } from '@/lib/presentation';

export function VideoCard({ video, featured = false }: { video: Video; featured?: boolean }) {
  const thumbnail = videoThumbnail(video);
  return (
    <article className={`video-card ${featured ? 'featured' : ''}`}>
      <Link href={`/videos/${encodeURIComponent(video.id)}`} className="video-card-media" aria-label={video.title}>
        {thumbnail ? (
          // YouTube thumbnails and local media both use their original hosted URLs.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbnail} alt="" loading="lazy" />
        ) : (
          <div className="thumbnail-fallback">
            <Radio size={30} />
            <span>THE FUTURE VOICE</span>
          </div>
        )}
        <span className="play-button" aria-hidden="true">
          <Play size={20} fill="currentColor" />
        </span>
        {video.durationSeconds ? <span className="duration">{formatDuration(video.durationSeconds)}</span> : null}
        <span className={`source-badge ${video.source}`}>
          {video.source === 'youtube' ? <Youtube size={12} /> : <Radio size={12} />}
          {videoSourceLabel(video)}
        </span>
      </Link>
      <div className="video-card-body">
        <p className="card-date">{formatDate(video.publishedAt)}</p>
        <h3>
          <Link href={`/videos/${encodeURIComponent(video.id)}`}>{video.title}</Link>
        </h3>
        {video.viewCount !== null ? (
          <p className="card-meta">{formatCompactNumber(video.viewCount)} views</p>
        ) : (
          <p className="card-meta">{video.source === 'youtube' ? 'Official channel video' : 'Independent website video'}</p>
        )}
      </div>
    </article>
  );
}
