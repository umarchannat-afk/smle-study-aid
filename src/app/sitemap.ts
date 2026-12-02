import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (p: string, priority: number) => ({ url: `${SITE_URL}${p}`, changeFrequency: "weekly" as const, priority, alternates: p === "/" || p === "/ar" ? { languages: { en: `${SITE_URL}/`, ar: `${SITE_URL}/ar` } } : undefined });
  return [page("/", 1), page("/ar", 0.9), page("/demo", 0.8), page("/pricing", 0.5), page("/signup", 0.6), page("/privacy", 0.3), page("/terms", 0.3)];
}
