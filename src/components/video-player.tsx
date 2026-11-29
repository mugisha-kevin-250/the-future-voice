import { Play } from 'lucide-react';
import type { Video } from '@/lib/types';
import { youtubeEmbedUrl } from '@/lib/constants';
import { videoThumbnail } from '@/lib/presentation';

export function VideoPlayer({ video }: { video: Video }) {
  if (video.source === 'youtube' && video.youtubeId) {
    return (
      <div className="video-frame">
        <iframe
          src={youtubeEmbedUrl(video.youtubeId)}
          title={video.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }

  if (video.mediaId) {
    const thumbnail = videoThumbnail(video);
    return (
      <div className="video-frame local-player">
        <video
          controls
          preload="metadata"
          playsInline
          poster={thumbnail || undefined}
          src={`/api/media/${encodeURIComponent(video.mediaId)}`}
        >
          Your browser does not support HTML video.
        </video>
      </div>
    );
  }

  return (
    <div className="video-frame media-unavailable">
      <Play size={34} />
      <p>This video is currently unavailable.</p>
    </div>
  );
}
