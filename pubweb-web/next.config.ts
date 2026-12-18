import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      // Images stored on our own server (see docs/MEDIA.md)
      {
        protocol: 'https',
        hostname: 'pubweb.noodev8.com',
        pathname: '/media/**',
      },
      // New name (rename to venuemanager, docs/RENAME.md); the old one goes in step 5
      {
        protocol: 'https',
        hostname: 'venuemanager.noodev8.com',
        pathname: '/media/**',
      },
      // Old images, until every venue has moved off Cloudinary
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
};

export default nextConfig;
