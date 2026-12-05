import Link from 'next/link';
import { Home, Newspaper, ShieldCheck, Video, Youtube } from 'lucide-react';
import { InstallApp } from '@/components/install-app';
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
      <nav className="shell footer-mobile-nav" aria-label="Quick navigation">
        <Link href="/" aria-label="Home" title="Home"><Home size={19} /><span>Home</span></Link>
        <Link href="/videos" aria-label="Videos" title="Videos"><Video size={19} /><span>Videos</span></Link>
        <Link href="/articles" aria-label="Stories" title="Stories"><Newspaper size={19} /><span>Stories</span></Link>
        <a href={OFFICIAL_CHANNEL.url} target="_blank" rel="noreferrer" aria-label="YouTube" title="YouTube"><Youtube size={19} /><span>YouTube</span></a>
        <Link href="/admin" aria-label="Admin" title="Administrator"><ShieldCheck size={19} /><span>Admin</span></Link>
      </nav>
      <div className="shell footer-bottom">
        <span>© {new Date().getFullYear()} THE FUTURE VOICE ONLINE TV</span>
        <span>Built for the next broadcast.</span>
      </div>
    </footer>
  );
}
