'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Film,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Radio,
  RefreshCw,
  Youtube,
} from 'lucide-react';
import { formatDate, OFFICIAL_CHANNEL } from '@/lib/constants';
import { ArticleManager } from './article-manager';
import type { DashboardData } from './types';
import { VideoManager } from './video-manager';
import { YoutubePanel } from './youtube-panel';

type Tab = 'overview' | 'youtube' | 'videos' | 'articles';

const tabs: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'youtube', label: 'YouTube sync', icon: Youtube },
  { id: 'videos', label: 'Website videos', icon: Film },
  { id: 'articles', label: 'Articles & posts', icon: FileText },
];

const oauthMessages: Record<string, string> = {
  connected: 'Official YouTube channel connected. Upload authorization was verified before enabling uploads.',
  denied: 'YouTube authorization was cancelled. Uploads remain disabled.',
  unauthorized_channel: 'The selected Google account does not own or manage the configured official channel. Uploads remain disabled.',
  state_error: 'The OAuth state could not be verified. Please start the connection again.',
  refresh_token_missing: 'Google did not return a refresh token. Reconnect and grant offline access.',
  configuration_error: 'YouTube OAuth is not fully configured on the backend.',
  token_error: 'Google could not issue an access token. Please reconnect.',
  error: 'YouTube connection failed. Check the backend configuration and try again.',
};

export function AdminDashboard({ oauthStatus }: { oauthStatus: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/dashboard', { cache: 'no-store' });
      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Dashboard could not be loaded.');
      setData(payload);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Dashboard could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function logout() {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.replace('/admin/login');
    router.refresh();
  }

  return (
    <div className="admin-page shell">
      <header className="admin-topbar">
        <div>
          <p className="eyebrow"><Radio size={14} /> THE FUTURE VOICE / CONTROL ROOM</p>
          <h1>Administrator dashboard</h1>
        </div>
        <div className="admin-topbar-actions">
          <a href="/" target="_blank" rel="noreferrer" className="button button-ghost small">View website <ArrowUpRight size={15} /></a>
          <button type="button" className="button button-ghost small" onClick={() => void logout()}><LogOut size={15} /> Sign out</button>
        </div>
      </header>

      <nav className="admin-tabs" aria-label="Administrator sections">
        {tabs.map((item) => {
          const Icon = item.icon;
          return <button key={item.id} type="button" className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}><Icon size={17} />{item.label}</button>;
        })}
      </nav>

      {oauthMessages[oauthStatus] ? (
        <div className={`admin-notice ${oauthStatus === 'connected' ? 'success' : 'error'}`}>
          {oauthStatus === 'connected' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          {oauthMessages[oauthStatus]}
        </div>
      ) : null}
      {error ? <div className="admin-notice error"><AlertTriangle size={18} />{error}</div> : null}

      {tab === 'overview' ? (
        <section className="admin-overview">
          <div className="admin-stat-grid">
            <button type="button" onClick={() => setTab('videos')}><Film size={21} /><strong>{data?.counts.videoCount ?? '—'}</strong><span>Total videos</span></button>
            <button type="button" onClick={() => setTab('youtube')}><Youtube size={21} /><strong>{data?.counts.youtubeCount ?? '—'}</strong><span>YouTube imports</span></button>
            <button type="button" onClick={() => setTab('articles')}><FileText size={21} /><strong>{data?.counts.articleCount ?? '—'}</strong><span>Articles & posts</span></button>
            <button type="button" onClick={() => setTab('youtube')}><RefreshCw size={21} /><strong className="stat-text">{data?.sync.status || (loading ? '…' : 'idle')}</strong><span>Sync status</span></button>
          </div>

          <div className="overview-grid">
            <article className="overview-card">
              <div className="overview-card-heading"><div><p className="eyebrow">OFFICIAL CHANNEL</p><h2>{data?.channel?.title || OFFICIAL_CHANNEL.name}</h2></div><Youtube size={26} /></div>
              <p>{OFFICIAL_CHANNEL.handleAt}</p>
              <dl>
                <div><dt>Last successful sync</dt><dd>{formatDate(data?.sync.lastSuccessAt) || 'Never'}</dd></div>
                <div><dt>Imported videos</dt><dd>{data?.sync.totalVideos || 0}</dd></div>
                <div><dt>Data API</dt><dd>{data?.configuration.apiKeyConfigured ? 'Configured' : 'Missing'}</dd></div>
                <div><dt>OAuth upload connection</dt><dd>{data?.configuration.oauthConfigured ? 'Credentials stored' : 'Not connected'}</dd></div>
              </dl>
              {data?.sync.lastError ? <div className="sync-error"><AlertTriangle size={16} />{data.sync.lastError}</div> : null}
              <button type="button" className="button button-accent" onClick={() => setTab('youtube')}>Open YouTube controls <ArrowUpRight size={16} /></button>
            </article>

            <article className="overview-card publish-card">
              <p className="eyebrow">PUBLISH INDEPENDENTLY</p>
              <h2>Your website is more than a feed.</h2>
              <p>Upload original videos and publish articles directly, whether or not YouTube is connected.</p>
              <button type="button" onClick={() => setTab('videos')}><Film size={20} /><span><strong>Upload a website video</strong><small>MP4, WebM, MOV or M4V</small></span><ArrowUpRight size={18} /></button>
              <button type="button" onClick={() => setTab('articles')}><FileText size={20} /><span><strong>Write an article</strong><small>Draft or publish immediately</small></span><ArrowUpRight size={18} /></button>
            </article>
          </div>
          {loading ? <div className="admin-loading"><LoaderCircle className="spin" /> Loading dashboard…</div> : null}
        </section>
      ) : null}
      {tab === 'youtube' ? <YoutubePanel /> : null}
      {tab === 'videos' ? <VideoManager /> : null}
      {tab === 'articles' ? <ArticleManager /> : null}
    </div>
  );
}
