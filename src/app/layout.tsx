import type { Metadata, Viewport } from 'next';
import './globals.css';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  metadataBase: new URL('http://localhost:3000'),
  title: {
    default: 'THE FUTURE VOICE ONLINE TV',
    template: '%s | THE FUTURE VOICE ONLINE TV',
  },
  description:
    'Official videos, independent uploads, articles and future-facing stories from THE FUTURE VOICE ONLINE TV.',
  applicationName: 'THE FUTURE VOICE ONLINE TV',
  icons: { icon: '/favicon.svg' },
  openGraph: {
    title: 'THE FUTURE VOICE ONLINE TV',
    description: 'The future starts with your voice.',
    type: 'website',
  },
};

export const viewport: Viewport = {
  themeColor: '#080b10',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
