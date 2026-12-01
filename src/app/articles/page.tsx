import type { Metadata } from 'next';
import { ArticleCard } from '@/components/article-card';
import { listArticles } from '@/lib/repository';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Stories & Articles' };

export default async function ArticlesPage() {
  let articles: Awaited<ReturnType<typeof listArticles>> = {
    items: [],
    total: 0,
    page: 1,
    pageSize: 24,
    totalPages: 1,
  };
  let databaseAvailable = true;

  try {
    articles = await listArticles({ pageSize: 24 });
  } catch (error) {
    databaseAvailable = false;
    console.error('[articles] Database unavailable; rendering public fallback:', error);
  }

  return (
    <div className="shell page-container">
      <header className="page-heading">
        <p className="eyebrow">INDEPENDENT PUBLISHING</p>
        <h1>Stories & updates</h1>
        <p>Original articles and posts published by THE FUTURE VOICE team.</p>
      </header>
      {!databaseAvailable ? (
        <p className="inline-empty" role="status">
          Articles are temporarily unavailable because the database is not connected.
          Please try again later.
        </p>
      ) : articles.items.length ? (
        <div className="article-grid article-library">
          {articles.items.map((article) => <ArticleCard key={article.id} article={article} />)}
        </div>
      ) : (
        <div className="empty-state">
          <h2>No stories published yet</h2>
          <p>New articles and posts will appear here as soon as they are published.</p>
        </div>
      )}
    </div>
  );
}
