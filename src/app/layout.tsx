import type { Metadata, Viewport } from 'next';
import './globals.css';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { AmbientThreeBackground } from '@/components/ambient-three-background';
import { PwaUpdateNotice } from '@/components/pwa-update-notice';

export const metadata: Metadata = {
  metadataBase: new URL('https://the-future-voice.onrender.com'),
  title: {
    default: 'THE FUTURE VOICE ONLINE TV',
    template: '%s | THE FUTURE VOICE ONLINE TV',
  },
  description:
    'Official videos, independent uploads, articles and future-facing stories from THE FUTURE VOICE ONLINE TV.',
  applicationName: 'THE FUTURE VOICE ONLINE TV',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/app-icon.svg',
    apple: '/app-icon.svg',
  },
  appleWebApp: {
    capable: true,
    title: 'Future Voice',
    statusBarStyle: 'black-translucent',
  },
  openGraph: {
    title: 'THE FUTURE VOICE ONLINE TV',
    description: 'The future starts with your voice.',
    type: 'website',
    siteName: 'THE FUTURE VOICE ONLINE TV',
  },
};

export const viewport: Viewport = {
  themeColor: '#080b10',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AmbientThreeBackground />
        <PwaUpdateNotice />
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
