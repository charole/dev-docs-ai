/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['http://localhost:3000'],
  async rewrites() {
    return [
      {
        source: '/trpc/:path*',
        destination: 'http://localhost:3000/trpc/:path*',
      },
    ];
  },
};

export default nextConfig;
