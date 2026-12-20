import { COVER_SOURCES } from './src/lib/coverSources';

import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Stop `next dev` from writing a managed AGENTS.md into the repo.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  images: {
    remotePatterns: [...COVER_SOURCES],
  },
};

export default nextConfig;
