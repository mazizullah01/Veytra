import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  images: {
    // Remote images are served unoptimized-by-third-party but optimized by Next.
    // Only hosts declared here may be used with next/image.
    remotePatterns: [
      { protocol: "https", hostname: new URL(process.env.NEXT_PUBLIC_INSFORGE_URL!).hostname },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
    // Keep the generated HTML lean and predictable across devices.
    formats: ["image/avif", "image/webp"],
  },
};

export default nextConfig;
