import type { NextConfig } from 'next';

// The current HAS-Station server. It keeps doing everything this app has not taken over yet.
const station = (process.env.HAS_STATION_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const developing = process.env.NODE_ENV === 'development';

// The current server's rules for its sign-in page, without the Google Fonts addresses (the font is served from here)
// and without upgrade-insecure-requests, which stops the page loading over plain http in Safari.
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "font-src 'self' data:",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "img-src 'self' data: blob:",
  "object-src 'none'",
  `script-src 'self' 'unsafe-inline' https://www.gstatic.com${developing ? " 'unsafe-eval'" : ''}`,
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebaseinstallations.googleapis.com",
  "frame-src 'self' blob: https://has-station.firebaseapp.com",
].join(';');

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { root: import.meta.dirname },
  async headers() {
    return [
      {
        source: '/:page(sign-in|login|login.html|has-login|has-login.html)?',
        headers: [
          { key: 'Cache-Control', value: 'no-store' },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      // Every address people already use for signing in opens the new page.
      beforeFiles: ['/', '/login', '/login.html', '/has-login', '/has-login.html'].map(source => ({ source, destination: '/sign-in' })),
      afterFiles: [],
      // Anything this app does not have yet comes from the current server, so pages can move over one at a time.
      fallback: [{ source: '/:path*', destination: `${station}/:path*` }],
    };
  },
};

export default config;
