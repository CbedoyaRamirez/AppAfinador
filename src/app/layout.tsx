import type { Metadata, Viewport } from "next";
import { Big_Shoulders, IBM_Plex_Mono, IBM_Plex_Sans_Condensed } from "next/font/google";
import { AppNav } from "@/components/ui/AppNav";
import { ServiceWorker } from "@/components/pwa/ServiceWorker";
import { HydrateStores } from "@/components/ui/HydrateStores";
import { withBase } from "@/lib/base-path";
import "./globals.css";

// Self-hosted at build time by next/font: no runtime requests (RNF-06, offline).
const display = Big_Shoulders({ subsets: ["latin"], weight: ["700", "900"], variable: "--font-big-shoulders" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-mono" });
const sans = IBM_Plex_Sans_Condensed({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-condensed",
});

export const metadata: Metadata = {
  title: "Afinador",
  description: "Afinador cromático universal y probador de armónicas",
  applicationName: "Afinador",
  icons: { icon: withBase("/icons/icon-192.png"), apple: withBase("/icons/apple-touch-icon.png") },
  appleWebApp: { capable: true, title: "Afinador", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#07080a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" data-theme="dark" className={`${display.variable} ${mono.variable} ${sans.variable} h-full`}>
      <body className="flex min-h-full flex-col antialiased">
        <HydrateStores />
        <AppNav />
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
