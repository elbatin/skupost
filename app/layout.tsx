import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const siteUrl = "https://skupost.vercel.app";

const display = { variable: "--font-display" };
const body = { variable: "--font-body" };
const ibmPlexMono = { variable: "--font-ibm-plex-mono" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Skupost",
  description: "Paste a product link. Get a week of social posts.",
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
