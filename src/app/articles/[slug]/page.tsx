import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ArticleCard } from '@/components/article-card';
import { formatDate } from '@/lib/constants';
import { getArticleBySlug, listArticles } from '@/lib/repository';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleBySlug(decodeURIComponent(slug));
  return { title: article?.title || 'Story not found', description: article?.excerpt || undefined };
}

export default async function ArticleDetailPage({ params }: Props) {
  const { slug } = await params;
  const article = await getArticleBySlug(decodeURIComponent(slug));
  if (!article) notFound();
  const more = (await listArticles({ pageSize: 4 })).items.filter((item) => item.id !== article.id).slice(0, 3);

  return (
    <div className="shell page-container article-detail-page">
      <Link href="/articles" className="back-link"><ArrowLeft size={16} /> Back to stories</Link>
      <article className="article-detail">
        <header>
          <p className="eyebrow">THE FUTURE VOICE / STORIES</p>
          <h1>{article.title}</h1>
          <p className="article-deck">{article.excerpt}</p>
          <p className="card-date">Published {formatDate(article.publishedAt)}</p>
        </header>
        {article.coverImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={article.coverImageUrl} alt="" className="article-detail-cover" />
        ) : null}
        <div className="article-content">{article.content}</div>
      </article>
      {more.length ? (
        <section className="content-section">
          <div className="section-heading">
            <div><p className="eyebrow">MORE STORIES</p><h2>Keep reading</h2></div>
            <Link href="/articles" className="text-link">All stories <ArrowRight size={16} /></Link>
          </div>
          <div className="article-grid">{more.map((item) => <ArticleCard key={item.id} article={item} />)}</div>
        </section>
      ) : null}
    </div>
  );
}
