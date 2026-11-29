import type { Article, ChannelProfile, SyncState, Video } from '@/lib/types';

export interface DashboardData {
  counts: {
    videoCount: number;
    youtubeCount: number;
    articleCount: number;
    draftCount: number;
  };
  channel: ChannelProfile | null;
  sync: SyncState;
  configuration: {
    apiKeyConfigured: boolean;
    channelIdConfigured: boolean;
    oauthConfigured: boolean;
  };
}

export interface YoutubeStatus {
  channel: ChannelProfile | null;
  sync: SyncState;
  configuration: {
    apiKeyConfigured: boolean;
    channelId: string | null;
    handle: string;
    oauthClientConfigured: boolean;
    oauthConfigured: boolean;
  };
  uploadsEnabled: boolean;
  uploadAuthorizationReason: string;
  authorizedChannel: string | null;
}

export interface AdminVideoList {
  items: Video[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminArticleList {
  items: Article[];
  total: number;
}
