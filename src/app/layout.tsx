import type { Metadata, Viewport } from "next";
import { PreferencesProvider } from "@/lib/preferences";
import { siteUrl } from "@/lib/env";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ServiceWorkerRegistration } from "@/components/service-worker";
import { VisitorAnalytics } from "@/components/visitor-analytics";
import { ConsentBanner } from "@/components/consent-banner";
import { VisitorWelcome } from "@/components/visitor-welcome";
import { DemoExperience } from "@/components/demo-experience";
import { LocaleRuntime } from "@/components/locale-runtime";
import { CommandPalette } from "@/components/command-palette";
import { MobileDock } from "@/components/mobile-dock";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: "Masjid Connect Moradabad", template: "%s · Masjid Connect" },
  description: "Verified mosque information, Azaan and Jamaat timings, announcements and community events across Moradabad.",
  keywords: [
    "Moradabad namaz time",
    "Moradabad namaz timing",
    "namaz time in Moradabad",
    "aaj ka namaz time Moradabad",
    "aaj ki namaz timing Moradabad",
    "Moradabad prayer times",
    "Moradabad azaan time",
    "Moradabad jamaat time",
    "Moradabad Fajr time",
    "Moradabad Zuhr time",
    "Moradabad Asr time",
    "Moradabad Maghrib time",
    "Moradabad Isha time",
    "Moradabad masjid timings",
    "Moradabad mosque prayer timings",
    "Jamaat timings Moradabad",
    "masjid in Moradabad",
    "mosques in Moradabad",
    "Moradabad masjid list",
    "nearest mosque Moradabad",
    "mosque near me Moradabad",
    "verified mosques Moradabad",
    "Moradabad Ramzan timings",
    "Moradabad iftar and sehri times",
    "Eid namaz Moradabad",
    "Moradabad sehri time",
    "Moradabad iftar time",
    "mosque events Moradabad",
    "Islamic prayer times Moradabad",
    "Masjid Connect Moradabad",
    "مرادآباد نماز کے اوقات",
  ],
  applicationName: "Masjid Connect",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/brand/mcm-icon.svg", type: "image/svg+xml" }, { url: "/brand/mcm-icon-192.png", sizes: "192x192" }],
    apple: "/brand/mcm-icon-180.png",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Masjid Connect Moradabad",
    title: "Masjid Connect Moradabad",
    description: "Connecting Mosques. Connecting Communities.",
    images: [{ url: "/brand/mcm-social.png", width: 1200, height: 630, alt: "Masjid Connect Moradabad" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Masjid Connect Moradabad",
    description: "Verified mosque information, prayer timings, announcements and community events.",
    images: ["/brand/mcm-social.png"],
  },
  robots: { index: true, follow: true },
  verification: { google: "4BDDXS2yt8nxlysyoEk3UzFg4qKsxu1z49c7sbjl4Po" },
  other: {
    "mobile-web-app-capable": "yes",
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "black-translucent",
    "google-adsense-account": "ca-pub-8208788223226061",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F6F7F5" }, { media: "(prefers-color-scheme: dark)", color: "#05120E" }],
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <PreferencesProvider>
          <a href="#main-content" className="fixed left-4 top-3 z-[100] -translate-y-20 rounded-full bg-emerald-950 px-5 py-3 text-sm text-white focus:translate-y-0">Skip to content</a>
          <SiteHeader />
          <main id="main-content" className="min-h-[70vh] pb-28 md:pb-0">{children}</main>
          <SiteFooter />
          <MobileDock />
          <CommandPalette />
          <ServiceWorkerRegistration />
          <VisitorAnalytics />
          <ConsentBanner />
          <VisitorWelcome />
          <DemoExperience />
          <LocaleRuntime />
        </PreferencesProvider>
      </body>
    </html>
  );
}
