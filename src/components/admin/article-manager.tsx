'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { formatDate } from '@/lib/constants';
import type { Article } from '@/lib/types';
import type { AdminArticleList } from './types';

async function responseError(response: Response) {
  const payload = await response.json().catch(() => ({}));
  throw new Error(payload.error || `Request failed (${response.status}).`);
}

export function ArticleManager() {
  const [articles, setArticles] = useState<AdminArticleList | null>(null);
  const [editor, setEditor] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/articles?pageSize=24', { cache: 'no-store' });
      if (!response.ok) await responseError(response);
      setArticles(await response.json());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Articles could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    setError('');
    setMessage('');
    const body = {
      title: data.get('title'),
      excerpt: data.get('excerpt'),
      content: data.get('content'),
      slug: data.get('slug'),
      coverImageUrl: data.get('coverImageUrl'),
      published: data.get('published') === 'true',
    };
    try {
      const response = await fetch(editor ? `/api/admin/articles/${encodeURIComponent(editor.id)}` : '/api/admin/articles', {
        method: editor ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Article could not be saved.');
      setMessage(editor ? 'Article updated.' : 'Article created.');
      setEditor(null);
      form.reset();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Article could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(article: Article) {
    if (!window.confirm(`Delete “${article.title}”? This cannot be undone.`)) return;
    setBusyId(article.id);
    setError('');
    try {
      const response = await fetch(`/api/admin/articles/${encodeURIComponent(article.id)}`, { method: 'DELETE' });
      if (!response.ok) await responseError(response);
      if (editor?.id === article.id) setEditor(null);
      setMessage('Article deleted.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Article could not be deleted.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div><p className="eyebrow"><FileText size={15} /> ORIGINAL PUBLISHING</p><h2>Articles & posts</h2><p>Publish stories directly on the website without using YouTube.</p></div>
        <button type="button" className="button button-ghost small" onClick={() => setEditor(null)}><Plus size={15} /> New article</button>
      </div>
      {message ? <div className="admin-notice success"><CheckCircle2 size={18} />{message}</div> : null}
      {error ? <div className="admin-notice error"><AlertTriangle size={18} />{error}</div> : null}

      <div className="article-admin-layout">
        <form key={editor?.id || 'new'} className="admin-form article-editor" onSubmit={save}>
          <div className="editor-heading"><h3>{editor ? 'Edit article' : 'Create article'}</h3>{editor ? <button type="button" className="text-link" onClick={() => setEditor(null)}>Cancel edit</button> : null}</div>
          <label>Title<input name="title" required maxLength={180} defaultValue={editor?.title || ''} placeholder="Article title" /></label>
          <label>Excerpt<textarea name="excerpt" rows={3} maxLength={600} defaultValue={editor?.excerpt || ''} placeholder="Short summary for cards and search results" /></label>
          <label>Content<textarea name="content" rows={16} required maxLength={100000} defaultValue={editor?.content || ''} placeholder="Write the full article or post" /></label>
          <div className="form-grid two-columns">
            <label>Slug (optional)<input name="slug" maxLength={100} defaultValue={editor?.slug || ''} placeholder="article-url-slug" /></label>
            <label>Cover image URL<input name="coverImageUrl" type="url" maxLength={2000} defaultValue={editor?.coverImageUrl || ''} placeholder="https://…" /></label>
          </div>
          <label className="checkbox-label"><input name="published" type="checkbox" value="true" defaultChecked={editor?.status === 'published' || !editor} /> Publish immediately</label>
          <button type="submit" className="button button-accent" disabled={saving}>{saving ? <LoaderCircle size={17} className="spin" /> : <Save size={17} />}{saving ? 'Saving…' : editor ? 'Update article' : 'Publish article'}</button>
        </form>

        <div className="article-admin-list">
          <div className="admin-list-heading"><h3>All articles</h3><span>{articles?.total || 0} total</span></div>
          {loading ? (
            <div className="admin-loading"><LoaderCircle className="spin" /> Loading articles…</div>
          ) : articles?.items.length ? (
            articles.items.map((article) => (
              <article className={`admin-article-row ${editor?.id === article.id ? 'selected' : ''}`} key={article.id}>
                <div><span className={`status-pill ${article.status}`}>{article.status}</span><h4>{article.title}</h4><p>{formatDate(article.publishedAt || article.createdAt)} · /{article.slug}</p></div>
                <div className="admin-row-actions">
                  <button type="button" className="icon-text-button" onClick={() => { setEditor(article); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Pencil size={13} /> Edit</button>
                  <button type="button" className="danger-button" onClick={() => void remove(article)} disabled={busyId === article.id}><Trash2 size={14} /> Delete</button>
                </div>
              </article>
            ))
          ) : (
            <div className="empty-state compact"><h3>No articles yet</h3><p>Create the first story using the editor.</p></div>
          )}
        </div>
      </div>
    </section>
  );
}
