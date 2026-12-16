import type { NextConfig } from 'next';

const apiOrigin = new URL(
  process.env.CULTURADEV_API_ORIGIN ?? 'http://127.0.0.1:3001',
);
const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(
  apiOrigin.hostname,
);

if (
  apiOrigin.href !== apiOrigin.origin + '/' ||
  (apiOrigin.protocol !== 'https:' &&
    !(loopback && apiOrigin.protocol === 'http:'))
) {
  throw new Error(
    'CULTURADEV_API_ORIGIN must be an HTTPS origin or a local HTTP origin.',
  );
}

const config: NextConfig = {
  distDir:
    process.env.CULTURADEV_E2E === 'playwright'
      ? '.next/playwright'
      : process.env.CULTURADEV_E2E === '1'
        ? '.next/e2e'
        : '.next',
  agentRules: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  transpilePackages: ['@culturadev/contracts', '@culturadev/ui-tokens'],
  async rewrites() {
    return [
      { source: '/api/:path*', destination: apiOrigin.origin + '/api/:path*' },
    ];
  },
};

export default config;
