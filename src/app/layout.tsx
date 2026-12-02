import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Med Nexus SMLE Aid", template: "%s · Med Nexus SMLE Aid" },
  description: "Upload. Understand. Practice. Master. Turn your medical lectures into complete interactive study experiences.",
  applicationName: "Med Nexus SMLE Aid",
  appleWebApp: { capable: true, title: "Med Nexus", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // iPad Home Screen: use the full screen; safe areas are padded in CSS
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f0e6" },
    { media: "(prefers-color-scheme: dark)", color: "#0c131c" },
  ],
};

// Runs before paint: apply saved theme / motion preference without a flash.
const boot = `try{var s=JSON.parse(localStorage.getItem('sa:prefs')||'{}');var t=s.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=t;if(s.reduceMotion)document.documentElement.dataset.motion='reduce';var l=s.interfaceLanguage==='ar'?'ar':'en';document.documentElement.lang=l;document.documentElement.dir=l==='ar'?'rtl':'ltr';document.documentElement.dataset.locale=l;}catch(e){document.documentElement.dataset.theme='light'}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body className="min-h-dvh antialiased"><LocaleProvider>{children}</LocaleProvider></body>
    </html>
  );
}
