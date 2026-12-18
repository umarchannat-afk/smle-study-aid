export const dynamic = "force-static";
import type { MetadataRoute } from "next";
/** Installable web app (iPad: Safari → Share → Add to Home Screen). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Med Nexus SMLE Aid",
    short_name: "Med Nexus",
    description: "Turn medical lectures into complete interactive study guides.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0c131c",
    theme_color: "#0c131c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
