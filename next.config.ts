import type { NextConfig } from "next";

// Public hackathon edition: a static site (no server, database, accounts or API keys).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  env: { NEXT_PUBLIC_STATIC_DEMO: "1" },
};
export default nextConfig;
