'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CircleDashed,
  CloudCog,
  KeyRound,
  Link2,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Youtube,
} from 'lucide-react';
import { formatDate } from '@/lib/constants';
import { OFFICIAL_CHANNEL } from '@/lib/constants';
import type { YoutubeStatus } from './types';

async function responseError(response: Response) {
  const payload = await response.json().catch(() => ({}));
  throw new Error(payload.error || `Request failed (${response.status}).`);
}

export function YoutubePanel() {
  const [status, setStatus] = useState<YoutubeStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [videoUrl, setVideoUrl] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/admin/youtube/status', { cache: 'no-store' });
      if (!response.ok) await responseError(response);
      setStatus(await response.json());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Status could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function resolveChannel() {
    setBusy('resolve');
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/admin/youtube/resolve', { method: 'POST' });
      if (!response.ok) await responseError(response);
      const payload = await response.json();
      setMessage(`Official channel resolved and stored as ${payload.channel.id}.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Channel resolution failed.');
    } finally {
      setBusy('');
    }
  }

  async function sync(mode: 'recent' | 'full') {
    setBusy(mode);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/admin/youtube/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      if (!response.ok) await responseError(response);
      const payload = await response.json();
      setMessage(
        `${mode === 'full' ? 'Full library import' : 'RSS synchronization'} complete: ${payload.result.videosAdded} added, ${payload.result.videosUpdated} updated.`,
      );
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Synchronization failed.');
      await load();
    } finally {
      setBusy('');
    }
  }


  async function addVideoLink() {
    setBusy('add-link');
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/admin/youtube/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: videoUrl }),
      });
      if (!response.ok) await responseError(response);
      const payload = await response.json();
      setMessage(`Video added to the website: ${payload.video.title}`);
      setVideoUrl('');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Video link could not be added.');
    } finally {
      setBusy('');
    }
  }

  if (loading && !status) {
    return <div className="admin-loading"><LoaderCircle className="spin" /> Checking YouTube configuration…</div>;
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow"><Youtube size={15} /> OFFICIAL CHANNEL INTEGRATION</p>
          <h2>YouTube synchronization</h2>
          <p>Only {OFFICIAL_CHANNEL.handleAt} is permitted. The channel ID is verified against the handle before every import.</p>
        </div>
        <button type="button" className="button button-ghost small" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh status
        </button>
      </div>

      {message ? <div className="admin-notice success"><CheckCircle2 size={18} />{message}</div> : null}
      {error ? <div className="admin-notice error"><AlertTriangle size={18} />{error}</div> : null}

      <div className="youtube-config-grid">
        <div className="config-card">
          <span className={`config-icon ${status?.configuration.apiKeyConfigured ? 'ready' : ''}`}><KeyRound size={20} /></span>
          <div><strong>Data API v3 key</strong><p>{status?.configuration.apiKeyConfigured ? 'Configured on the backend' : 'Missing YOUTUBE_API_KEY'}</p></div>
        </div>
        <div className="config-card">
          <span className={`config-icon ${status?.configuration.channelId ? 'ready' : ''}`}><Link2 size={20} /></span>
          <div><strong>Official channel ID</strong><p className="mono">{status?.configuration.channelId || 'Not resolved yet'}</p></div>
        </div>
        <div className="config-card">
          <span className={`config-icon ${status?.uploadsEnabled ? 'ready' : ''}`}><ShieldCheck size={20} /></span>
          <div><strong>Authorized uploads</strong><p>{status?.uploadsEnabled ? 'Ownership and upload permission verified' : status?.uploadAuthorizationReason || 'Not verified'}</p></div>
        </div>
      </div>

      <div className="youtube-channel-card">
        <div className="channel-avatar-wrap">
          {status?.channel?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={status.channel.avatarUrl} alt="Official channel avatar" className="channel-avatar" />
          ) : (
            <div className="channel-avatar brand-avatar"><span /><span /><span /><span /></div>
          )}
        </div>
        <div className="youtube-channel-copy">
          <p className="eyebrow">LOCKED OFFICIAL HANDLE</p>
          <h3>{status?.channel?.title || OFFICIAL_CHANNEL.name}</h3>
          <p>{OFFICIAL_CHANNEL.handleAt}</p>
        </div>
        <a href={OFFICIAL_CHANNEL.url} target="_blank" rel="noreferrer" className="text-link">Open channel <ArrowUpRight size={16} /></a>
      </div>

      <div className="sync-status-card">
        <div className="sync-status-top">
          <div>
            <span className={`status-pill ${status?.sync.status || 'idle'}`}>
              {status?.sync.status === 'running' ? <LoaderCircle size={13} className="spin" /> : <CircleDashed size={13} />}
              {status?.sync.status || 'idle'}
            </span>
            <h3>Synchronization status</h3>
          </div>
          <div className="sync-counters">
            <span><strong>{status?.sync.totalVideos || 0}</strong> imported</span>
            <span><strong>{status?.sync.videosAdded || 0}</strong> last added</span>
            <span><strong>{status?.sync.videosUpdated || 0}</strong> last updated</span>
          </div>
        </div>
        <dl className="sync-details">
          <div><dt>Last attempt</dt><dd>{formatDate(status?.sync.lastAttemptAt) || 'Never'}</dd></div>
          <div><dt>Last successful sync</dt><dd>{formatDate(status?.sync.lastSuccessAt) || 'Never'}</dd></div>
          <div><dt>Scheduled detection</dt><dd>YouTube channel RSS feed</dd></div>
          <div><dt>Duplicate protection</dt><dd>Unique YouTube video IDs</dd></div>
        </dl>
        {status?.sync.lastError ? <div className="sync-error"><AlertTriangle size={17} /><span>{status.sync.lastError}</span></div> : null}
      </div>

      <div className="admin-action-grid">

        <div className="action-card">
          <Link2 size={22} />
          <h3>Add a YouTube video link</h3>
          <p>Paste a video URL from the official channel. The system checks channel ownership, imports its title and thumbnail, and publishes it in the website library.</p>
          <form onSubmit={(event) => { event.preventDefault(); void addVideoLink(); }}>
            <label className="form-label" htmlFor="youtube-video-url">YouTube video URL</label>
            <input
              id="youtube-video-url"
              className="form-input"
              type="url"
              value={videoUrl}
              onChange={(event) => setVideoUrl(event.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              required
            />
            <button type="submit" className="button button-accent" disabled={Boolean(busy) || !videoUrl.trim() || !status?.configuration.apiKeyConfigured}>
              {busy === 'add-link' ? <LoaderCircle size={17} className="spin" /> : <Link2 size={17} />} Add video to website
            </button>
          </form>
        </div>
        <div className="action-card">
          <CloudCog size={22} />
          <h3>Resolve channel ID</h3>
          <p>Call YouTube Data API v3 for the official handle and save the exact ID to backend environment configuration.</p>
          <button type="button" className="button button-ghost" onClick={() => void resolveChannel()} disabled={Boolean(busy) || !status?.configuration.apiKeyConfigured}>
            {busy === 'resolve' ? <LoaderCircle size={17} className="spin" /> : <Link2 size={17} />} Resolve official channel
          </button>
        </div>
        <div className="action-card">
          <RefreshCw size={22} />
          <h3>Synchronize now</h3>
          <p>Import the newest RSS-feed uploads. A full import can also backfill the official channel&apos;s uploads playlist.</p>
          <div className="button-row">
            <button type="button" className="button button-accent" onClick={() => void sync('recent')} disabled={Boolean(busy) || !status?.configuration.channelId || !status?.configuration.apiKeyConfigured}>
              {busy === 'recent' ? <LoaderCircle size={17} className="spin" /> : <RefreshCw size={17} />} Sync new videos
            </button>
            <button type="button" className="button button-ghost" onClick={() => void sync('full')} disabled={Boolean(busy) || !status?.configuration.channelId || !status?.configuration.apiKeyConfigured}>
              Full library import
            </button>
          </div>
        </div>
        <div className="action-card">
          <ShieldCheck size={22} />
          <h3>Authorized YouTube uploads</h3>
          <p>Connect the Google account that owns or manages the official channel. Uploads remain disabled until verified.</p>
          {status?.configuration.oauthClientConfigured ? (
            <a href="/api/admin/youtube/oauth/start" className="button button-ghost">
              <Youtube size={17} /> {status.configuration.oauthConfigured ? 'Reconnect YouTube' : 'Connect with OAuth 2.0'}
            </a>
          ) : (
            <span className="form-note">Set YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and YOUTUBE_REDIRECT_URI on the backend.</span>
          )}
        </div>
      </div>
    </section>
  );
}
