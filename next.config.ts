import type { NextConfig } from "next";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { lanAddresses, bonjourName } = require("./src/lib/network.cjs") as { lanAddresses: () => string[]; bonjourName: () => string | null };

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // the iPad opens the dev server through this Mac's local-network address / Bonjour name (same Wi-Fi only)
  allowedDevOrigins: [...lanAddresses(), ...(bonjourName() ? [bonjourName() as string] : []), "*.local"],
  poweredByHeader: false,
  // NEXT_DIST_DIR lets a verification build run without touching the dev server's .next folder
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Content JSON is read server-side from /content (never shipped as static files).
  outputFileTracingIncludes: { "/api/**": ["./content/**"], "/**": ["./content/**"] },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};
export default nextConfig;

// generation worker resumes interrupted jobs on start (src/instrumentation.ts)
// fair scheduling: section-level hand-over between queued lectures
