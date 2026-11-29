import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { Article } from '@/lib/types';
import { formatDate } from '@/lib/constants';

export function ArticleCard({ article }: { article: Article }) {
  return (
    <article className="article-card">
      {article.coverImageUrl ? (
        <Link href={`/articles/${encodeURIComponent(article.slug)}`} className="article-cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={article.coverImageUrl} alt="" loading="lazy" />
        </Link>
      ) : (
        <Link href={`/articles/${encodeURIComponent(article.slug)}`} className="article-cover article-cover-fallback">
          <span>TFV / STORIES</span>
        </Link>
      )}
      <div className="article-card-body">
        <p className="card-date">{formatDate(article.publishedAt)}</p>
        <h3>
          <Link href={`/articles/${encodeURIComponent(article.slug)}`}>{article.title}</Link>
        </h3>
        <p>{article.excerpt || article.content.slice(0, 180)}</p>
        <Link href={`/articles/${encodeURIComponent(article.slug)}`} className="text-link">
          Read story <ArrowUpRight size={16} />
        </Link>
      </div>
    </article>
  );
}
