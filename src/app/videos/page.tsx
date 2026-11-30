import type { Metadata } from 'next';
import { VideosBrowser } from '@/components/videos-browser';
import { listVideos } from '@/lib/repository';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Video Library' };

export default async function VideosPage() {
  return (
    <div className="shell page-container">
      <header className="page-heading">
        <p className="eyebrow">THE COMPLETE LIBRARY</p>
        <h1>Videos</h1>
        <p>Official YouTube broadcasts and independent videos published directly on this website.</p>
      </header>
      <VideosBrowser initial={await listVideos({ pageSize: 12 })} />
    </div>
  );
}
