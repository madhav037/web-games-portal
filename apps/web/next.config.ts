import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  experimental: { globalNotFound: true },
  redirects: async () => [{ source: '/recent', destination: '/library', permanent: true }],
};

export default nextConfig;
