import type { Video } from './types';
import { youtubeVideoUrl } from './constants';

export function videoThumbnail(video: Video) {
  if (video.thumbnailMediaId) return `/api/media/${encodeURIComponent(video.thumbnailMediaId)}`;
  return video.thumbnailUrl;
}

export function videoWatchUrl(video: Video) {
  if (video.source === 'youtube' && video.youtubeId) return youtubeVideoUrl(video.youtubeId);
  if (video.publishedYoutubeId) return youtubeVideoUrl(video.publishedYoutubeId);
  return null;
}

export function videoSourceLabel(video: Video) {
  return video.source === 'youtube' ? 'YouTube' : 'Website';
}
