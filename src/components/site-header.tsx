'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Menu, Newspaper, Play, Search, X, Youtube } from 'lucide-react';
import { useState } from 'react';
import { OFFICIAL_CHANNEL } from '@/lib/constants';
import { ThemeToggle } from '@/components/theme-toggle';

const links = [
  { href: '/', label: 'Home' },
  { href: '/videos', label: 'Videos' },
  { href: '/youtube', label: 'YouTube' },
  { href: '/articles', label: 'Stories' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="header-inner shell">
        <Link href="/" className="brand" aria-label="The Future Voice home" onClick={() => setOpen(false)}>
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="brand-copy">
            <strong>THE FUTURE VOICE</strong>
            <small>ONLINE TV</small>
          </span>
        </Link>

        <form className="header-search" action="/videos" method="get" role="search">
          <Search size={17} aria-hidden="true" />
          <input type="search" name="search" placeholder="Search videos and stories…" aria-label="Search videos and stories" />
          <button type="submit" aria-label="Search"><Search size={17} /></button>
        </form>

        <nav className={`main-nav ${open ? 'is-open' : ''}`} aria-label="Main navigation">
          {links.map((link) => {
            const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={active ? 'active' : ''}
                aria-current={active ? 'page' : undefined}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            );
          })}
          <a
            href={OFFICIAL_CHANNEL.subscribeUrl}
            target="_blank"
            rel="noreferrer"
            className="nav-youtube"
            onClick={() => setOpen(false)}
          >
            <Youtube size={17} /> Subscribe
          </a>
        </nav>

        <ThemeToggle />
        <button
          className="menu-button"
          type="button"
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
      <nav className="mobile-dock" aria-label="Quick navigation">
        <Link href="/" aria-label="Home" title="Home" aria-current={pathname === '/' ? 'page' : undefined} className={pathname === '/' ? 'active' : ''}><Home size={20} /><span>Home</span></Link>
        <Link href="/videos" aria-label="Videos" title="Videos" aria-current={pathname.startsWith('/videos') ? 'page' : undefined} className={pathname.startsWith('/videos') ? 'active' : ''}><Play size={20} /><span>Videos</span></Link>
        <Link href="/articles" aria-label="Stories" title="Stories" aria-current={pathname.startsWith('/articles') ? 'page' : undefined} className={pathname.startsWith('/articles') ? 'active' : ''}><Newspaper size={20} /><span>Stories</span></Link>
        <a href={OFFICIAL_CHANNEL.url} target="_blank" rel="noreferrer" aria-label="YouTube" title="YouTube"><Youtube size={20} /><span>YouTube</span></a>
        <ThemeToggle compact />
      </nav>
    </header>
  );
}
