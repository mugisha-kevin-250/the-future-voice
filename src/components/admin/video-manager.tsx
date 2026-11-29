'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  Film,
  LoaderCircle,
  Radio,
  RefreshCw,
  Trash2,
  Youtube,
} from 'lucide-react';
import { formatDate } from '@/lib/constants';
import { videoSourceLabel, videoThumbnail } from '@/lib/presentation';
import type { Video } from '@/lib/types';
import type { AdminVideoList } from './types';

async function responseError(response: Response) {
  const payload = await response.json().catch(() => ({}));
  throw new Error(payload.error || `Request failed (${response.status}).`);
}

export function VideoManager() {
  const [videos, setVideos] = useState<AdminVideoList | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/videos?pageSize=24', { cache: 'no-store' });
      if (!response.ok) await responseError(response);
      setVideos(await response.json());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Videos could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setUploading(true);
    setError('');
    setMessage('');
    try {
      const formData = new FormData(form);
      const videoInput = form.elements.namedItem('video') as HTMLInputElement | null;
      const thumbnailInput = form.elements.namedItem('thumbnail') as HTMLInputElement | null;
      if (!videoInput?.files?.length) formData.delete('video');
      if (!thumbnailInput?.files?.length) formData.delete('thumbnail');

      const response = await fetch('/api/admin/videos', { method: 'POST', body: formData });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Video upload failed.');
      form.reset();
      if (payload.youtube?.requested && !payload.youtube.published) {
        setMessage(`Video saved on the website. YouTube publishing failed: ${payload.youtube.error}`);
      } else if (payload.youtube?.published) {
        setMessage(`Video saved and uploaded to the official YouTube channel (${payload.youtube.youtubeId}).`);
      } else {
        setMessage('Independent video saved successfully.');
      }
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Video upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function updateVideo(video: Video, body: Record<string, unknown>) {
    setBusyId(video.id);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`/api/admin/videos/${encodeURIComponent(video.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) await responseError(response);
      setMessage(payload.retryFailed ? `YouTube publishing failed: ${payload.video.youtubeUploadError}` : 'Video updated.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Video update failed.');
    } finally {
      setBusyId('');
    }
  }

  async function remove(video: Video) {
    if (!window.confirm(`Delete “${video.title}” from the website? The YouTube copy, if any, will not be deleted.`)) return;
    setBusyId(video.id);
    setError('');
    try {
      const response = await fetch(`/api/admin/videos/${encodeURIComponent(video.id)}`, { method: 'DELETE' });
      if (!response.ok) await responseError(response);
      setMessage('Website video deleted.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Video could not be deleted.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div><p className="eyebrow"><Film size={15} /> INDEPENDENT VIDEO PUBLISHING</p><h2>Website videos</h2><p>Upload videos directly to the website, with optional authorized publishing to the official YouTube channel.</p></div>
      </div>
      {message ? <div className="admin-notice success"><CheckCircle2 size={18} />{message}</div> : null}
      {error ? <div className="admin-notice error"><AlertTriangle size={18} />{error}</div> : null}

      <form className="admin-form video-upload-form" onSubmit={upload}>
        <div className="form-grid two-columns">
          <label>Video title<input name="title" required maxLength={150} placeholder="Video title" /></label>
          <label>YouTube privacy<select name="privacyStatus" defaultValue="public"><option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select></label>
        </div>
        <label>Description<textarea name="description" rows={4} maxLength={10000} placeholder="Describe this video" /></label>
        <div className="form-grid two-columns">
          <label className="file-field"><span>Video file</span><input name="video" type="file" accept="video/mp4,video/webm,video/quicktime,video/x-m4v" required /><small>MP4, WebM, MOV or M4V. Maximum size is set on the backend.</small></label>
          <label className="file-field"><span>Thumbnail (optional)</span><input name="thumbnail" type="file" accept="image/jpeg,image/png,image/webp,image/avif" /><small>JPEG, PNG, WebP or AVIF.</small></label>
        </div>
        <div className="checkbox-row">
          <label className="checkbox-label"><input name="published" type="checkbox" value="true" defaultChecked /> Publish on this website</label>
          <label className="checkbox-label"><input name="alsoPublishToYoutube" type="checkbox" value="true" /> Also publish to the official YouTube channel</label>
        </div>
        <p className="form-note">If YouTube authorization or upload fails, the website video is still saved independently.</p>
        <button type="submit" className="button button-accent" disabled={uploading}>
          {uploading ? <LoaderCircle size={17} className="spin" /> : <CloudUpload size={17} />}
          {uploading ? 'Uploading and publishing…' : 'Upload video'}
        </button>
      </form>

      <div className="admin-list-heading"><h3>Video library</h3><span>{videos?.total || 0} total</span></div>
      {loading ? (
        <div className="admin-loading"><LoaderCircle className="spin" /> Loading videos…</div>
      ) : videos?.items.length ? (
        <div className="admin-video-list">
          {videos.items.map((video) => {
            const thumbnail = videoThumbnail(video);
            return (
              <article className="admin-video-row" key={video.id}>
                <div className="admin-video-thumb">
                  {thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumbnail} alt="" />
                  ) : <Radio size={22} />}
                </div>
                <div className="admin-video-info">
                  <div className="admin-row-badges">
                    <span className={`source-badge static ${video.source}`}>{video.source === 'youtube' ? <Youtube size={12} /> : <Radio size={12} />}{videoSourceLabel(video)}</span>
                    <span className={`status-pill ${video.status}`}>{video.status}</span>
                  </div>
                  <h4>{video.title}</h4>
                  <p>{formatDate(video.publishedAt)}{video.youtubeUploadStatus === 'error' ? ` · YouTube error: ${video.youtubeUploadError}` : ''}</p>
                  {video.publishedYoutubeId ? <a href={`https://www.youtube.com/watch?v=${video.publishedYoutubeId}`} target="_blank" rel="noreferrer" className="text-link">View YouTube upload <ExternalLink size={13} /></a> : null}
                </div>
                <div className="admin-row-actions">
                  <button type="button" className="icon-text-button" onClick={() => void updateVideo(video, { published: video.status !== 'published' })} disabled={busyId === video.id}>
                    {video.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  {video.source === 'local' && !video.publishedYoutubeId ? (
                    <button type="button" className="icon-text-button" onClick={() => void updateVideo(video, { action: 'retryYoutube', privacyStatus: video.privacyStatus || 'public' })} disabled={busyId === video.id}>
                      <RefreshCw size={13} /> Retry YouTube
                    </button>
                  ) : null}
                  {video.source === 'local' ? <button type="button" className="danger-button" onClick={() => void remove(video)} disabled={busyId === video.id}><Trash2 size={14} /> Delete</button> : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state compact"><h3>No videos yet</h3><p>Upload an independent video above or synchronize the official YouTube channel.</p></div>
      )}
    </section>
  );
}
