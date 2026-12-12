import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

const nextConfig: NextConfig = {
  // Browser tests build into their own directory (scripts/e2e.sh) so they never disturb `next dev`.
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  poweredByHeader: false,
  // Pin the workspace root to this repository (ignore lockfiles in parent folders).
  turbopack: { root },
  outputFileTracingRoot: root,
  // Do not let `next dev` write agent files into the repository.
  agentRules: false,
  // ORM and DB driver stay server-side, never bundled for the client.
  serverExternalPackages: ['pg', '@prisma/adapter-pg'],
  async headers() {
    return [{
      // Public verification: always a fresh, uncached privacy decision.
      source: '/verify/:path*',
      headers: [{ key: 'Cache-Control', value: 'private, no-store, max-age=0' }],
    }, {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
      ],
    }];
  },
};

export default nextConfig;
