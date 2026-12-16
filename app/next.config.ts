import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel handles its own output format, no need for standalone
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Ensure images work properly in WebView/Median.co
  images: {
    unoptimized: true,
  },
  // Faster first paint: tree-shake icon/chart/animation packages so only
  // the used icons land in the APK bundle
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts", "framer-motion", "date-fns"],
  },
};

export default nextConfig;
