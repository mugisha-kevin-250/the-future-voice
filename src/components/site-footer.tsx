import Link from 'next/link';
import { InstallApp } from '@/components/install-app';
import { Youtube } from 'lucide-react';
import { OFFICIAL_CHANNEL } from '@/lib/constants';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell footer-grid">
        <div>
          <Link href="/" className="footer-brand">
            THE FUTURE VOICE <span>ONLINE TV</span>
          </Link>
          <p>Independent voices. Future-facing stories. One official channel.</p>
          <InstallApp />
        </div>
        <div className="footer-links">
          <Link href="/videos">Video library</Link>
          <Link href="/articles">Stories</Link>
          <Link href="/admin">Administrator</Link>
        </div>
        <a href={OFFICIAL_CHANNEL.url} target="_blank" rel="noreferrer" className="footer-youtube">
          <Youtube size={20} />
          <span>
            <small>OFFICIAL YOUTUBE</small>
            {OFFICIAL_CHANNEL.handleAt}
          </span>
        </a>
      </div>
      <div className="shell footer-bottom">
        <span>© {new Date().getFullYear()} THE FUTURE VOICE ONLINE TV</span>
        <span>Built for the next broadcast.</span>
      </div>
    </footer>
  );
}
