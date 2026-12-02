import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/ar", "/demo", "/pricing", "/privacy", "/terms", "/refunds", "/signup", "/login"],
      disallow: ["/api/", "/dashboard", "/lectures", "/upload", "/revision", "/atlas", "/games", "/keywords", "/flashcards", "/qbank", "/clinical", "/tutor", "/weaknesses", "/smle", "/progress", "/settings", "/admin", "/onboarding", "/connect"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
