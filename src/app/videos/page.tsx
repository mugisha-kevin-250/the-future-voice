import type { Metadata } from 'next';
import { VideosBrowser } from '@/components/videos-browser';
import { listVideos } from '@/lib/repository';
import type { Video } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Video Library' };

const emptyResult = {
  items: [] as Video[],
  total: 0,
  page: 1,
  pageSize: 12,
  totalPages: 1,
};

export default async function VideosPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const params = await searchParams;
  const initialSearch = typeof params.search === 'string' ? params.search.slice(0, 120) : '';
  let initial = emptyResult;
  let databaseAvailable = true;

  try {
    initial = await listVideos({ pageSize: 12 });
  } catch (error) {
    databaseAvailable = false;
    console.error('[videos] Database unavailable; rendering library fallback:', error);
  }

  return (
    <div className="shell page-container">
      <header className="page-heading">
        <p className="eyebrow">THE COMPLETE LIBRARY</p>
        <h1>Videos</h1>
        <p>Official YouTube broadcasts and independent videos published directly on this website.</p>
      </header>
      {!databaseAvailable ? (
        <p className="inline-empty" role="status">
          The video library is temporarily unavailable because the database is not connected.
          Please try again later.
        </p>
      ) : null}
      <VideosBrowser initial={initial} initialSearch={initialSearch} />
    </div>
  );
}
