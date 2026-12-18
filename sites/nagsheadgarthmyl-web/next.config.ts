import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      // Images stored on the pubweb server (uploaded through the admin)
      {
        protocol: 'https',
        hostname: 'pubweb.noodev8.com',
        pathname: '/media/**',
      },
    ],
  },
};

export default nextConfig;
