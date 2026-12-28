import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './globals.css';

const dmSans = localFont({
  src: './fonts/dm-sans-latin.woff2',
  weight: '400 700',
  variable: '--font-dm-sans',
  display: 'swap',
});
// Letters with accents, for names; the browser only downloads it when a page needs one.
const dmSansExtended = localFont({
  src: './fonts/dm-sans-latin-ext.woff2',
  weight: '400 700',
  variable: '--font-dm-sans-extended',
  display: 'swap',
  preload: false,
});

export const metadata: Metadata = { title: 'HAS-Station', applicationName: 'HAS-Station' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#e3ecf8' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${dmSans.variable} ${dmSansExtended.variable}`}>
      <body>{children}</body>
    </html>
  );
}
