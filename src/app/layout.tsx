import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "./globals.css";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";

export const metadata: Metadata = {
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
    { media: "(prefers-color-scheme: light)", color: "#0c131c" },
    { media: "(prefers-color-scheme: dark)", color: "#0c131c" },
  ],
};

// Runs before React, before paint: fills in the few globals iPadOS 15.0-15.3 WebKit
// lacks (the study screens call them), then applies saved theme, motion and language with no flash.
// Kept as plain ES5 on purpose: an older iPad must not throw before the app boots.
const boot = `
(function(){
try{
if(!Object.hasOwn){Object.hasOwn=function(o,k){return Object.prototype.hasOwnProperty.call(o,k);};}
if(!window.structuredClone){window.structuredClone=function(v){return v===undefined?undefined:JSON.parse(JSON.stringify(v));};}
if(!Array.prototype.at){Object.defineProperty(Array.prototype,'at',{configurable:true,writable:true,value:function(n){n=Math.trunc(n)||0;if(n<0)n+=this.length;return n<0||n>=this.length?undefined:this[n];}});}
if(!String.prototype.replaceAll){String.prototype.replaceAll=function(s,r){return this.split(s).join(r);};}
if(!AbortSignal.timeout){AbortSignal.timeout=function(ms){var c=new AbortController();setTimeout(function(){c.abort();},ms);return c.signal;};}
if(window.crypto&&!crypto.randomUUID){crypto.randomUUID=function(){var b=new Uint8Array(16),h=[],i;crypto.getRandomValues(b);b[6]=b[6]&15|64;b[8]=b[8]&63|128;for(i=0;i<16;i++){h.push(('0'+b[i].toString(16)).slice(-2));}return h.slice(0,4).join('')+'-'+h.slice(4,6).join('')+'-'+h.slice(6,8).join('')+'-'+h.slice(8,10).join('')+'-'+h.slice(10).join('');};}
}catch(e){}
try{
var s=JSON.parse(localStorage.getItem('sa:prefs')||'{}');
var t='dark'; // dark mode only for now
document.documentElement.dataset.theme=t;
if(s.reduceMotion)document.documentElement.dataset.motion='reduce';
var l=s.interfaceLanguage==='ar'?'ar':'en';
document.documentElement.lang=l;document.documentElement.dir=l==='ar'?'rtl':'ltr';document.documentElement.dataset.locale=l;
}catch(e){document.documentElement.dataset.theme='dark'}
})()`;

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