import Link from 'next/link';
import { ArrowUpRight, CheckCircle2, Radio, Youtube } from 'lucide-react';
import { OFFICIAL_CHANNEL, formatCompactNumber, formatDate } from '@/lib/constants';
import type { ChannelProfile } from '@/lib/types';

export function ChannelSection({
  channel,
  lastSuccessAt,
  variant = 'section',
}: {
  channel: ChannelProfile | null;
  lastSuccessAt?: string | null;
  variant?: 'section' | 'hero';
}) {
  return (
    <section
      className={`channel-section ${variant}`}
      aria-labelledby="official-channel-heading"
      style={
        channel?.bannerUrl
          ? {
              backgroundImage: `linear-gradient(105deg, rgba(8, 11, 16, 0.96), rgba(8, 11, 16, 0.82)), url("${channel.bannerUrl}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : undefined
      }
    >
      <div className="channel-ambient" aria-hidden="true" />
      <div className="channel-main">
        <div className="channel-avatar-wrap">
          {channel?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={channel.avatarUrl} alt={`${channel.title} channel avatar`} className="channel-avatar" />
          ) : (
            <div className="channel-avatar brand-avatar" aria-label="The Future Voice">
              <span />
              <span />
              <span />
              <span />
            </div>
          )}
          <span className="verified-mark" title="Official channel">
            <CheckCircle2 size={17} fill="currentColor" />
          </span>
        </div>
        <div className="channel-copy">
          <p className="eyebrow">
            <Youtube size={15} /> OFFICIAL YOUTUBE CHANNEL
          </p>
          <h2 id="official-channel-heading">{channel?.title || OFFICIAL_CHANNEL.name}</h2>
          <p className="channel-handle">{OFFICIAL_CHANNEL.handleAt}</p>
          {channel?.description ? <p className="channel-description">{channel.description}</p> : null}
          <div className="channel-actions">
            <a href={OFFICIAL_CHANNEL.subscribeUrl} target="_blank" rel="noreferrer" className="button button-accent">
              <Youtube size={18} /> Subscribe on YouTube
            </a>
            <Link href={variant === 'hero' ? '#official-channel-library' : '/youtube'} className="button button-ghost">
              View channel videos <ArrowUpRight size={17} />
            </Link>
          </div>
        </div>
      </div>

      <div className="channel-stats" aria-label="Official YouTube channel statistics">
        {channel?.subscriberCount !== null && channel?.subscriberCount !== undefined ? (
          <div>
            <strong>{formatCompactNumber(channel.subscriberCount)}</strong>
            <span>Subscribers</span>
          </div>
        ) : null}
        {channel?.viewCount !== null && channel?.viewCount !== undefined ? (
          <div>
            <strong>{formatCompactNumber(channel.viewCount)}</strong>
            <span>Total views</span>
          </div>
        ) : null}
        {channel?.videoCount !== null && channel?.videoCount !== undefined ? (
          <div>
            <strong>{formatCompactNumber(channel.videoCount)}</strong>
            <span>Channel videos</span>
          </div>
        ) : null}
        {lastSuccessAt ? (
          <div>
            <strong className="stat-date">{formatDate(lastSuccessAt)}</strong>
            <span>Last verified sync</span>
          </div>
        ) : (
          <div className="sync-pending-stat">
            <Radio size={20} />
            <span>{channel ? 'Ready to synchronize' : 'Awaiting verified channel data'}</span>
          </div>
        )}
      </div>
    </section>
  );
}
