import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  // We lint via the monorepo's own flat-config ESLint (`turbo lint`), not Next's built-in pass.
  eslint: { ignoreDuringBuilds: true },
  transpilePackages: [
    '@graphforge/core',
    '@graphforge/layout',
    '@graphforge/renderer-svg',
    '@graphforge/plugin-flowchart',
    '@graphforge/api-contracts',
  ],
};

export default config;
