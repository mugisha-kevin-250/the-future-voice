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
          allow="autoplay; encrypted-media; picture-in-picture; web-share"
          loading="eager"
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
          preload="auto"
          playsInline
          disablePictureInPicture={false}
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
