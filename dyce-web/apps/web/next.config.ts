import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@dyce/games', '@dyce/shared', '@ar-shared/schemas'],
};

export default nextConfig;
