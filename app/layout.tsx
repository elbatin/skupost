import type { Metadata } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, Source_Sans_3 } from "next/font/google";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { configuredSiteOrigin } from "@/lib/http/site-url";
import "./globals.css";

const siteUrl = configuredSiteOrigin() ?? "https://www.skupost.com";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "optional",
  preload: true,
  variable: "--font-display",
  adjustFontFallback: true,
});

const body = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "600"],
  display: "optional",
  preload: true,
  variable: "--font-body",
  adjustFontFallback: true,
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
  variable: "--font-ibm-plex-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Skupost",
  description: "Paste a product link. Get a week of social posts.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icon.png", type: "image/png", sizes: "32x32" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "Skupost",
    description: "Paste a product link. Get a week of social posts.",
    url: siteUrl,
    locale: "en_US",
    type: "website",
    siteName: "Skupost",
  },
  twitter: {
    card: "summary",
    title: "Skupost",
    description: "Paste a product link. Get a week of social posts.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${ibmPlexMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full min-w-0 flex-col overflow-x-hidden bg-paper font-sans text-ink">
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
