import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Stop `next dev` from writing a managed AGENTS.md into the repo.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "covers.openlibrary.org",
        pathname: "/b/isbn/**",
      },
    ],
  },
};

export default nextConfig;
