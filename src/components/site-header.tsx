'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, Youtube } from 'lucide-react';
import { useState } from 'react';
import { OFFICIAL_CHANNEL } from '@/lib/constants';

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
    </header>
  );
}
