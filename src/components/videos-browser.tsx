'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { Video, VideoSource } from '@/lib/types';
import { VideoCard } from './video-card';

interface VideoListResult {
  items: Video[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function VideosBrowser({
  initial,
  fixedSource,
  initialSearch = '',
}: {
  initial: VideoListResult;
  fixedSource?: VideoSource;
  initialSearch?: string;
}) {
  const [result, setResult] = useState(initial);
  const [source, setSource] = useState<'all' | VideoSource>(fixedSource || 'all');
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const params = new URLSearchParams({
      source,
      search,
      page: String(page),
      pageSize: '12',
    });
    fetch(`/api/videos?${params}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Videos could not be loaded.');
        setResult(payload);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(reason instanceof Error ? reason.message : 'Videos could not be loaded.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [source, search, page]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  return (
    <div className="browser">
      <div className="browser-toolbar">
        {!fixedSource ? (
          <div className="filter-tabs" aria-label="Filter videos by source">
            {(['all', 'youtube', 'local'] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={source === value ? 'active' : ''}
                onClick={() => {
                  setSource(value);
                  setPage(1);
                }}
              >
                {value === 'all' ? 'All videos' : value === 'youtube' ? 'YouTube' : 'Website uploads'}
              </button>
            ))}
          </div>
        ) : (
          <p className="browser-label">Synchronized only from {fixedSource === 'youtube' ? 'the official YouTube channel' : 'the website'}</p>
        )}
        <form className="search-form" onSubmit={submitSearch} role="search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search videos"
            aria-label="Search videos"
          />
          <button type="submit">Search</button>
        </form>
      </div>

      <div className="browser-status" aria-live="polite">
        <span>{loading ? 'Updating video library…' : `${result.total} video${result.total === 1 ? '' : 's'}`}</span>
        {error ? <span className="form-error">{error}</span> : null}
      </div>

      {result.items.length ? (
        <div className={`video-grid ${loading ? 'is-loading' : ''}`}>
          {result.items.map((video) => (
            <VideoCard key={video.id} video={video} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Search size={30} />
          <h2>{search ? 'No matching videos' : 'No videos published yet'}</h2>
          <p>
            {search
              ? 'Try a different title or keyword.'
              : fixedSource === 'youtube'
                ? 'Verified uploads from the official YouTube channel will appear here after synchronization.'
                : fixedSource === 'local'
                  ? 'Independent videos published directly on this website will appear here.'
                  : 'Verified uploads from the official channel and independent website videos will appear here.'}
          </p>
        </div>
      )}

      {result.totalPages > 1 ? (
        <nav className="pagination" aria-label="Video pages">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>
            <ChevronLeft size={17} /> Previous
          </button>
          <span>Page {result.page} of {result.totalPages}</span>
          <button
            type="button"
            disabled={page >= result.totalPages || loading}
            onClick={() => setPage((value) => value + 1)}
          >
            Next <ChevronRight size={17} />
          </button>
        </nav>
      ) : null}
    </div>
  );
}
