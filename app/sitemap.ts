import type { MetadataRoute } from "next";
import { configuredSiteOrigin } from "@/lib/http/site-url";

const siteUrl = configuredSiteOrigin() ?? "https://www.skupost.com";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/pricing", "/login", "/privacy", "/terms"].map((path) => ({
    url: `${siteUrl}${path === "/" ? "" : path}`,
    changeFrequency: "weekly",
    priority: path === "/" ? 1 : 0.6,
  }));
}
