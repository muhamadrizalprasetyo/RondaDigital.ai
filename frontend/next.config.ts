import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow images from any domain for device avatars
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
    ],
  },
  // Proxy API calls to FastAPI backend during development
  async rewrites() {
    return [
      {
        source: "/api/backend/:path*",
        destination: "http://localhost:8000/api/:path*",
      },
    ];
  },
};

export default nextConfig;
