import type { MetadataRoute } from "next";
import { configuredSiteOrigin } from "@/lib/http/site-url";

const siteUrl = configuredSiteOrigin() ?? "https://www.skupost.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/pricing", "/login", "/privacy", "/terms", "/llms.txt"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
