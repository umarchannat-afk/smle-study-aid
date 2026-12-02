import type { Metadata } from "next";
import { getViewer } from "@/lib/auth/session";
import { MarketingHome } from "@/components/marketing/MarketingHome";
import { trialAvailability } from "@/lib/beta";

export const dynamic = "force-dynamic";
const title = "Med Nexus — محاضراتك الطبية، بشكل جديد كليًا";
const description = "حوّل محاضراتك الطبية إلى شروح واضحة ورسوم تفاعلية واسترجاع نشط ومراجعة موجّهة لاختبار SMLE. جرّب العرض التفاعلي دون تسجيل.";
export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/ar", languages: { en: "/", ar: "/ar", "x-default": "/" } },
  openGraph: { type: "website", siteName: "Med Nexus", title, description, url: "/ar", locale: "ar_SA", alternateLocale: ["en_US"], images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Med Nexus" }] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

export default async function ArabicHomePage() {
  const viewer = await getViewer();
  return <MarketingHome lang="ar" signedIn={!!viewer} trial={trialAvailability()} />;
}
