import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';
import { hostname, networkInterfaces } from 'node:os';

const root = fileURLToPath(new URL('.', import.meta.url));

/**
 * `npm run dev` only: host names other devices on the same network may use to open the dev server
 * (Next.js otherwise blocks its JavaScript for any host but localhost, so pages show but buttons do
 * nothing). Detected on whatever machine runs it: its own IPv4 addresses and computer name (plus
 * `<name>.local`), and any extra hosts in DEV_ALLOWED_HOSTS (comma-separated). Production builds
 * (`npm run build` / `npm start`) ignore this setting. Restart the dev server if the address changes.
 */
function localNetworkHosts(): string[] {
  const addresses = Object.values(networkInterfaces()).flat()
    .filter((a) => a !== undefined && !a.internal && a.family === 'IPv4')
    .map((a) => a!.address);
  const name = hostname().toLowerCase();
  const extra = (process.env.DEV_ALLOWED_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  return [...new Set([...addresses, name, `${name}.local`, ...extra])];
}

const nextConfig: NextConfig = {
  // Browser tests build into their own directory (scripts/e2e.sh) so they never disturb `next dev`.
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  poweredByHeader: false,
  allowedDevOrigins: localNetworkHosts(),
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
