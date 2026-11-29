export type VideoSource = 'youtube' | 'local';
export type PublishStatus = 'draft' | 'published';

export interface Video {
  id: string;
  youtubeId: string | null;
  publishedYoutubeId: string | null;
  source: VideoSource;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  thumbnailMediaId: string | null;
  mediaId: string | null;
  publishedAt: string;
  durationSeconds: number | null;
  viewCount: number | null;
  likeCount: number | null;
  commentCount: number | null;
  status: PublishStatus;
  privacyStatus: string | null;
  youtubeUploadStatus: 'not_requested' | 'pending' | 'uploaded' | 'error' | null;
  youtubeUploadError: string | null;
  createdAt: string;
  updatedAt: string;
  lastSyncedAt: string | null;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImageUrl: string | null;
  status: PublishStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChannelProfile {
  channelId: string;
  title: string;
  handle: string;
  description: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  subscriberCount: number | null;
  viewCount: number | null;
  videoCount: number | null;
  verifiedAt: string;
  updatedAt: string;
}

export interface SyncState {
  status: 'idle' | 'running' | 'success' | 'error';
  mode: 'recent' | 'full' | null;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  videosAdded: number;
  videosUpdated: number;
  totalVideos: number;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface MediaAsset {
  id: string;
  kind: 'video' | 'image';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storedPath: string;
  createdAt: string;
}
