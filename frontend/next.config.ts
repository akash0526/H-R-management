import type { NextConfig } from 'next';

const backendInternalUrl = (
  process.env.BACKEND_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:4000'
).replace(/\/$/, '');

const nextConfig: NextConfig = {
  allowedDevOrigins: ['*.e2b.app'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${backendInternalUrl}/api/:path*`,
      },
      {
        source: '/health',
        destination: `${backendInternalUrl}/health`,
      },
    ];
  },
};

export default nextConfig;
